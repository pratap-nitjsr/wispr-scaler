from threading import Lock

import firebase_admin
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth, credentials
from sqlalchemy.orm import Session

from .config import settings
from .db import User, get_db

bearer = HTTPBearer()
firebase_lock = Lock()


def firebase_app():
    with firebase_lock:
        try:
            return firebase_admin.get_app()
        except ValueError:
            if not settings().firebase_project_id:
                raise HTTPException(503, "Firebase project is not configured")
            certificate = settings().google_application_credentials
            return firebase_admin.initialize_app(
                credential=credentials.Certificate(certificate) if certificate else None,
                options={"projectId": settings().firebase_project_id},
            )


def current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    try:
        claims = auth.verify_id_token(
            credentials.credentials, app=firebase_app(), check_revoked=True
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(401, "Session expired or invalid. Sign in again.") from None
    if claims.get("firebase", {}).get("sign_in_provider") != "phone":
        raise HTTPException(403, "Phone authentication is required")
    user = db.get(User, claims["uid"])
    if not user or not user.active:
        raise HTTPException(403, "An administrator must provision your worker account")
    return user


def worker(user: User = Depends(current_user)) -> User:
    if user.role != "worker":
        raise HTTPException(403, "Worker account required")
    return user


def admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Programme administrator required")
    return user
