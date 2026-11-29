# Deploy FixSaathi to Google Cloud Run (single service + external PostgreSQL 16)

**Live deployment:** <https://fixsaathi-221937047692.us-east4.run.app> (project `fixsaathi-516006`, region `us-east4`, service `fixsaathi`, database on Neon PostgreSQL 16).

FixSaathi builds into one container image (`Dockerfile`): Vite compiles the React 19 frontend into `/app/web` (`VITE_API_BASE_URL=""` for same-origin API, SSE, and WebSocket calls), and FastAPI serves both the UI and API as non-root `USER app` on `$PORT` (`8080`), running idempotent Alembic migrations (`alembic upgrade head`) and seeding the 377 repair records (`ingest_knowledge.py --if-present`) on startup (`backend/scripts/render_start.sh`).

Secrets live **only** in Google Secret Manager — never in git, container images, or logs.

---

## 1. Set project, region and enable APIs

```bash
export PROJECT_ID="fixsaathi-516006"   # use your own project ID
export REGION="us-east4"

gcloud auth login
gcloud config set project "$PROJECT_ID"

gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com
```

---

## 2. Create the database (Neon, free tier)

1. In the [Neon console](https://console.neon.tech), create a project with **Postgres 16** in **AWS US East (N. Virginia)**, close to Cloud Run `us-east4`.
2. Use the **direct** (not pooled) connection string. It ends with `?sslmode=require`.

`app/config.py` rewrites `postgresql://` to `postgresql+psycopg://`, so the URL can be stored as Neon gives it. Migrations and the 377-record seed run automatically on first boot.

---

## 3. Store the secrets without printing them

```bash
for S in DATABASE_URL GEMINI_API_KEY SECRET_KEY; do
  gcloud secrets create "$S" --replication-policy="automatic" 2>/dev/null || true
done

# DATABASE_URL straight from the Neon CLI (approve the browser login when asked)
npx neonctl@latest auth
npx neonctl@latest connection-string --project-id "<neon-project-id>" --branch production \
    --database-name neondb --role-name neondb_owner --pooled=false \
  | sed 's/&channel_binding=require//' | tr -d '\n' \
  | gcloud secrets versions add DATABASE_URL --data-file=-

# GEMINI_API_KEY: paste the key, press Enter, then Ctrl+D (nothing is echoed to logs)
gcloud secrets versions add GEMINI_API_KEY --data-file=-

# SECRET_KEY: generated and piped directly
python3 -c "import secrets, sys; sys.stdout.write(secrets.token_urlsafe(48))" \
  | gcloud secrets versions add SECRET_KEY --data-file=-
```

Let the Cloud Run runtime service account read them:

```bash
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
SERVICE_ACCOUNT="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

for S in GEMINI_API_KEY SECRET_KEY DATABASE_URL; do
  gcloud secrets add-iam-policy-binding "$S" \
    --member="serviceAccount:${SERVICE_ACCOUNT}" \
    --role="roles/secretmanager.secretAccessor"
done
```

---

## 4. Deploy the single service

`STORAGE_PROVIDER=database` keeps uploaded technician photos in PostgreSQL so they survive new revisions. The `^@^` delimiter keeps the comma inside `GEMINI_AGENT_FALLBACK_MODELS`.

```bash
gcloud run deploy fixsaathi \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 3 \
  --memory 1Gi \
  --timeout 300 \
  --cpu-boost \
  --quiet \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SECRET_KEY=SECRET_KEY:latest,DATABASE_URL=DATABASE_URL:latest" \
  --set-env-vars "^@^APP_ENV=production@GIT_COMMIT=$(git rev-parse --short HEAD)@STORAGE_PROVIDER=database@VECTOR_SEARCH_MODE=auto@GEMINI_AGENT_MODEL=gemini-3.5-flash-lite@GEMINI_FAST_MODEL=gemini-3.5-flash-lite@GEMINI_AGENT_FALLBACK_MODELS=gemini-3.5-flash,gemini-3.1-flash-lite@GEMINI_THINKING_LEVEL=low@GEMINI_EMBED_MODEL=gemini-embedding-2@GEMINI_LIVE_MODEL=gemini-3.8-live@GEMINI_TTS_MODEL=gemini-3.8-flash-tts@NANO_BANANA_MODEL=gemini-3.1-flash-image"

SERVICE_URL=$(gcloud run services describe fixsaathi --region "$REGION" --format="value(status.url)")
gcloud run services update fixsaathi --region "$REGION" --update-env-vars "CORS_ORIGINS=$SERVICE_URL" --quiet
echo "Public URL: $SERVICE_URL"
```

`--min-instances 0` means you pay only while requests are served. For a live stage demo, `--min-instances 1 --no-cpu-throttling` removes the cold start at the cost of an always-on instance.

---

## 5. Verify the public deployment

```bash
curl -fsS "$SERVICE_URL/health"     # expect "status":"ok", the deployed commit, "database":"ok"
python backend/scripts/smoke_live.py --base-url "$SERVICE_URL"
```

---

## 6. Current revision and safe rollout

- **Serving (100% traffic):** revision `fixsaathi-00002-zdn`, built from commit `75077ce`. Verified on 2026-11-29: `/health` ok with `database: ok` and AI configured; `/`, `/login`, `/evaluation`, `/docs` and `/demo.mp4` return 200; a locked chat stream withheld its power steps; sign-up, sign-in, session creation and a cited diagnosis (3.9 s) all succeeded.

Deploy any change as a tagged candidate with `--no-traffic`, run `smoke_live.py` on its tagged URL, and shift traffic only if every check passes:

```bash
gcloud run deploy fixsaathi --source . --region "$REGION" --no-traffic --tag candidate --quiet

CANDIDATE_URL="https://candidate---fixsaathi-221937047692.us-east4.run.app"
python backend/scripts/smoke_live.py --base-url "$CANDIDATE_URL"

gcloud run services update-traffic fixsaathi --region "$REGION" --to-latest
```

Roll back instantly by sending all traffic to the previous revision:

```bash
gcloud run services update-traffic fixsaathi --region "$REGION" --to-revisions fixsaathi-00002-zdn=100
```

---

## Optional: Cloud SQL instead of Neon

To keep the database inside Google Cloud, create a Cloud SQL for PostgreSQL 16 instance in the same region, enable `sqladmin.googleapis.com`, grant the service account `roles/cloudsql.client`, store a Unix-socket URL (`postgresql://USER:PASS@/DB?host=/cloudsql/PROJECT:REGION:INSTANCE`) in `DATABASE_URL`, and add `--add-cloudsql-instances "PROJECT:REGION:INSTANCE"` to the deploy command.
