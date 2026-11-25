# ASHA Saathi

Android-first fieldwork companion built with **React Native / Expo** and **FastAPI / PostgreSQL**. The mobile code is shared with iOS, but iOS native setup and device testing remain to be done.

This is a credential-configurable implementation, **not an approved healthcare deployment**. There is no fake OTP, local authentication bypass, or pretend AI response. Without configured services, use is intentionally blocked or the relevant feature is explicitly unavailable.

**Deploying or installing the app? Follow [SETUP.md](SETUP.md)** for step-by-step Firebase, database, Render deployment and Android APK instructions.

## What is implemented

- Firebase native phone OTP, including Android automatic SMS sign-in; backend verifies ID tokens and revocation, then requires an independently provisioned account.
- Worker, assigned-supervisor, clinical/ANM, programme-admin and technical-admin roles. Clinical staff access only assigned workers; infrastructure staff see operational metadata, not patient records.
- Worker dashboard; beneficiary creation/search/history; duplicate-name household selection; reviewed visits; corrections with version checks and audit history.
- Real in-app microphone recording → backend audio conversion → Wispr Voice API → editable transcript → AI structured interpretation (OpenAI or Groq, selected by `AI_PROVIDER`) → explicit confirmation. Audio and transcript submission have separate, per-request consent. An installed external Wispr Android floating bubble can also fill the text field.
- Worker-entered follow-ups, daily/seven-day/overdue/completed views, reasoned resolution and rescheduling, preserved original clinical due dates, and duplicate prevention.
- Cited, versioned state policies; clinical approval/retirement; routine-care eligibility review; DOB/delivery-setting-based newborn follow-up proposals. Completed visits and previously scheduled clinical dates are checked before proposals. The worker confirms proposed dates; special-care cases require an individual clinical plan.
- Per-account encrypted draft queues and cached worker schedules using platform SecureStore. Connectivity-triggered/foreground sync, persistent operation IDs, and explicit conflict review. Server-confirmed visits alone count in reports.
- Date-range and voice-requested report drafts, traceable source records, immutable report revisions, submission/review/correction workflows, and English/Hindi/Kannada PDF exports. Approved report-template versions are captured in snapshots.
- Actual referral cases with clinical acknowledgement/completion, internal incentive-evidence submission/review, and CSV export. These are app-managed workflows, not government claims or payment confirmation.
- Assigned-team support dashboard, worker-specific support/correction requests, audit history, sync telemetry, account provisioning/deactivation and assignment management.
- Durable database-backed report/notification jobs, bounded retries, in-app notifications, FCM push, privacy-safe local reminders, and optional opted-in Twilio SMS.
- A separate React web console for supervisor, clinical, programme-admin and technical workflows, with real Firebase phone authentication.
- Independent interface, speech-input, response and report language settings. Worker labels and primary instructions are translated into English/Hindi/Kannada; task/report assistant answers and approved guidance use the response language. Device TTS reads task lists and report summaries. Original names/notes are preserved, not translated; technical errors and some dynamic metadata can remain English. The web console interface is currently English.
- Idempotent fictional seed data: four beneficiaries, including two people named Meena in different households, four visits, and four follow-ups per seeded worker.
- Original voice-and-care app icons, Android adaptive/notification icons, and web favicon. No government emblem or endorsement is implied. PDF fonts use openly licensed Noto fonts; their license is in `backend/assets/fonts/OFL.txt`.

## Service setup

You need Node.js 22.23+, Python 3.12+, `uv`, PostgreSQL, Android Studio/Android SDK, JDK 21, a Firebase project, an OpenAI **or** Groq API key, and approved Wispr API access. Twilio is optional. Use a physical Android phone or an Android emulator with Google services.

Keep local configuration, caches and generated files inside this workspace. Secrets and native Firebase configuration are gitignored. Never put service-account, Wispr, OpenAI, Groq or Twilio secrets in a mobile/web client or an `EXPO_PUBLIC_*`/`VITE_*` variable.

From the workspace root:

```bash
mkdir -p .cache/tmp
export npm_config_cache="$PWD/.cache/npm"
export UV_CACHE_DIR="$PWD/.cache/uv"
export UV_PYTHON_DOWNLOADS=never
export EXPO_HOME="$PWD/.cache/expo"
export TMPDIR="$PWD/.cache/tmp"
export GRADLE_USER_HOME="$PWD/.cache/gradle"
export ANDROID_USER_HOME="$PWD/.cache/android"
export ANDROID_AVD_HOME="$PWD/.cache/android/avd"
export EXPO_NO_TELEMETRY=1

npm --prefix mobile ci
npm --prefix web ci
uv sync --project backend --locked --group dev
cp backend/.env.example backend/.env
cp mobile/.env.example mobile/.env
cp web/.env.example web/.env
```

### 1. Firebase phone authentication

1. Register an Android Firebase app with package **`in.ashasaathi.mobile`**.
2. Enable Phone sign-in. Configure SMS billing, regional policy, quotas, and abuse protection in your project.
3. Configure the signing certificate SHA-1/SHA-256 fingerprints and Android app verification as required by [Firebase phone authentication](https://firebase.google.com/docs/auth/android/phone-auth). Download `google-services.json` into **`mobile/`**.
4. Create/download a restricted backend service-account credential to **`backend/firebase-service-account.json`**, or use an appropriate application-default identity in deployment.
5. In `backend/.env`, set `FIREBASE_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS=./firebase-service-account.json`. Paths are relative to the backend working directory.
6. For development, configure Firebase's official fictional phone numbers and SMS codes. This still uses the real Firebase authentication integration; no authentication checks are disabled.

Firebase phone verification alone does **not** grant worker access. Provision each verified Firebase UID separately, as described below.

### 2. Database and AI

Set a strong database password and matching `DATABASE_URL` in `backend/.env`. The example password is only a placeholder.

If you want a local PostgreSQL container:

```bash
cd backend
docker compose up -d db
```

The database binds to localhost; its data directory is `backend/.data/postgres`. Alternatively, use an existing PostgreSQL database. Production connections must use the provider's required TLS parameters.

In the same backend directory:

```bash
uv run python -m asha.cli init-db
```

This runs the included Alembic migrations. It creates a fresh schema or additively upgrades the earlier prototype schema without deleting records. Back up and review migrations before upgrading a deployed database; destructive downgrades are deliberately disabled.

Choose the transcript interpreter with `AI_PROVIDER` (`openai` or `groq`); only the selected provider's key is used, and switching needs no code change—just update the variable and redeploy.

| `AI_PROVIDER` | Required key | Model setting (default) |
|---|---|---|
| `openai` | `OPENAI_API_KEY` | `OPENAI_MODEL` (`gpt-4.1-mini`) |
| `groq` | `GROQ_API_KEY` from [console.groq.com/keys](https://console.groq.com/keys) | `GROQ_MODEL` (`openai/gpt-oss-120b`) |

After reviewing the provider's data-processing terms, set `ALLOW_EXTERNAL_AI=true`. Each submitted transcript still needs explicit worker consent, and the app shows workers which provider is active.

- **OpenAI** uses native structured outputs with `store=False`; that is **not** a guarantee of zero provider retention.
- **Groq** uses its OpenAI-compatible endpoint with [strict JSON-schema structured outputs](https://console.groq.com/docs/structured-outputs). Choose a `GROQ_MODEL` that supports structured outputs (e.g. `openai/gpt-oss-120b` or `openai/gpt-oss-20b`). If a model rejects strict mode, the backend retries once in best-effort mode. Retention follows Groq's terms.
- With either provider, every response is re-validated against the same schema; invalid output is rejected and nothing is saved. AI still only proposes—workers confirm every record.
- `AI_REQUESTS_PER_MINUTE` (default 10) caps interpretation requests per worker to protect quota and cost.

### Wispr voice transcription

Obtain approved organization/API access from [Wispr's developer platform](https://api-docs.wisprflow.ai/quickstart). A regular Wispr app subscription is not a substitute for an approved API key.

Set `WISPR_API_KEY` and `ALLOW_EXTERNAL_SPEECH=true` in `backend/.env`. No Wispr secret goes into the mobile app. The backend uses the [official REST transcription endpoint](https://api-docs.wisprflow.ai/rest_api_transcribe.md) and converts recordings into mono, 16-bit, 16 kHz PCM WAV. A bundled FFmpeg executable is supplied through `imageio-ffmpeg`; `FFMPEG_PATH` can override it. The app caps recordings at 90 seconds/8 MB.

Workers separately allow microphone access and each recording's upload. Discard/successful transcription/navigation removes local recording files; stopping retains the recording only until upload or discard. Backend conversion files are removed after processing. Provider retention depends on your agreement, not these cleanup operations. An OS crash/termination can leave temporary device cache files, so deployment needs a reviewed device/cache policy. No on-device offline speech model is included.

The external Wispr Android app uses a **floating bubble**, not a keyboard. Its device/language/network requirements are separate from this embedded API recording flow.

### 3. Start the API

For local development only, set `ALLOW_HTTP=true` in `backend/.env`:

```bash
cd backend
uv run uvicorn asha.main:app --host 0.0.0.0 --port 8000 --no-access-log
```

Health: `http://localhost:8000/health`. API reference: `/docs`.

Use HTTPS in deployment and leave `ALLOW_HTTP=false`. If a TLS proxy terminates HTTPS, configure Uvicorn proxy headers with **only your trusted proxy IPs**; never trust arbitrary forwarded headers.

In a second terminal, start the durable worker with the same backend configuration:

```bash
cd backend
uv run python -m asha.jobs
```

It generates queued reports and schedules daily pending-work reminders after 09:00 India time. Failed jobs retry up to five times with backoff; the operations console supports explicit retries after configuration is corrected. External delivery is at-least-once, not guaranteed exactly-once.

FCM uses your Firebase backend identity and native Android configuration. Workers enable notifications on their device and can independently disable push or SMS in Profile. SMS defaults off and additionally requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, billing and applicable sender/consent compliance. Notification payloads contain no patient names or clinical notes.

### 4. Build and open Android

Set `EXPO_PUBLIC_API_URL` in `mobile/.env`:

- Physical phone: your computer's reachable LAN address, e.g. `http://192.168.1.10:8000`.
- Standard Android emulator: `http://10.0.2.2:8000`.
- Deployment: your HTTPS API URL.

Plain HTTP requires **both** `EXPO_PUBLIC_ALLOW_HTTP=true` in the mobile build and `ALLOW_HTTP=true` on the local backend. Rebuild native Android after changing the mobile HTTP setting.

```bash
cd mobile
npm run android
```

This creates a native development build and runs Metro. **Expo Go is not supported** because Firebase phone authentication needs native configuration. Once the development app is installed, `npm start` starts Metro again. Changing Firebase configuration requires a native rebuild.

No APK is included. To build an installable APK in the cloud without Android Studio, see [SETUP.md § 6](SETUP.md#6-build-the-android-apk). Generating/installing one requires your Firebase configuration and an available Android SDK/device. Android JavaScript bundling does not verify native Firebase setup or SMS delivery.

### Web programme console

Register a Firebase web app in the same project, enable Phone sign-in, and configure authorized domains for the console. Fill `web/.env` with the public Firebase web configuration and your API URL. Match `backend/.env` `CORS_ORIGINS` to the actual console origin. Local HTTP requires `VITE_ALLOW_HTTP=true` and backend `ALLOW_HTTP=true`; production requires HTTPS.

```bash
npm run web
```

Open the Vite address, authenticate by phone/reCAPTCHA, and use an independently provisioned account. Supervisors/clinicians see assigned records; admins manage accounts/policies; technical admins see jobs and delivery metadata. Browser auth persists only for the session; patient records are not cached in browser storage. `npm run web:build` produces `web/dist/`.

### 5. Provision accounts and seed fictional data

Sign in on the phone first. The backend will display the provisioning requirement. Copy the resulting user's UID from **Firebase Console > Authentication**. The app does not assign itself a role.

From `backend/`:

```bash
uv run python -m asha.cli provision \
  --uid FIREBASE_WORKER_UID --name "Lakshmi" --role worker \
  --state Karnataka --district Mysuru --area "Demo village" --facility "Demo PHC"

uv run python -m asha.cli seed --worker-uid FIREBASE_WORKER_UID
```

The seed command is safe to repeat and never resets an existing record. Seed dates are relative to its first execution. Fictional records are labeled in the app; newly added beneficiaries are not marked fictional.

To try the supervisor flow, verify a second Firebase phone account and provision its UID:

```bash
uv run python -m asha.cli provision \
  --uid FIREBASE_SUPERVISOR_UID --name "Demo Facilitator" --role supervisor \
  --area "Demo block" --facility "Demo PHC"

uv run python -m asha.cli assign \
  --supervisor-uid FIREBASE_SUPERVISOR_UID --worker-uid FIREBASE_WORKER_UID
```

Provision an administrator using `--role admin`, a clinical/ANM reviewer using `--role clinical`, and an operations account using `--role technical_admin`. Programme/technical administrator roles must be provisioned through the CLI, not self-assigned. Assign a clinician to a worker with the same `assign` command, using the clinical UID as `--supervisor-uid`.

The web admin console can provision verified worker/supervisor/clinical accounts, deactivate users, and manage assignments. The mobile Admin tab can add/remove supervisor or clinical assignments. Repeat verification/provisioning for additional users; there are no hard-coded account limits.

### Approved rules and guidance

From `backend/`, provision an admin and clinician in the relevant state, then seed cited **drafts**:

```bash
uv run python -m asha.cli seed-policies --admin-uid FIREBASE_ADMIN_UID
```

The seed includes a cited HBNC schedule, procedural guidance in the three languages, and a report template—not diagnoses, medicines or automatically approved medical rules. A jurisdiction-authorized clinician must review/approve clinical policies in the web console. Admins approve report/incentive configurations. Approved content is immutable; create a new version for changes. Retiring a policy prevents new use but preserves existing records.

The supplied HBNC draft requires reviewer verification of day conventions, home-delivery timing within 24 hours, applicable state rules and exclusions. A newborn needs DOB/delivery metadata and clinical **routine-care** review before proposals appear. Special-care/individual-plan cases do not receive automatic routine schedules. Worker-spoken dates remain manual tasks; approved schedule dates are separately confirmed and their original dates survive rescheduling.

### 6. Try an end-to-end visit

1. Sign in as the provisioned worker and select **Try again** if provisioning happened after OTP.
2. In Speak, record with **In-app Wispr voice input**, allow that recording to be uploaded, and transcribe it. Alternatively use an installed Wispr floating bubble or type: `Visited Meena today for antenatal follow-up. Discussed the next PHC visit.`
3. Allow that transcript to be sent to the AI service, then prepare a draft. The seeded duplicate Meenas require household selection. Check every field and confirm.
4. Open Families > History to find the saved record. Add a worker-chosen follow-up in Home > Add follow-up.
5. In airplane mode, enter a manual visit for an already cached beneficiary. Confirming saves an **encrypted queued change**, not a final server record.
6. Reconnect and sync. Check Profile for rejected/conflicting changes. Generate a report and expand its source records.
7. Sign in as the assigned supervisor to inspect the team, permitted families, and reports.
8. Once approved rules and routine-care review are configured, confirm a newborn visit. The app opens that newborn's follow-up proposals; check the citation and dates before confirming tasks.
9. Ask for pending work or an explicitly dated/weekly report. Read the results aloud in the independent response language; review report source records, save a revision, then submit it from More tools → Report review.
10. Review referrals, internal activity evidence, notifications, support requests and job status through More tools or the web console.

## Offline and safety boundaries

- Only the worker's most recently fetched beneficiary directory and schedule are cached. Cache access expires after 24 hours. Visit histories/reports, new beneficiary creation, and AI interpretation require the server.
- Caches, queued changes, and voice-note drafts use encrypted, device-bound SecureStore chunks. A completed write publishes its manifest last. Large data sets will need a reviewed encrypted database rather than this compact prototype storage.
- Sync runs while the app is active/on reconnect, not as a guaranteed background job when Android kills the app. Pending/conflicting changes remain visible.
- Completing a task without changing its date preserves its rescheduling reason unless a new reason is supplied. Changing the date or resolving a task still requires an explanation.
- Account revocation is enforced online. An offline device cannot learn a new revocation until reconnecting; cache expiry limits offline access. Production needs an approved offline-access/device policy.
- Signing out clears cached schedules, but preserves account-specific encrypted unsynced changes and voice notes. Do not clear app storage/uninstall while changes are pending. PDF exports are temporarily cached for sharing and removed afterward; recipient copies cannot be recalled.
- The app obscures its workspace while inactive; this is not a guarantee against screenshots, compromised devices, or OS task-switcher capture.

## Credentials and deployment boundaries

The app does not diagnose, prescribe or invent care schedules. Clinical rules/guidance stay unavailable until authorized reviewers approve cited policy versions and routine-care eligibility. Referrals and evidence review are real internal case workflows, but no external government claim/payment/PHC API is implied or required.

Still needed from the operator: Firebase native/web configuration and backend identity; OpenAI or Groq credentials; approved Wispr API access; optional Twilio credentials; an Android SDK/device/signing setup; and authorized clinical policy approvals. Real OTP, microphone behavior, provider speech quality, push/SMS delivery and native installation cannot be verified without these. iOS native/device validation remains later.

Before real patient use, obtain clinical/privacy and programme approvals; review consent, vendor agreements, residency, retention/deletion, access and device policies; validate translations and speech with workers; perform PostgreSQL concurrency/load testing; configure database encryption, backup/restore, monitoring and incident response; and test the configured services on target devices. Start with fictional records only.

## Deploying on Render

`render.yaml` is a Render Blueprint for the API (free web service) and the web console (static site). Push the repository to GitHub, then in Render choose **New → Blueprint** and select the repository. Render prompts for every `sync: false` value (database URL, Firebase project, `AI_PROVIDER`, provider keys, CORS origin and the console's `VITE_*` values). For variables you don't use—e.g. `OPENAI_API_KEY` when `AI_PROVIDER=groq`—leave the value blank.

Then:

1. In the API service, open **Environment → Secret Files** and add `firebase-service-account.json` with the service-account JSON (Blueprints can't declare secret files).
2. Set `CORS_ORIGINS` to `["https://<console>.onrender.com"]` and the console's `VITE_API_URL` to `https://<api>.onrender.com`, then redeploy both. Add the console hostname to Firebase **Authorized domains**.
3. The API runs migrations on start. The background job worker is not in the Blueprint because Render workers are paid; add one with start command `uv run --no-sync python -m asha.jobs` if you need server reminders and queued reports.

Free web services sleep after inactivity; the first request can take about a minute.

Before the first push, confirm no secrets are staged: `git status --ignored` should list `.env` files and `*-service-account.json` as ignored.

## Development checks

```bash
npm run check
```

The runner keeps cache/temp output inside this workspace and runs backend lint/format/tests, mobile TypeScript/lint/format/tests, Expo compatibility/Android JavaScript export, and the web production build.

Backend tests use isolated in-memory SQLite and mocked provider boundaries. They cover authorization, confirmation/replay, ambiguity/conflicts, audit/report traceability, clinical approval/scheduling/retirement, referrals/evidence, consent and the actual Wispr request schema, packaged audio conversion, report jobs/retries/stale reminders, and migration preservation. Mobile tests cover offline replay, Unicode/account-safe storage, interrupted writes, local-reminder selection/opt-out, and translating UI without changing record text. These do **not** replace live provider, PostgreSQL concurrency or native-device validation.

Source layout: `mobile/src/` mobile workflows; `web/src/` programme console; `backend/asha/` API/models/voice/rules/jobs/operator tools; `backend/migrations/` additive migrations. Lockfiles are included. Original branding can be regenerated with `backend/.venv/bin/python scripts/generate_assets.py`.
