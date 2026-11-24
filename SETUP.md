# ASHA Saathi — Setup, Deployment and APK Guide

This guide takes you from an empty set of accounts to:

1. A deployed **backend API** and **web console** on Render,
2. A hosted **PostgreSQL** database,
3. An installable **Android APK** for workers' phones.

Follow the sections in order. Every value you copy is labelled with exactly where it goes. **Never paste secrets into chat, GitHub, the web console's `VITE_*` values or the mobile app's `EXPO_PUBLIC_*` values.**

> Use fictional records only until you have completed device testing, access-control checks and the approvals described in `README.md`.

---

## 0. What you need

| Account / tool | Used for | Cost |
|---|---|---|
| [GitHub](https://github.com) | Hosting the code for Render and EAS | Free |
| [Firebase](https://console.firebase.google.com) | Phone OTP login and push notifications | Spark is free; real SMS OTP needs Blaze billing (Firebase test numbers work without it) |
| [Neon](https://neon.com) | PostgreSQL database | Free tier |
| [Render](https://render.com) | Backend API + web console | Free tier (API sleeps when idle) |
| [Groq](https://console.groq.com) **or** [OpenAI](https://platform.openai.com) | Transcript interpretation | Usage-based |
| [Expo / EAS](https://expo.dev) | Cloud APK builds | Free tier (limited builds, queued) |
| Wispr developer access *(optional)* | In-app voice transcription | Requires Wispr organization approval |

On your computer: **Node.js 22.23+**, **Python 3.12+**, **[uv](https://docs.astral.sh/uv/)** and **Git**. An Android phone for installing the APK. You do **not** need Android Studio for cloud APK builds.

Install project dependencies once, from the project root:

```bash
mkdir -p .cache/tmp
export npm_config_cache="$PWD/.cache/npm" UV_CACHE_DIR="$PWD/.cache/uv" TMPDIR="$PWD/.cache/tmp"
npm --prefix mobile ci
npm --prefix web ci
uv sync --project backend --locked --group dev
```

---

## 1. Firebase (login and notifications)

Use **one** Firebase project for the backend, Android app and web console.

### 1.1 Create the project
1. Firebase Console → **Create project**. Note the **Project ID** (Project settings → General). Not the display name.
2. **Authentication → Sign-in method → Phone → Enable.**
3. **Authentication → Settings → SMS region policy** → allow the countries you need (e.g. India).
4. *(Development without SMS billing)* **Authentication → Sign-in method → Phone → Phone numbers for testing** → add fictional numbers with fixed codes, e.g. `+91 99999 00001` / `123456`.

### 1.2 Register the Android app
1. Project settings → **Your apps → Add app → Android**.
2. Package name: **`in.ashasaathi.mobile`** (must match exactly).
3. Skip the SHA fingerprints for now; you'll add them in [step 6.4](#64-register-the-signing-fingerprints-with-firebase).
4. Download **`google-services.json`** and save it as `mobile/google-services.json`.

### 1.3 Register the web app
1. Project settings → **Your apps → Add app → Web**.
2. From the config object shown, keep these four values for [step 4](#4-deploy-on-render): `apiKey`, `authDomain`, `projectId`, `appId`.

### 1.4 Backend service account
1. Project settings → **Service accounts → Firebase Admin SDK → Generate new private key**.
2. Save the downloaded file as `backend/firebase-service-account.json`.

Both `google-services.json` and `*-service-account.json` are already gitignored.

---

## 2. Database (Neon)

1. Neon → **Create project** (choose a region near your users, e.g. Singapore/Mumbai if offered).
2. Click **Connect**, copy the connection string. It looks like:
   ```
   postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require&channel_binding=require
   ```
3. Change **only the prefix** `postgresql://` → **`postgresql+psycopg://`**. Keep everything else, including `?sslmode=...`.

This final value is your **`DATABASE_URL`**.

---

## 3. AI provider and optional services

### 3.1 Groq (or OpenAI)
- **Groq:** [console.groq.com/keys](https://console.groq.com/keys) → **Create API Key**. You'll set `AI_PROVIDER=groq` and `GROQ_API_KEY`.
- **OpenAI instead:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys), add billing. Set `AI_PROVIDER=openai` and `OPENAI_API_KEY`.

Only the selected provider's key is used. Switch any time by changing `AI_PROVIDER` and redeploying.

### 3.2 Wispr (optional)
Request API access at [platform.wisprflow.ai](https://platform.wisprflow.ai). After approval: **API Keys → Create new key** → `WISPR_API_KEY`, and set `ALLOW_EXTERNAL_SPEECH=true`. Without it, workers can still type, or use the installed Wispr Flow app's floating bubble to dictate into the text field.

### 3.3 Twilio
Not required. Leave all `TWILIO_*` values empty; push and on-device reminders work without it.

---

## 4. Deploy on Render

### 4.1 Push the code to GitHub
From the project root:

```bash
git init
git add .
git status --short | grep -E "\.env$|service-account|google-services|GoogleService" && echo "STOP: secret staged" || echo "OK: no secrets staged"
git commit -m "ASHA Saathi"
```

Create a **private** repository on GitHub, then:

```bash
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

### 4.2 Create both services from the Blueprint
1. Render Dashboard → **New → Blueprint** → connect GitHub → select your repository.
2. Render reads `render.yaml` and shows two services: **`asha-saathi-api`** and **`asha-saathi-console`**.
3. Fill the prompted values:

**API (`asha-saathi-api`)**

| Key | Value |
|---|---|
| `DATABASE_URL` | Your Neon URL from step 2 (with `postgresql+psycopg://`) |
| `FIREBASE_PROJECT_ID` | Firebase Project ID |
| `AI_PROVIDER` | `groq` (or `openai`) |
| `GROQ_API_KEY` | Groq key (leave empty if using OpenAI) |
| `OPENAI_API_KEY` | OpenAI key (leave empty if using Groq) |
| `ALLOW_EXTERNAL_AI` | `true` |
| `WISPR_API_KEY` | Wispr key, or leave empty |
| `CORS_ORIGINS` | `[]` for now; you'll fill it in step 4.4 |

**Web console (`asha-saathi-console`)**

| Key | Value |
|---|---|
| `VITE_API_URL` | Temporarily `https://asha-saathi-api.onrender.com`; fix in step 4.4 |
| `VITE_FIREBASE_API_KEY` | Web `apiKey` from step 1.3 |
| `VITE_FIREBASE_AUTH_DOMAIN` | Web `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | Web `projectId` |
| `VITE_FIREBASE_APP_ID` | Web `appId` |

4. Click **Apply**. Render builds and deploys both services.

### 4.3 Add the Firebase secret file
Blueprints can't contain secret files, so add it once by hand:

1. Open **`asha-saathi-api` → Environment → Secret Files → Add Secret File**.
2. Filename: **`firebase-service-account.json`**.
3. Contents: paste the full JSON from `backend/firebase-service-account.json`.
4. **Save, rebuild, and deploy.**

### 4.4 Connect the services
Copy the real URLs shown at the top of each Render service, e.g.
`https://asha-saathi-api-ab12.onrender.com` and `https://asha-saathi-console-cd34.onrender.com`.

1. **API → Environment** → `CORS_ORIGINS` = `["https://asha-saathi-console-cd34.onrender.com"]` (your real console URL, no trailing slash) → Save and deploy.
2. **Console → Environment** → `VITE_API_URL` = your real API URL → **Save, rebuild, and deploy** (Vite values are baked in at build time).
3. **Firebase → Authentication → Settings → Authorized domains → Add** → `asha-saathi-console-cd34.onrender.com` (hostname only).

### 4.5 Verify the backend
Open `https://<your-api>.onrender.com/health`. Expected:

```json
{"status":"ok","service":"asha-saathi"}
```

The first request after idling can take about a minute (free plan wake-up). Database migrations run automatically on each start.

---

## 5. Create the first accounts

Logging in with OTP proves the phone number; an administrator must still **provision** each account.

### 5.1 Point your local CLI at the hosted database
Create `backend/.env` (gitignored) with:

```env
DATABASE_URL=<same Neon URL as Render>
FIREBASE_PROJECT_ID=<your project id>
GOOGLE_APPLICATION_CREDENTIALS=./firebase-service-account.json
```

### 5.2 Provision the administrator
1. Open the deployed web console and sign in with your phone number (or a Firebase test number).
2. The console shows **"Verify your account"** with your **UID**. (Also visible in Firebase → Authentication → Users.)
3. From `backend/`:

```bash
uv run python -m asha.cli provision \
  --uid <ADMIN_UID> --name "Programme Admin" --role admin \
  --state Karnataka --district Mysuru --area "Demo block" --facility "Demo PHC"
```

4. Reload the console. You now have the admin views.

### 5.3 Add workers, supervisors and clinicians
Each person first signs in once (APK for workers, web console for others) so a Firebase UID exists. Then either:

- **Web console → Users** (admin): provision worker / supervisor / clinical accounts and assignments, or
- **CLI**:
  ```bash
  uv run python -m asha.cli provision --uid <UID> --name "Lakshmi" --role worker \
    --state Karnataka --district Mysuru --area "Demo village" --facility "Demo PHC"
  uv run python -m asha.cli assign --supervisor-uid <SUPERVISOR_UID> --worker-uid <WORKER_UID>
  ```

Use `--role technical_admin` for an operations-only account.

### 5.4 Optional demo data and draft rules
```bash
uv run python -m asha.cli seed --worker-uid <WORKER_UID>          # fictional households
uv run python -m asha.cli seed-policies --admin-uid <ADMIN_UID>   # cited DRAFT rules
```
Draft clinical rules have no effect until a clinician approves them in the web console.

---

## 6. Build the Android APK

APKs are built in Expo's cloud (EAS); no Android Studio required. Run these from the **`mobile/`** directory.

### 6.1 Sign in and link the project
```bash
cd mobile
export npm_config_cache="$PWD/../.cache/npm"
npx --yes eas-cli@latest login
npx --yes eas-cli@latest init
```

`init` creates an Expo project and prints a **project ID**. Because this app uses `app.config.ts`, add that ID yourself: in `mobile/app.config.ts`, inside `const config: ExpoConfig = { ... }`, add:

```ts
  extra: { eas: { projectId: "<PROJECT_ID_FROM_INIT>" } },
```

The project ID is not a secret; commit it.

### 6.2 Set the APK's build-time values
`mobile/.env` and `google-services.json` are gitignored, so EAS cloud builds can't see them. Store them in EAS for the **`preview`** environment (the APK profile):

```bash
npx --yes eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_API_URL \
  --value https://<your-api>.onrender.com --visibility plaintext
npx --yes eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_ALLOW_HTTP \
  --value false --visibility plaintext
npx --yes eas-cli@latest env:set --environment preview --name GOOGLE_SERVICES_JSON \
  --type file --value ./google-services.json --visibility secret
```

Repeat with `--environment production` when you later build for the Play Store.

### 6.3 Build
```bash
npm run build:apk
```
(Equivalent to `eas build --platform android --profile preview`. From the project root, `npm run apk` does the same.)

On the first build, accept **"Generate a new Android Keystore"**. EAS stores the signing key for you; keep using EAS for every future build of this app so updates install over the old version.

When the build finishes, the terminal and the expo.dev build page show a **download link and QR code** for the `.apk`.

### 6.4 Register the signing fingerprints with Firebase
Phone login on Android requires Firebase to recognise the app's signing certificate.

1. Show the fingerprints:
   ```bash
   npx --yes eas-cli@latest credentials --platform android
   ```
   Select the **preview** profile → **Keystore**. Copy **SHA-1** and **SHA-256**.
2. Firebase → Project settings → your Android app → **Add fingerprint**, add both.
3. Download the updated `google-services.json` again into `mobile/`, then replace the EAS copy:
   ```bash
   npx --yes eas-cli@latest env:set --environment preview --name GOOGLE_SERVICES_JSON \
     --type file --value ./google-services.json --visibility secret
   ```
4. Run `npm run build:apk` again. Install this second build.

Sideloaded APKs often can't pass Play Integrity, so Firebase may briefly open a reCAPTCHA browser check during login. This is expected and needs the SHA-1 above.

### 6.5 Install on a phone
1. On the phone, open the download link or scan the QR code.
2. Allow **Install unknown apps** for your browser when Android asks.
3. Open **ASHA Saathi**, choose languages, enter the phone number, and enter the OTP.
4. If the account isn't provisioned yet, the app shows its **account ID (UID)**, which the worker can copy and send to the administrator. Provision it ([step 5.3](#53-add-workers-supervisors-and-clinicians)) and tap **Try again**.

To share with workers, send the same download link. Phones with USB debugging can also use `adb install asha-saathi.apk`.

---

## 7. Updating after changes

| You changed | Do this |
|---|---|
| Backend code | `git push`. Render redeploys the API automatically |
| Web console code or `VITE_*` values | `git push`, or **Save, rebuild, and deploy** on the console |
| A backend secret (e.g. switch `AI_PROVIDER`) | Render → API → Environment → edit → **Save and deploy** |
| Mobile code or `EXPO_PUBLIC_*` values | `npm run build:apk` and reinstall/share the new APK |
| `google-services.json` | Rerun the `eas env:set ... GOOGLE_SERVICES_JSON` command from step 6.4, then rebuild the APK |

---

## 8. Optional next steps

- **Background worker** (server-side reminders, queued reports): Render → **New → Background Worker**, same repo, Root Directory `backend`, Build `uv sync --locked --no-dev`, Start `uv run --no-sync python -m asha.jobs`. Copy the API's environment variables and secret file (an Environment Group helps). Render workers are a paid service.
- **Play Store:** `npm run build:aab` produces an `.aab`. After uploading to Play, also add Play's **App signing** SHA-1/SHA-256 to Firebase.
- **iOS:** requires an Apple Developer account, a Firebase iOS app (`GoogleService-Info.plist`, provided to EAS via a `GOOGLE_SERVICE_INFO_PLIST` file variable) and device testing. Not yet validated.

---

## 9. Troubleshooting

| Symptom | Likely cause → fix |
|---|---|
| App/console says **"HTTPS is required"** | `EXPO_PUBLIC_API_URL` / `VITE_API_URL` must start with `https://`; rebuild after fixing |
| Console login fails with an **auth/unauthorized-domain** error | Add the console hostname to Firebase Authorized domains (step 4.4) |
| Browser shows a **CORS** error | `CORS_ORIGINS` must exactly match the console URL, including `https://`, with no trailing slash |
| OTP never arrives | Phone sign-in or the SMS region policy isn't enabled, Blaze billing isn't on, or use a Firebase test number |
| Android login error about app verification | SHA-1/SHA-256 not added, or the APK was built before updating `google-services.json` (step 6.4) |
| "An administrator must provision your account" | Provision the UID (step 5) and tap **Try again** |
| First request times out | Free Render service was asleep. Open `/health`, wait, retry |
| "AI is not configured" | `ALLOW_EXTERNAL_AI=true` and the key matching `AI_PROVIDER` must both be set |
| "AI service unavailable" with Groq | Invalid `GROQ_API_KEY`, or `GROQ_MODEL` lacks structured-output support (use `openai/gpt-oss-120b`) |
| Render deploy fails at migration | `DATABASE_URL` must start with `postgresql+psycopg://` and keep `?sslmode=require` |
| EAS build fails: missing `google-services.json` | Create the `GOOGLE_SERVICES_JSON` file variable for the profile's environment (step 6.2) |
