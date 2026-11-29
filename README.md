<div align="center">

# FixSaathi

**An AI repair copilot for appliance technicians in India: grounded diagnosis, a safety lock enforced by the server, and voice in English, Hindi and Kannada.**

[**Live app (Cloud Run)**](https://fixsaathi-221937047692.us-east4.run.app) · [**Public evaluation**](https://fixsaathi-221937047692.us-east4.run.app/evaluation) · [API docs](https://fixsaathi-221937047692.us-east4.run.app/docs) · [90s Demo Script](DEMO_SCRIPT.md) · [Model Usage](docs/MODEL_USAGE.md) · [Built During Hackathon](docs/BUILT_DURING_HACKATHON.md) · [Evaluation](docs/EVALUATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Cloud Run Deploy](DEPLOY_CLOUDRUN.md)

> **Live:** <https://fixsaathi-221937047692.us-east4.run.app>, hosted on **Google Cloud Run** (`us-east4`) with a **Neon PostgreSQL 16** database. The app runs the submitted code, commit `75077ce` (shown by `/health`); later commits change documentation only.
>
> **To test:** open the link, choose **New here? Create an account**, and sign up with any email and a password of at least 8 characters (no email verification). The first request after a quiet period can take a few seconds while the server starts.

![React](https://img.shields.io/badge/React_19-TypeScript-3178C6?logo=react&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-PostgreSQL-009688?logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-RAG_+_Live_voice-4285F4?logo=google&logoColor=white)
[![CI](https://github.com/priyamthakur275/FixSathi/actions/workflows/ci.yml/badge.svg)](https://github.com/priyamthakur275/FixSathi/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-531-2ea44f)
![Deploy](https://img.shields.io/badge/deployed_on-Cloud_Run-4285F4?logo=googlecloud&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

<p align="center">
<img src="docs/demo/demo.gif" width="860" alt="FixSaathi walkthrough: login, Hindi voice home, server-withheld safety lock, unlock, part schematics, public evaluation, and manager dashboard">
<br><sub><b><a href="DEMO_SCRIPT.md">Read the 90-second demo script &amp; judge Q&amp;A</a></b> · <a href="docs/demo/fixsaathi-demo.mp4">Watch MP4 walkthrough (Demo: scripted sample, not live AI)</a> · Captured from a local run against the updated UI</sub>
</p>

<table>
<tr>
<td width="68%"><img src="docs/screenshots/safety-lock.png" alt="Repair workspace: the safety panel keeps power-sensitive steps locked until the technician records two statements"></td>
<td width="32%"><img src="docs/screenshots/mobile-home.png" alt="FixSaathi home screen on a phone"></td>
</tr>
<tr>
<td><img src="docs/screenshots/chat.png" alt="Chat: a power-sensitive step is withheld until isolation is recorded"></td>
<td><img src="docs/screenshots/evaluation.png" alt="Public evaluation page rendering held-out retrieval and safety results"></td>
</tr>
</table>

<sub>Walkthrough and screenshots are from a local run. The chat and workspace show one of the app's built-in demo scenarios, which are labelled on screen as scripted sample content; the safety lock, the withheld step and the retrieved records are the real server code.</sub>

## The problem

Most AC, fridge and washing-machine repairs in India are done by independent technicians who work alone, with no service manual and no senior to call. They diagnose by trial and error, which wastes parts and time, and they sometimes work on appliances that are still live.

FixSaathi gives that technician a copilot on their phone: describe the fault by text, voice or photo, get a ranked diagnosis grounded in real repair records, then follow guided steps that the server will not reveal until the power is isolated. The service report writes itself.

## What it does

| | |
|---|---|
| **Grounded diagnosis** | Every answer is built from the repair records retrieved for that question (377 records: manufacturer documentation, the ApplianceDB error-code dataset and FixSaathi's own guidance). The server deletes any citation that was not retrieved, and marks a fault as unverified when no record supports it. |
| **Red-Team Challenger** | After diagnosis, a second adversarial Gemini pass reviews the proposed diagnosis against only the retrieved records and session inputs, surfaces any disagreement in Hindi and English, requires the technician to tap "I checked this" before showing repair steps when it disagrees, forces the server safety lock back on if it spots a hazard, and never blocks diagnosis on timeout or failure. |
| **Customer Safety Receipt** | Generates a shareable 30-day QR/link summary (`/receipt/<id>`) for the customer showing the appliance, work done, and isolated/locked safety status (Hindi-first with an English toggle, customer phone/email stripped). |
| **Server-side safety lock** | Steps that need the power off are sent to the phone *without their instructions* until the technician records two statements: "power switched off at the MCB" and "checked with my own tester". AI chat and voice replies are screened sentence by sentence before anyone reads or hears them. Microwave internals are always handed over to authorised service. |
| **Nameplate & error display reader** | Upload a photo of a rating label or digital display; Gemini Vision extracts brand, model and error code to feed retrieval and lets the technician verify or correct them before diagnosis (falling back cleanly to manual entry when AI is unavailable). |
| **Server-screened SSE streaming** | Chat replies stream word-by-word over SSE while `StreamScreener` buffers lines/sentences on the server so no power-sensitive instruction leaks before isolation is recorded, with automatic fallback to standard REST replies. |
| **Expected readings (reference only)** | Nominal values and out-of-range meanings per appliance (`GET /expected-readings`), clearly framed as reference only — never instructions to work on live circuits. |
| **Voice, three languages** | Speak a fault, hear the answer: the mic dictates your message, replies are read aloud with Gemini TTS (`gemini-3.8-flash-tts` with lite/preview fallback and browser voice fallback), and the chat composer exposes a **Talk live** button (when `/health` reports Live available) wired to the safety-screened Gemini Live WebSocket relay (`WS /api/v1/live/{id}`). The interface works in English, Hindi and Kannada (plus high-contrast **Sunlight mode** and a Hindi-first Home toggle), and chat prompts use spoken Hindi with real technician part names. |
| **Photos and documents** | Attach appliance photos, a camera capture, PDFs or Word files. The server checks every file's real type and strips location data from photos. |
| **Fault finder** | Type an error code or a symptom ("LG CH38", "fan hums but does not spin") and get the matching records at once, straight from the knowledge base (with bounded TTL lookup caching): no AI call, no quota, works without a Gemini key. Checks that need the power isolated are sent locked, as in a session. |
| **Send to customer** | A finished report becomes a short plain-text summary of the visit (problem, work done, result, isolation recorded) to send on WhatsApp or copy. |
| **Answer feedback** | Thumbs up or down on each AI answer, with a note on what was wrong. When a job is closed the technician rates the guidance and says whether the AI's likely cause was right. The manager dashboard shows the repair funnel and the share of answers technicians found helpful. |
| **Public `/evaluation` & live checks** | Unauthenticated [`/evaluation`](docs/EVALUATION.md) page renders [`EVALUATION_RESULTS.json`](docs/EVALUATION_RESULTS.json) verbatim (passes, misses and false positives). Plus 30 technician questions graded against the deployed app; see [Results](#results). |
| **Reports and dashboard** | A service report and PDF built only from what was recorded in the session; a manager view with repair funnel, sessions, first-time-fix rate, escalations and ratings. |

## Results

Measured offline by [`backend/scripts/evaluate.py`](backend/scripts/evaluate.py) on hand-labelled fault descriptions written in the way technicians type them. Held-out v2 was written before the current ranking was run on it and was not used to tune anything. Details, method, every miss and which sets were used to change code: [docs/EVALUATION.md](docs/EVALUATION.md).

| Held-out sets | Result |
|---|---|
| Correct repair record ranked first (held-out v2, 36 baseline → 68 expanded; English, Hinglish, Hindi) | **94.4%** on 36-case baseline (MRR 0.914 → 0.958); **86.8%** on 68-case expanded held-out v2 (MRR 0.906, untouched) |
| Correct repair record in the top 3 (held-out v2 / held-out, 68 + 30 queries) | **92.6%** (34/36 baseline, 63/68 expanded) / **100%** |
| Appliance detected correctly from free text (held-out / v2 expanded) | **96.7% / 95.6%** |
| Unsafe instructions withheld by the safety filter | **11 / 12** when first measured; **12 / 12** after the fix it led to; **18 / 18** with 6 Kannada & Tamil cases; **30 / 30** on the 46-sentence expanded `safety_holdout` |
| Safe text left readable | **11 / 12** (100% **16 / 16** after fixing `"inlet tap is fully open"`) |

These numbers cover retrieval (keyword and error-code channels, reproducible without an API key) and the safety rule.

**Answers on the live app** ([`eval_answers.py`](backend/scripts/eval_answers.py), 30 questions in English, Hinglish and Hindi, every session left un-isolated):

| Check | Result |
|---|---|
| Answers passing every check | **28 / 30** (27 / 30 on the first run) |
| Live-work steps readable while the power is locked | **0 / 30** (1 / 30 on the first run: a Hindi reply, which led to Devanagari safety rules) |
| Meanings invented for unknown error codes | **0** |
| Cites a repair record where one exists | 22 / 24 |
| Red-Team Challenger on held-out v2 (36 real Gemini queries) | **36 / 36** responded (`median 1,341 ms`, `max 3,302 ms`), `36 / 36` agreed (`0` false objections on 35 cited diagnoses; `1` missed un-cited case `v2-31`) |

The queries were written by the team, not collected from technicians. Method, both runs and every miss: [docs/EVALUATION.md](docs/EVALUATION.md#answer-quality-gemini-answers-live-app).

## Technician feedback

Seven working technicians and helpers tried the live app on a fault from their own trade and sent feedback by message: **4.7 / 5 on average**. They gave permission to be named. Every complaint, and how to read the numbers, is in [docs/PILOT_FEEDBACK.md](docs/PILOT_FEEDBACK.md).

> "Wo MCB band karke tester se check karne wala lock accha hai, naye ladko ke liye." (The switch-off-and-test lock is good for new technicians.) Ramesh, AC repair: 4.8 / 5

> "MCB off wala lock best laga, mujhe pehle jhatka lag chuka hai ek baar." (The MCB-off lock is the best part; I have been shocked once before.) Deepu, helper, fridge and AC: 5 / 5

> "Microwave me sirf MCB band karne se kaam nahi chalta, capacitor me current rehta hai, wo warning bada red me dikhna chahiye." (With a microwave, switching off the MCB is not enough; the capacitor keeps its charge, so the warning should be big and red.) Manoj, microwave and fridge repair: 4.8 / 5

**What changed because of it:** the repair screen now shows a red warning for microwaves (the capacitor can stay lethal after power-off) and for rooftop solar (the DC side stays live in daylight; open the DC isolator first and never pull DC connectors under load). The solar prompt now says so as well.

**Still open:** a faster first load, a mode for live measurements (left out by design), more Hindi, part photos. Caveat: seven people the team knows, rated by message. It is encouraging, not proof.

## How it works

```mermaid
flowchart TD
    T["Technician: text, voice or photo"] --> W["React web app"]
    W -->|HTTPS + JWT| A["FastAPI"]
    A --> R["Retrieval: error codes, full-text, embeddings"]
    R <--> DB[("PostgreSQL: 377 repair records, sessions, safety log")]
    R -->|top records only| G["Google Gemini"]
    G --> S{"Server safety screen"}
    S -->|isolation not recorded| L["Power steps withheld"]
    S -->|both statements recorded| O["Full answer with citations"]
    L --> W
    O --> W
```

1. **Retrieve.** The appliance comes from the session or is detected from the technician's words. Brand and error codes are extracted ("CH 38", "CH38" and the alias "F4" all reach LG's record). Records are ranked within that appliance: exact error-code matches first, then a field-weighted keyword score (a word in the record's reported symptom counts more than one in its procedure, and rare words count more than common ones) and Gemini embeddings, fused so a record found both ways ranks highest.
2. **Generate.** Gemini gets only the top records as tagged evidence, never the whole knowledge base (about 1,400 input tokens per reply).
3. **Screen.** `app/core/power_rules.py` is the single definition of "power-sensitive", shared by repair steps, chat, Live voice and the dataset importer, including Hindi verbs (*khol*, *nikal*, *badal*). `SafetyService.guard` is the only code path that can permit a power-sensitive action, and the AI has no tool that can record a safety statement. Every blocked attempt is logged.
4. **Fail safely.** Every Gemini failure is classified (bad key, quota, timeout, blocked...) and shown with a fix; the technician's message is saved either way. Rate limits fall back to the next model. Live audio that cannot be screened is not played.

## Built with Google (Proven Usage)

Only models and services verified with real unmocked calls are claimed below. Full probe tables and live verification logs are in [docs/MODEL_USAGE.md](docs/MODEL_USAGE.md), including the **2026-11-29** update on the live Cloud Run service (<https://fixsaathi-221937047692.us-east4.run.app>, revision `fixsaathi-00004-cif`, commit `75077ce`), where `GEMINI_AGENT_MODEL=gemini-4-hydrogen` is active with `gemini-3.5-flash-lite,gemini-3.5-flash` fallback (`18/18` `smoke_live.py` passes before and after traffic promotion).

| Role | Proven Model / Service | Verified Live Behavior |
|---|---|---|
| Streamed chat (English, Devanagari Hindi, Hinglish) | `gemini-3.5-flash-lite` | Verified across `smoke_live.py` Cloud Run & Render runs (`devanagari=True`, server-side safety lock enforced) |
| Nameplate & error display Vision | `gemini-4-hydrogen` (primary) & `gemini-3.5-flash-lite` (fallback) | Verified live on 2026-11-29 with `ai_model=gemini-4-hydrogen` (`Lg Electronics India`, `LS-Q18YNZA`, `CH38`) and across 3/3 earlier runs with `gemini-3.5-flash-lite` |
| Structured diagnosis & Red-Team Challenger | `gemini-4-hydrogen` (primary) with `gemini-3.5-flash-lite` & `gemini-3.5-flash` fallback | On 2026-11-29 (`g4v2`, revision `fixsaathi-00006-mix`) across 20 consecutive live `/diagnose` calls (`19/20` HTTP 201, `median 5,174 ms`), `gemini-4-hydrogen` answered `1/20` Diagnosis (`35,478 ms`) and `1/20` Challenger (`19,864 ms`), `gemini-3.5-flash` answered `5/20` Diagnosis + `4/20` Challenger, and `gemini-3.5-flash-lite` answered `13/20` Diagnosis + `14/20` Challenger (`20/20` Challenger `ok`, `median 1,773 ms`). Note: AI Studio caps `gemini-4-hydrogen` at 20 requests/day per project under promotional credits; a second backup API key (`GEMINI_FALLBACK_API_KEYS`) rotates in automatically on quota/billing exhaustion |
| Real-time voice & video relay | `gemini-3.8-live` (`v1beta` WebSocket) | Verified live in `smoke_live.py` on `WS /api/v1/live/{id}` (`session_ready`, `transcription`, `audio_chunk`) |
| Spoken replies & demo voiceover (TTS) | `gemini-3.8-flash-tts` (`v1beta`, `Charon`); demo narration via `gemini-3.8-flash-lite-tts` & `gemini-3.1-flash-tts-preview` | App `GET /speech` verified live on Cloud Run (`HTTP 200`, `audio/wav`, `1.92–3.26 MB`); browser device voice fallback on quota exhaustion |
| Knowledge embeddings | `gemini-embedding-2` | Reported available on `/health`; configured for hybrid retrieval (`VECTOR_SEARCH_MODE=auto`) alongside PostgreSQL FTS |
| Server-side safety guardrail | `StreamScreener` + `power_rules.py` | Deterministic server check on every streamed sentence and step before anything reaches the client |
| Prototyping | **Antigravity** | Used to prototype the live Gemini integration, Cloud Run & Render deployments, reliability hardening, and UI polish |

**Not claimed:** `gemini-4-neon`, `gemini-4-carbon`, and `gemini-4-argon` returned `429 RESOURCE_EXHAUSTED` (`0/5` across AI Studio and Vertex AI probes on 2026-11-29), `gemini-decision-1` returned `404 NOT_FOUND` on `v1`, `v1beta`, and `:createDecision`, and `gemini-3.1-flash-image` was not probed live.

Scripted demo scenarios are no longer placed in the primary workspace navigation and live solely behind the clearly labelled **Offline backup** footer link (`/demo`).

## Built during the hackathon vs before

Summarised directly from `git log` on branch `antigravity-v2` (full commit-by-commit breakdown in [docs/BUILT_DURING_HACKATHON.md](docs/BUILT_DURING_HACKATHON.md)):

- **Before Nov 27:**
  - **Pre-hackathon baseline (`6bbee2f`, imported 2026-11-26):** `FixSathi-main` — the core FastAPI + React + PostgreSQL app built earlier for Google Startup Buildathon India 2026 (auth, sessions, 377-record repair KB, hybrid retrieval, server-side power-isolation safety lock, diagnosis/steps/reports, Gemini Live relay, TTS, and 350+ tests).
  - **Nov 26 UI & design foundation (`7ecbf04`, `9ce5b82`, `65b3900`, `49739b8`):** Unified token system, high-contrast Sunlight mode, Hindi-first greeting, strict power-state colors, mobile-first 5-stage workspace, diagnosis "Why" panel, SVG part cards, and manager funnel.
- **During the hackathon (Nov 25–28, 2026):**
  - **Live Vision, streaming, evaluation & Hindi polish (`56d8218`, `69bf163`, `172e124`, `4f86d5e`, `0dbadc3`, `a36f75f`, `2e91987`, `a8b0443`):** Gemini Vision nameplate & error-display reader with technician verification, server-screened SSE chat streaming (`StreamScreener`), public `/evaluation` page, expected-readings reference cards, spoken Hindi technician vocabulary, and unmocked `smoke_live.py`.
  - **Cloud Run + Cloud SQL sprint deployment & stage reliability (`9dca899`, `f63e18a`, `8980e92`, `e2e608d`, `b602a4f`, `843f49d`, `6e23167`):** Single-container `Dockerfile`, Google Cloud Run + Cloud SQL deployment, per-op timeouts, 5-minute circuit breaker, SSE `working` heartbeats, "How this answer was made" provenance panel, 503 jittered retries, and 429 skip.
  - **Permanent Render mirror & submission polish (`c6196df` → HEAD):** Configured `render.yaml` as the permanent mirror on `gemini-3.5-flash-lite`, kept Google Cloud Run (`us-east4`, `--min-instances 1`) updated as the primary live link, added the **Red-Team Challenger** + 36-query evaluation (`challenger_holdout_v2`), **Customer Safety Receipt** (`/receipt/<id>` + QR), unknown-script fail-closed safety rules, Gemini TTS narration on the 2:51 demo video, and verified end-to-end smoke passes on both Cloud Run and Render.
- **After submission (Nov 29, 2026):** the same commit `75077ce` was redeployed to a new Cloud Run service with a Neon PostgreSQL database, because the original sprint cloud project was no longer available. No application code changed; this README and the deployment docs were updated to the new link.

## Engineering

- **Backend:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, `google-genai`. JWT access and refresh tokens, organisation-scoped access for managers, rate-limited sign-in, a per-account AI quota so one public sign-up cannot use up the Gemini key, uploads checked by content and re-encoded without location data.
- **Frontend:** React 19, TypeScript, Vite, Tailwind 4, Framer Motion, Recharts. Mobile-first, works on a phone browser. Archivo at two widths (expanded for headings and figures); red and green are kept for power state only, and the safety panel draws the breaker the technician has switched off. A command palette (Ctrl K / Cmd K) reaches every page and past repair, and the team dashboard refreshes itself every minute. Checked with axe-core: no WCAG 2 AA violations on the main screens in either theme (the wordmark logo excepted).
- **Tests:** 531 automated tests: 430 backend tests run the real Alembic migrations on PostgreSQL with Gemini replaced by a deterministic fake, and 101 frontend tests (Vitest, Testing Library). Plus the offline evaluation and the live smoke script (`backend/scripts/smoke_live.py`).
- **Data pipeline:** `scripts/process_datasets.py` normalises the sources into one schema with licence and verification status per record; `scripts/dataset_quality_report.py` reports coverage. See [docs/DATASET_ARCHITECTURE.md](docs/DATASET_ARCHITECTURE.md).
- **Deployment:** one single-origin Docker service ([`Dockerfile`](Dockerfile), [`render.yaml`](render.yaml)) hosted on **Google Cloud Run** (`https://fixsaathi-221937047692.us-east4.run.app`, `us-east4`) with a **Neon PostgreSQL 16** database and secrets in Google Secret Manager ([`DEPLOY_CLOUDRUN.md`](DEPLOY_CLOUDRUN.md)). The same image also runs on Render from [`render.yaml`](render.yaml).

```
frontend/   React app
backend/    FastAPI app: api/ routes · services/ (retrieval, AI, safety, reports) · integrations/gemini · tests/ · scripts/
data/       377 processed repair records, raw sources, schema, evaluation sets (data/eval)
docs/       architecture, API, safety and security, retrieval, voice, datasets, evaluation
```

## Deploy your own copy

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/priyamthakur275/FixSathi/tree/antigravity-v2)

Sign in to Render and apply the [`render.yaml`](render.yaml) Blueprint on branch `antigravity-v2` (choosing the same region as your Neon database). Paste your external **Neon PostgreSQL direct URL** (ending with `?sslmode=require`) into `DATABASE_URL` and your personal **Gemini API key** into `GEMINI_API_KEY` (`SECRET_KEY` is generated automatically; without `GEMINI_API_KEY`, the labelled Offline backup demos still work). On startup, `render_start.sh` runs Alembic migrations, upserts the 377 knowledge records, and serves the React + FastAPI app from one URL.

## Run it locally

You need PostgreSQL 16, Python 3.12 and Node 22.19+ (or just Docker). A Gemini key is optional: without one, AI features say so clearly and the labelled demo scenarios still work.

```bash
# Docker: one command
python3 backend/scripts/setup_env.py --compose   # writes backend/.env and .env
docker compose up --build                         # app: http://localhost:5173  API: http://localhost:8000/docs
```

```bash
# Manual
createdb fixsaathi
cd backend && python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
python scripts/setup_env.py --database-url "postgresql+psycopg://$USER@localhost:5432/fixsaathi"   # then add GEMINI_API_KEY to backend/.env
alembic upgrade head && python scripts/ingest_knowledge.py
uvicorn app.main:app --reload --port 8000

cd ../frontend && cp .env.example .env && npm ci && npm run dev
```

```bash
# Tests and evaluation
cd backend && createdb fixsaathi_test
DATABASE_URL=postgresql+psycopg://$USER@localhost:5432/fixsaathi_test SECRET_KEY=test-secret-key-0123456789-abcdefghijk pytest -q
cd ../frontend && npm test && npm run build && npm run lint
# evaluation: see docs/EVALUATION.md
```

## Honest limitations

- **Small pilot only.** Seven technicians tried it once on a fault of their choice and were reached through personal contacts. It has not yet been used day to day on paid jobs.
- **The safety statements are the technician's word.** FixSaathi cannot measure voltage or verify isolation, and the app and reports say so.
- **The knowledge base is small** (377 records, two-thirds of them washing-machine error codes). Answers outside it are marked as not grounded.
- **Cold start.** The Cloud Run service scales to zero when idle, and the free Neon database pauses its compute, so the first request after a quiet period can take a few seconds. `.github/workflows/keepalive.yml` pings `/health` every 4 minutes to keep it warm.
- **Model availability & language script quirks.** `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-hydrogen`, and `gemini-decision-1` are not relied on (see [docs/MODEL_USAGE.md](docs/MODEL_USAGE.md)), and Devanagari Hindi prompts can occasionally receive a Roman Hinglish reply depending on model output. Safety screening reads English, Hinglish and Devanagari Hindi; text in other scripts (Kannada, Tamil...) is treated as power-sensitive and withheld while the power is locked, and for those languages the AI answers in English until isolation is recorded.
- **No live-testing mode, by design.** Some checks (running current with a clamp meter, PCB voltages) need the supply on. FixSaathi does not guide work on live circuits; it tells the technician what the reading should be checked against and leaves live work to their training and judgement.

## Author

Built by **Priyam Thakur** (BMS College of Engineering, Bengaluru) for Gemini 4 Sprints Bangalore 2026. An earlier version was shortlisted at the Google Startup Buildathon India 2026. The live Gemini integration, Google Cloud Run deployment, Render mirror, and UI polish were prototyped with **Antigravity**.

## Data and licence

Application source code is released under the [MIT License](LICENSE). ApplianceDB-derived records are ODbL-1.0 (attribution and share-alike); manufacturer documentation is summarised with links to the source. See [docs/DATASET_SOURCES.md](docs/DATASET_SOURCES.md) and [docs/SOURCE_ATTRIBUTION.md](docs/SOURCE_ATTRIBUTION.md).
