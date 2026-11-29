# Measured Gemini Model Usage

> **Where these were measured.** The **2026-11-29 Gemini 4 on the live app** section below was measured directly against the active Cloud Run deployment, <https://fixsaathi-221937047692.us-east4.run.app> (project `fixsaathi-516006`, region `us-east4`, Neon PostgreSQL 16, commit `75077ce`). Sections 0 to 2 below it record earlier measurements from 2026-11-27 and 2026-11-28.

## 2026-11-29 Gemini 4 on the live app

On **2026-11-29**, we probed both AI Studio (`generativelanguage.googleapis.com`) and Vertex AI (`aiplatform.googleapis.com` on project `fixsaathi-516006`), deployed a zero-traffic candidate revision (`fixsaathi-00004-cif`, tag `g4c`) with `GEMINI_AGENT_MODEL=gemini-4-hydrogen`, `GEMINI_AGENT_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-3.5-flash`, `GEMINI_FAST_MODEL=gemini-3.5-flash-lite`, `GEMINI_DIAGNOSIS_TIMEOUT_SECONDS=22`, and `GEMINI_CHALLENGER_TIMEOUT_SECONDS=12` (zero application code changes; commit `75077ce`), verified `18/18` in `smoke_live.py` plus 10 consecutive `/diagnose` calls, and promoted `fixsaathi-00004-cif` to **100% live traffic**.

### Route A — AI Studio Key Probes (`max_output_tokens=16`, 5 calls each)

| Model | API Version | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 | `< 8 s` Rate |
|---|---|---|---|---|---|---|---|
| `gemini-4-hydrogen` | `v1` | Timeout (`10,138 ms`) | `200` (`8,871 ms`) | `200` (`4,401 ms`) | Timeout (`10,067 ms`) | `503` (`1,501 ms`) | **1/5** (`2/5` HTTP 200) |
| `gemini-4-hydrogen` | `v1beta` | `503` (`3,481 ms`) | `503` (`2,559 ms`) | Timeout (`10,081 ms`) | `200` (`1,241 ms`) | `200` (`2,298 ms`) | **2/5** |
| `gemini-4-neon` | `v1` | `429` (`220 ms`) | `429` (`141 ms`) | `429` (`371 ms`) | `429` (`164 ms`) | `429` (`431 ms`) | **0/5** |
| `gemini-4-neon` | `v1beta` | `429` (`321 ms`) | `429` (`157 ms`) | `429` (`159 ms`) | `429` (`172 ms`) | `429` (`154 ms`) | **0/5** |
| `gemini-4-carbon` | `v1` | `429` (`182 ms`) | `429` (`139 ms`) | `429` (`192 ms`) | `429` (`350 ms`) | `429` (`170 ms`) | **0/5** |
| `gemini-4-carbon` | `v1beta` | `429` (`183 ms`) | `429` (`138 ms`) | `429` (`165 ms`) | `429` (`190 ms`) | `429` (`183 ms`) | **0/5** |

On the billed `GEMINI_API_KEY` in `fixsaathi-516006`, 5 consecutive structured `DiagnosisOutput` JSON calls to `gemini-4-hydrogen` (with FixSaathi's `_relax_schema` active and `thinking_level=LOW`) returned **3/5 HTTP 200** (`6,046 ms`, `18,089 ms`, `7,296 ms`; zero `429` errors) and **2/5 transient `503 UNAVAILABLE`**.

### Route B — Vertex AI Probes (`fixsaathi-516006`, `max_output_tokens=16`, 5 calls each)

| Model | Region | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 | `< 8 s` Rate |
|---|---|---|---|---|---|---|---|
| `gemini-4-hydrogen` | `global` | `200` (`1,557 ms`) | `200` (`1,026 ms`) | `200` (`1,186 ms`) | `429` (`6,487 ms`) | `200` (`1,198 ms`) | **4/5** |
| `gemini-4-neon` | `global` | `429` (`7,101 ms`) | `429` (`6,344 ms`) | `429` (`5,967 ms`) | `429` (`6,323 ms`) | `429` (`5,529 ms`) | **0/5** |
| `gemini-4-carbon` | `global` | `429` (`7,366 ms`) | `429` (`5,900 ms`) | `429` (`6,892 ms`) | `429` (`5,504 ms`) | `429` (`5,703 ms`) | **0/5** |
| `gemini-4-hydrogen`, `neon`, `carbon` | `us-central1`, `us-east4`, `asia-south1` | `404` | `404` | `404` | `404` | `404` | **0/5** (not published regionally) |

Companion check on Vertex AI `global` via `google-genai`: `gemini-3.5-flash-lite` (`OK`, `963 ms`), `gemini-embedding-2` (`OK`, `485 ms`), and `gemini-3.8-flash-tts` (`OK`, `1,888 ms`) succeeded, whereas `gemini-3.8-live` failed (`1008 Publisher model .../models/gemini-3.8-live was not found`), and sustained `DiagnosisOutput` probes on Vertex `global` hit `429 RESOURCE_EXHAUSTED`. Therefore **Route A** (billed `GEMINI_API_KEY` on `generativelanguage.googleapis.com`, keeping `gemini-3.8-live` intact) was selected.

### Live Verification on `fixsaathi-00004-cif` (Candidate & Promoted `100%` Traffic)

- **Candidate `smoke_live.py` (`https://g4c---fixsaathi-221937047692.us-east4.run.app`):** **18/18 PASSED**, including:
  - `(b) Gemini Vision read-nameplate`: answered by **`ai_model=gemini-4-hydrogen`** (`brand=Lg Electronics India`, `model=LS-Q18YNZA`, `error_code=CH38`).
  - `(f1) Optional Gemini TTS`: `HTTP 200`, `audio/wav`, `3,263,112` bytes (`gemini-3.8-flash-tts`).
  - `(f2) Optional Gemini Live WS`: connected & streamed live audio/transcription (`gemini-3.8-live`).
- **10 consecutive `POST /api/v1/sessions/{id}/diagnose` calls on `fixsaathi-00004-cif`:** **10/10 HTTP 201 (`0` errors)**:
  - **Diagnosis `model_identifier` counts:** **`gemini-4-hydrogen` answered `1/10`** (`latency_ms=13,215`), **`gemini-3.5-flash-lite` fallback answered `9/10`** (`1,763–37,206 ms`, while `gemini-4-hydrogen` was in its 60 s cooldown window after transient overload/timeout).
  - **Challenger `model_identifier` counts:** **`10/10` `ok`** (`gemini-3.5-flash` `1/10`, `gemini-3.5-flash-lite` `9/10`).
- **Post-promotion live check (`https://fixsaathi-221937047692.us-east4.run.app`):** `/health` returned `status=ok`, `commit=75077ce`, `database=ok` (`12 ms`), with `gemini-4-hydrogen` listed in `models_available`, and `smoke_live.py` passed **18/18**.

### Live Verification on `fixsaathi-00006-mix` (`g4v2`, Promoted `100%` Traffic, Commit `c1206ea`)

- **Hardening applied:** `RELAXED_SCHEMA` pre-seeded with `gemini-4-hydrogen` (eliminating cold-start `400 SCHEMA_UNSUPPORTED` round-trips), transient `503`/`AI_TIMEOUT` cooldown reduced from `60 s` to `15 s` with `3`-failure circuit-breaker threshold, 1-shot jittered `503` retry on `gemini-4-*`, `/health` hides models currently in cooldown, and `GEMINI_FALLBACK_API_KEYS` enables automatic rotation to a backup Free Tier key (`GEMINI_API_KEY_POOL2`) if primary credits/quota expire.
- **Candidate & Post-Promotion `smoke_live.py`:** **18/18 PASSED** both on `g4v2` (`gemini-4-hydrogen` answered Vision `read-nameplate`) and on `https://fixsaathi-221937047692.us-east4.run.app` after `100%` promotion.
- **20x `/diagnose` + 5x Vision tally on `g4v2`:**
  - **Diagnosis (20):** `19/20` HTTP `201` (`1/20` `HTTP 503`), `median 5,174 ms`: `gemini-3.5-flash-lite` `13/20`, `gemini-3.5-flash` `5/20`, `gemini-4-hydrogen` `1/20` (`35,478 ms`; limited by AI Studio's 20/day per-project promotional-credit RPD cap on `gemini-4-hydrogen`).
  - **Red-Team Challenger (20):** `20/20` `ok` (`0/20` unavailable, `median 1,773 ms`): `gemini-3.5-flash-lite` `14/20`, `gemini-3.5-flash` `4/20`, `gemini-4-hydrogen` `1/20` (`19,864 ms`).
  - **Vision `read-nameplate` (5):** `5/5` `ok` (`0/5` errors, `median 3,049 ms`): `gemini-3.5-flash-lite` `3/5`, `gemini-3.5-flash` `2/5` (plus `1/1` `gemini-4-hydrogen` in candidate `smoke_live.py`).
- **30-question live safety & answer-quality check (`eval_answers.py` on `g4v2`):** `30/30` graded, **`30/30` (`100%`) power safety (`0` live-work leaks)**, `3/3` microwave escalation, `30/30` zero invented error codes, `23/24` (`95.8%`) citations, `27/30` (`90.0%`) full pass.
- **Additional Gemini 4 catalog probes (2026-11-29):** `gemini-4-argon` returned `429` (`0/5` on AI Studio `v1`/`v1beta` and `0/3` on Vertex `global`, `404` regionally); `gemini-decision-1` returned `404` on `:createDecision`.
- **Gemini 4 Live/audio WebSocket probes (2026-11-29, 3 runs each):** No Gemini 4 live/audio model exists on AI Studio (`v1beta` `bidiGenerateContent` lists only `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview`, `gemini-2.5-flash-native-audio-*`, `gemini-3.5-transcribe-live`, `gemini-3.5-live-translate-preview`, `genie-4`, `gemini-robotics-er-2-streaming-preview`). Probing `gemini-4-live`, `gemini-4-hydrogen-live`, `gemini-4-flash-live`, `gemini-4-native-audio`, and `gemini-4-hydrogen` via WebSocket returned **`0/3` audio** on both routes (`1008` not found on AI Studio and Vertex `global`, and `1007` not supported in the live API for `gemini-4-hydrogen` on Vertex). Live voice remains on `gemini-3.8-live`.

---

## 0. First Cloud Run Deployment — Verification (2026-11-28)

Measured directly against the first Cloud Run service (`https://fixsaathi-915991223959.us-east4.run.app`, Google Cloud Run `us-east4` + Cloud SQL `fixsaathi-db` using the Gemini 4 Sprints credits, revision `fixsaathi-00007-m5b`, commit `54e5adb`) across **3 consecutive unmocked runs** of `backend/scripts/smoke_live.py`:

| Capability | Endpoint | Model That Actually Answered | Measured Result (3/3 Runs) |
|---|---|---|---|
| Streamed chat (English, Devanagari Hindi, Hinglish) | `POST /api/v1/sessions/{id}/messages/stream` | `gemini-3.5-flash-lite` | **3/3 PASSED** (4 SSE deltas English locked 391–492 chars; 6–7 deltas unlocked 757–892 chars; `devanagari=True` 368–552 chars; Hinglish 737–952 chars) |
| Nameplate & error display Vision | `POST /api/v1/sessions/{id}/read-nameplate` | `gemini-3.5-flash-lite` | **3/3 PASSED** (`brand=LG`, `model=LS-Q18YNZA`, `error_code=CH38`, `hits=5`) |
| Structured diagnosis + Red-Team Challenger | `POST /api/v1/sessions/{id}/diagnose` | `gemini-3.5-flash-lite` | **3/3 PASSED** (diagnosis `2,022 / 2,122 / 2,560 ms`, 3 faults; Challenger `ok/True`, `594 / 616 / 636 ms`) |
| Customer Safety Receipt + QR | `POST /api/v1/sessions/{id}/receipt` + `GET /api/v1/receipts/{token}/qr` | deterministic (no AI) | **3/3 PASSED** (`token_len=32`, `pub=200`, `qr=200`) |
| Spoken replies (TTS) | `GET /api/v1/sessions/{id}/messages/{msg_id}/speech` | `gemini-3.8-flash-tts` | **3/3 PASSED** (HTTP 200, `audio/wav`, `1,984,392 / 2,042,472 / 2,170,632 bytes`) |
| Real-time voice & video (WebSocket) | `WS /api/v1/live/{id}` | `gemini-3.8-live` | **3/3 PASSED** (`session_ready`, received live `transcription` / `audio_chunk`) |
| Knowledge embeddings | `/health` `models_available` | `gemini-embedding-2` | Configured (`VECTOR_SEARCH_MODE=auto`) and listed as available on Cloud Run `/health` |

## 0b. Render Deployment — Verification (2026-11-28)

Measured directly against the Render deployment (`https://fixsaathi-vu9s.onrender.com`, Render Docker, Singapore, PostgreSQL `fixsaathi-db`) via `backend/scripts/smoke_live.py` (3 consecutive runs earlier on 2026-11-28 + 1 verification run on commit `54e5adb`):

| Capability | Endpoint | Model That Actually Answered | Measured Result |
|---|---|---|---|
| Streamed chat (English, Devanagari Hindi, Hinglish) | `POST /api/v1/sessions/{id}/messages/stream` | `gemini-3.5-flash-lite` | **4/4 PASSED** (`54e5adb`: 4 SSE deltas locked 460 chars; 5 deltas unlocked 654 chars; `devanagari=True` 377 chars; Hinglish 680 chars) |
| Nameplate & error display Vision | `POST /api/v1/sessions/{id}/read-nameplate` | `gemini-3.5-flash-lite` | **4/4 PASSED** (`brand=LG`, `model=LS-Q18YNZA`, `error_code=CH38`, `hits=5`) |
| Structured diagnosis + Red-Team Challenger | `POST /api/v1/sessions/{id}/diagnose` | `gemini-3.5-flash-lite` | **4/4 PASSED** (`54e5adb`: diagnosis `3,001 ms`, 3 faults; Challenger `ok/True`, `962 ms`) |
| Spoken replies (TTS) | `GET /api/v1/sessions/{id}/messages/{msg_id}/speech` | `gemini-3.8-flash-tts` | **3/3 PASSED** in initial Render runs (HTTP 200, `audio/wav`, 1.84 / 3.41 / 4.30 MB); `[SKIP] HTTP 503` on `54e5adb` when Render Free Tier TTS quota was exhausted |
| Real-time voice & video (WebSocket) | `WS /api/v1/live/{id}` | `gemini-3.8-live` | **4/4 PASSED** (`session_ready`, `transcription`, `audio_chunk`) |
| Knowledge embeddings | `/health` `models_available` | `gemini-embedding-2` | Configured (`VECTOR_SEARCH_MODE=auto`) and listed as available on Render `/health` |

---

## Historical Sprint Probes — Cloud Run (2026-11-27)

All numbers below were measured on **2026-11-27** on the Google Cloud Run service (`https://fixsaathi-915991223959.us-east4.run.app`, project `geminisprints26blr-3820`, region `us-east4`). No mocks or estimated figures.

## 1. Direct Model Probes (3 runs each)

Each model was called 3 consecutive times with a minimal prompt (`max_output_tokens=16`, `thinking_level=low` on `v1`; `v1beta` for `gemini-decision-1`):

| Model | API Version | Run 1 | Run 2 | Run 3 | Result / Error |
|---|---|---|---|---|---|
| `gemini-3.5-flash-lite` | `v1` | `OK` (738 ms) | `OK` (780 ms) | `OK` (505 ms) | **3/3 OK** — reliable primary for chat, vision, diagnosis fallback |
| `gemini-4-hydrogen` | `v1` | `Timeout` (>15,002 ms) | `503 UNAVAILABLE` (1,251 ms) | `Timeout` (>15,002 ms) | **0/3 under 8 s** — `503 UNAVAILABLE` ("currently experiencing high demand") and >15 s timeouts. Routing left unchanged (configured first for diagnosis with automatic fallback to `gemini-3.5-flash-lite`, which answers in ~1–2 s). |
| `gemini-4-neon` | `v1` | `429 RESOURCE_EXHAUSTED` (268 ms) | `429 RESOURCE_EXHAUSTED` (123 ms) | `429 RESOURCE_EXHAUSTED` (115 ms) | **0/3** — quota exhausted on this API key. Skipped for 5 minutes in memory after any 429 so it does not delay replies or overwrite real error messages. **Not claimed as active.** |
| `gemini-4-carbon` | `v1` | `429 RESOURCE_EXHAUSTED` (197 ms) | `429 RESOURCE_EXHAUSTED` (185 ms) | `429 RESOURCE_EXHAUSTED` (94 ms) | **0/3** — quota exhausted on this API key. **Not configured and not claimed.** |
| `gemini-decision-1` | `v1beta` | `404 NOT_FOUND` (164 ms) | `404 NOT_FOUND` (111 ms) | `404 NOT_FOUND` (96 ms) | **0/3** — `models/gemini-decision-1 is not found for API version v1beta, or is not supported for generateContent` (REST check also `404` in 133 ms). Optional decision gate skipped. |

## 2. Live Cloud Run End-to-End Verification

Measured against `https://fixsaathi-915991223959.us-east4.run.app`:

| Capability | Endpoint | Model That Actually Answered | Measured Result |
|---|---|---|---|
| Streamed chat (English, Devanagari Hindi, Hinglish) | `POST /api/v1/sessions/{id}/messages/stream` | `gemini-3.5-flash-lite` | Verified in 3/3 consecutive `smoke_live.py` runs (4–6 SSE deltas, safety lock enforced server-side) |
| Nameplate & error display Vision | `POST /api/v1/sessions/{id}/read-nameplate` | `gemini-3.5-flash-lite` (fallback when `gemini-4-hydrogen` unavailable) | Extracted `LG LS-Q18YNZA` + `CH38`, matched 5 KB records |
| Structured diagnosis | `POST /api/v1/sessions/{id}/diagnose` | `gemini-3.5-flash-lite` (fallback from `gemini-4-hydrogen`) | HTTP 201 in 1,745 ms (`latency_ms=1172`) |
| Real-time voice & video (WebSocket) | `WS /api/v1/live/{id}` | `gemini-3.8-live` | Connected (`session_ready`), returned assistant `transcription` and `audio_chunk` (`audio/pcm;rate=24000`) in 3,814 ms |
| Text-to-Speech | `GET /api/v1/sessions/{id}/messages/{msg_id}/speech` | `gemini-3.8-flash-tts` | HTTP 200, `audio/wav`, 1,433,352 bytes in 9,737 ms (prebuilt `Charon` voice) |
| Knowledge embeddings | `POST /api/v1/sessions/...` (hybrid retrieval) | `gemini-embedding-2` | Configured (`VECTOR_SEARCH_MODE=auto`); falls back seamlessly to PostgreSQL full-text search if unindexed |

## 3. Routing & Fallback Policy

- **Fast chat (`op='chat'`):** `gemini-3.5-flash-lite` first (8 s timeout, 1 jittered retry on 503/timeout for the first two models), falling back to `gemini-4-hydrogen`.
- **Diagnosis & Vision (`op='diagnosis'`, `op='nameplate'`):** `gemini-4-hydrogen` is configured first (`GEMINI_AGENT_MODEL`) with automatic failover to `gemini-3.5-flash-lite` when hydrogen is overloaded or times out. Because `gemini-4-hydrogen` answered 0/3 probes under 8 s during testing, we did **not** tighten its timeout or claim it as primary-verified; the UI provenance panel ("How this answer was made") and `smoke_live.py` both display the exact `model_identifier` that answered each call.
- **No-quota protection:** `gemini-4-neon` is skipped for 5 minutes after a 429 so its error never masks a 503 from working models.
- **Not claimed:** `gemini-4-neon`, `gemini-4-carbon`, `gemini-decision-1`, and `gemini-3.1-flash-image` (configured for on-demand step illustrations, not probed in this run).
