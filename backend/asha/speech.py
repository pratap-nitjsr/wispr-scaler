import base64
import io
import subprocess
import tempfile
import wave
from pathlib import Path

import httpx
import imageio_ffmpeg
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .auth import worker
from .config import settings
from .db import User, get_db
from .services import rate_limit

router = APIRouter()
WISPR_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api"
MAX_AUDIO_BYTES = 8 * 1024 * 1024
MAX_SECONDS = 90


def validate_wav(audio: bytes):
    try:
        with wave.open(io.BytesIO(audio)) as wav:
            if wav.getnchannels() != 1 or wav.getsampwidth() != 2 or wav.getframerate() != 16000:
                raise HTTPException(422, "Audio must be mono 16-bit 16kHz PCM WAV")
            if not 0 < wav.getnframes() <= 16000 * MAX_SECONDS:
                raise HTTPException(422, "Recording must be between 0 and 90 seconds")
            if len(wav.readframes(wav.getnframes())) != wav.getnframes() * 2:
                raise HTTPException(422, "Audio file is incomplete")
    except (wave.Error, EOFError):
        raise HTTPException(422, "Invalid audio recording") from None


def pcm_wav(audio: bytes) -> bytes:
    if audio[:4] == b"RIFF":
        try:
            validate_wav(audio)
            return audio
        except HTTPException as error:
            if "mono 16-bit" not in str(error.detail):
                raise
    root = Path(settings().media_temp_dir)
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    executable = settings().ffmpeg_path or imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.TemporaryDirectory(prefix="voice-", dir=root) as folder:
        source, output = Path(folder) / "input.audio", Path(folder) / "voice.wav"
        source.write_bytes(audio)
        try:
            result = subprocess.run(
                [
                    executable,
                    "-nostdin",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-i",
                    str(source),
                    "-t",
                    str(MAX_SECONDS + 1),
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "-acodec",
                    "pcm_s16le",
                    str(output),
                ],
                capture_output=True,
                timeout=30,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            raise HTTPException(503, "Audio conversion service unavailable") from None
        if result.returncode != 0 or not output.exists():
            raise HTTPException(422, "Unsupported or damaged audio recording")
        converted = output.read_bytes()
        validate_wav(converted)
        return converted


def transcribe(audio: bytes, language: str):
    config = settings()
    if not config.wispr_api_key or not config.allow_external_speech:
        raise HTTPException(503, "Wispr API access is not configured/enabled")
    converted = pcm_wav(audio)
    try:
        with httpx.Client(timeout=60) as client:
            response = client.post(
                WISPR_URL,
                headers={
                    "Authorization": f"Bearer {config.wispr_api_key}",
                },
                json={
                    "audio": base64.b64encode(converted).decode(),
                    "language": [language],
                    "context": {"app": {"name": "ASHA Saathi", "type": "other"}},
                },
            )
        if response.status_code in {401, 403}:
            raise HTTPException(503, "Wispr rejected the API credential or organization access")
        if response.status_code != 200:
            raise HTTPException(503, "Wispr transcription temporarily unavailable")
        result = response.json()
        text = result.get("text")
        if not isinstance(text, str) or not text.strip() or len(text) > 4000:
            raise HTTPException(422, "No usable transcript returned; try a shorter recording")
        return {"text": text, "detected_language": result.get("detected_language", language)}
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Wispr transcription service unavailable") from None


@router.post("/speech/transcribe")
def speech_transcribe(
    audio: UploadFile = File(...),
    language: str = Form("en"),
    consent: bool = Form(False),
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    if not consent:
        raise HTTPException(422, "Consent to send this recording to Wispr is required")
    if language not in {"en", "hi", "kn"}:
        raise HTTPException(422, "Unsupported language")
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if not data or len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording exceeds the 8MB upload limit")
    rate_limit(db, user, "voice_request", 10, "Too many voice requests; wait a minute")
    return transcribe(data, language)
