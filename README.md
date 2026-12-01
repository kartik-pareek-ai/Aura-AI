# Aura AI

**AI-powered career mentorship platform for students — one session, eight tools, zero login.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Video Demo:** https://youtu.be/aQhjyn44JDw

**Built by:** Kartik Pareek (team lead), Vijay Dhakad, and Anubhav Joshi · Jaipur, India · CS50x 2026

---

## What it is

Aura AI unifies the fragmented world of career preparation into a single web app. A student opens the app, chats with an AI mentor in English, Hindi, or Hinglish, completes a short guided profiling flow, and the resulting profile powers every other tool — resume analysis, resume generation, document correction, mock interviews, and semester-wise career roadmaps.

No accounts. No sign-up. Conversations live in the browser's `localStorage` and persist across reloads for up to 7 days.

## The eight tools

| # | Tool | What it does |
|---|------|--------------|
| 1 | **Career Mentor** | Conversational mentor with multi-thread history, profiling flow, and profile-aware answers across tech, healthcare, law, civil services, business, and design. |
| 2 | **Guided Profiling** | Five-step onboarding collects name, semester, skills, career goal, and weekly study hours, then returns an AI evaluation with 30-day actions and a job-readiness timeline. |
| 3 | **ATS Resume Analyzer + JD Fit** | Upload PDF/DOCX/TXT or paste text — files are text-extracted server-side for review/editing before scoring → structured 100-point score with category breakdowns (skills match, project impact, clarity), skill-gap badges, missing ATS keywords, and before/after bullet rewrites. Paste a target job description for matched/missing requirements, a role-fit summary, and interview focus topics. Every result exports as Markdown or print-ready PDF, and attempts are tracked in History. |
| 4 | **AI Resume Builder** | Multi-section form generates an ATS-optimized summary, quantified bullets, categorized skills, and keywords as styled HTML + plain text. |
| 5 | **Document Corrector** | Grammar / professional / rewrite / academic modes for emails, reports, letters; returns corrected text, categorized changes, and an improvement score. |
| 6 | **Mock Interview Engine** | Adaptive role-, level-, and focus-area-matched questions that probe weak spots across turns; structured per-answer feedback (strengths, gaps, ideal outline) and a grade card with per-question breakdown — exportable as Markdown or PDF. JD gap analysis can seed a focused interview session directly. |
| 7 | **Roadmaps & Recommendations** | Semester roadmaps plus AI-generated milestone plans — phases of weeks with topics, build tasks, and checkpoints — plus skill-gap analysis, salary ranges, projects, certifications, and prioritized free/paid resources. Plans export as Markdown or PDF. |
| 8 | **History & Progress** | `/history` view tracking resume score progression (with deltas vs. previous attempts), JD alignment reports, mock-interview grades and recurring weakness tags, and roadmap plans — all exportable, clearable, and scoped to the anonymous browser workspace. |

## Architecture

```
React SPA (Vite + Tailwind)  ──REST/JSON──▶  Flask API (stateless)  ──▶  Groq LLM
        │                                          │
        └── localStorage (profiles, chats)         └── career_data.json (knowledge base)
```

- **Stateless-by-default backend, stateful-feeling frontend.** Chat flows stay stateless — history and session data are sent as bounded snapshots and the SPA owns conversation persistence via `localStorage` (up to 10 conversations, 7-day retention). The single exception is opt-in progress history: result summaries (scores, gaps, grades — never raw resume/JD text) are stored server-side in a small SQLite file (`backend/database/history.db`, stdlib `sqlite3`) keyed by an anonymous per-browser workspace id sent as `X-Workspace-Id` — no accounts, capped at 50 events per workspace, 16 KB payloads. On multi-instance deployments this file must live on shared/persistent storage for history to be consistent.
- **Single AI gateway.** Every feature funnels through `groq_client.py → ask_groq()`, which centralizes system prompts, input bounding, history trimming, and retry on transient 429/503s — one file to swap providers. Requests are routed by task complexity: reasoning-heavy work (resume/JD analysis, roadmaps, interview evaluation) uses `GROQ_MODEL_DEEP` (default `openai/gpt-oss-120b`), while low-latency work (chat, document correction, question generation) uses `GROQ_MODEL_FAST` (default `openai/gpt-oss-20b`). Each task automatically falls back to the other tier's model on rate limits, timeouts, or 5xx errors; setting `GROQ_MODELS` restores a single legacy fallback chain for all tasks.
- **Request telemetry.** Every request gets an `X-Request-ID` (echoed in the response and structured logs), and `/api/metrics` reports uptime, request/error counts, error rate, model-fallback count, and latency — in-memory counters only, never request content.
- **Streaming chat.** `/api/chat/stream` emits newline-delimited JSON deltas so the mentor reply renders token-by-token; `<think>` reasoning blocks are filtered before anything reaches the client, and the same task-routed model fallback applies (a model is only swapped before its first token).
- **Version-controlled knowledge base.** `career_data.json` holds curated career roles, semester roadmaps, skills, salaries, and resources — data, not user data, so static JSON beats a database here.
- **Security by default.** Secrets in `.env` (git-ignored), per-IP rate limiting on expensive endpoints (client IP derived from `request.remote_addr`; `X-Forwarded-For` is honored only when `TRUST_PROXY=true` enables ProxyFix for a known proxy hop), 3 MB per-file cap (4 MB request ceiling covering multipart overhead) with extension + content validation, DOCX decompression-size guard, strict file-type validation, production CORS allowlist, structured logging without sensitive data.
- **Structured LLM contracts.** Resume scoring, interview Q&A, JD alignment, and milestone plans all request strict JSON schemas from Groq, parsed via shared safe-extraction helpers with per-field sanitization — and each feature keeps a legacy/free-text or knowledge-base fallback so the app degrades gracefully instead of failing.

## Tech stack

| Layer | Tech |
|-------|------|
| Frontend | React 18, Vite, Tailwind CSS, React Router, react-markdown, lucide-react, react-hot-toast |
| Backend | Python, Flask, Flask-CORS, Groq SDK, Gunicorn |
| AI | Groq — task-routed `GROQ_MODEL_DEEP`/`GROQ_MODEL_FAST` with automatic cross-tier fallback |
| Data | `career_data.json` knowledge base · browser `localStorage` |
| Deploy | Dockerfile · Procfile · render.yaml (Render) |

## API surface

All endpoints live under `/api` on the Flask backend. Expensive routes are per-IP rate-limited.

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/session/new` | POST | Create a stateless chat session + welcome message |
| `/chat` | POST | Mentor reply with bounded history + session snapshot |
| `/chat/stream` | POST | Same contract as `/chat`, streamed as NDJSON (`delta` events + final `done`); the UI falls back to `/chat` automatically |
| `/auth/me`, `/auth/logout` | GET/POST | Legacy auth stubs — always report guest/unauthenticated (no accounts by design) |
| `/resume/analyze` | POST | Structured resume scoring (file upload or `text`) |
| `/resume/extract` | POST | Extract editable text from a PDF/DOCX/TXT resume (≤3 MB) before analysis |
| `/history` | GET/POST/DELETE | Anonymous-workspace history: save/list/clear resume, JD, interview, and roadmap results (requires `X-Workspace-Id`) |
| `/resume/build` | POST | Generate an ATS-optimized resume JSON |
| `/jd/analyze` | POST | JD↔resume alignment: matched/missing skills, fit summary, interview focus topics |
| `/document/correct` | POST | Grammar/professional/academic document correction |
| `/interview/start` | POST | Begin adaptive mock interview (`role`, `level`, `focus_area`) |
| `/interview/answer` | POST | Submit an answer → structured feedback + next question |
| `/careers` | GET | Summary of all curated career roles |
| `/roadmap` | POST | Semester-wise roadmap from the knowledge base |
| `/roadmap/plan` | POST | AI milestone plan: phases → weeks → build tasks + checkpoints (KB fallback) |
| `/recommendations` | POST | Prioritized learning resources |
| `/skill-gap` | POST | Skill gap vs. a target role |
| `/status`, `/health` | GET | Service status / health checks |
| `/metrics` | GET | Uptime, request/error counts, error rate, fallback count, avg latency, per-endpoint stats |

Interview sessions are ephemeral: held in memory only, expire after 30 minutes of inactivity (enforced when answers are submitted and when a new interview starts), and are deleted when the interview completes.

## Quick start

**Prerequisites:** Python 3.10+, Node.js 18+, a free [Groq API key](https://console.groq.com).

```bash
# 1. Backend
git clone https://github.com/kartik-pareek-ai/Aura-AI.git && cd Aura-AI/backend
cp .env.example .env        # then set GROQ_API_KEY and SECRET_KEY
pip install -r requirements.txt
python app.py               # → http://localhost:5000

# 2. Frontend (new terminal)
cd ../frontend
npm install
npm run dev                 # → http://localhost:5173 (proxies /api to :5000)
```

On Windows, `start.bat` runs both servers automatically.

### Configuration

All backend settings live in `backend/.env` (copy from `.env.example`). Notable optional variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `GROQ_API_KEY` | — | Required. Groq API key |
| `GROQ_MODEL_DEEP` | `openai/gpt-oss-120b` | Model for reasoning-heavy tasks (resume/JD analysis, roadmaps, interview evaluation) |
| `GROQ_MODEL_FAST` | `openai/gpt-oss-20b` | Model for low-latency tasks (chat, document correction, question generation) |
| `GROQ_MODELS` | unset | Legacy override: ordered fallback chain used for **all** tasks when set |
| `GROQ_TIMEOUT` | `25.0` | Groq request timeout (seconds) |
| `TRUST_PROXY` | `false` | Honor `X-Forwarded-For` via ProxyFix — only behind a proxy that overwrites the header |
| `ALLOWED_ORIGINS` | localhost dev origins | Production CORS allowlist |
| `AURA_DB_PATH` | `backend/database/history.db` | Custom path for the SQLite progress-history DB |

### Tests & CI

The backend ships a `pytest` suite (`backend/tests/`) covering schema sanitization, JD/resume validation guards, the adaptive interview flow, roadmap KB fallback, model-fallback behavior, streaming (`think`-tag filtering, NDJSON endpoint), and the metrics endpoint — all Groq calls are mocked, so tests run offline:

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest tests/ -v
```

`tests/test_eval_harness.py` is a golden-dataset evaluation harness: deterministic fake-model fixtures (strong vs. weak resume, JD, and interview answers) verify that structured outputs stay schema-valid, scores stay in bounds and improve monotonically with input quality, and every analyzer falls back cleanly when the model is unavailable or returns malformed JSON.

A GitHub Actions workflow (`.github/workflows/ci.yml`) runs `compileall` + `pytest` and `npm ci && npm run build` on every pull request and push to `main`.

**Production:** set `ALLOWED_ORIGINS` in `backend/.env` and `VITE_API_URL` in `frontend/.env` before `npm run build`. Set `TRUST_PROXY=true` only when the backend sits behind a reverse proxy that overwrites `X-Forwarded-For` with the connecting client address (e.g., nginx `proxy_set_header X-Forwarded-For $remote_addr;`) and clients can reach the backend only through it. Docker and Render blueprints are included.

## Project structure

```
├── backend/          Flask REST API — routes, Groq gateway, engines, knowledge base
│   ├── app.py            All /api endpoints, rate limiting, CORS, error handling
│   ├── groq_client.py    LLM gateway: prompts, task-based model routing, fallback, retry
│   ├── telemetry.py      Request tracing, structured request logs, /api/metrics counters
│   ├── history_store.py  SQLite history for anonymous workspaces (stdlib sqlite3)
│   ├── database/         Local SQLite DB (git-ignored)
│   ├── tests/            pytest suite (mocked Groq, offline-safe)
│   ├── chat_engine.py    Profiling state machine + mentor responses
│   ├── resume_analyzer.py / resume_builder.py / doc_corrector.py / interview_engine.py
│   ├── roadmap_engine/   Roadmap generator, recommendation engine, milestone planner
│   └── knowledge_base/   career_data.json — curated roles, roadmaps, resources
├── frontend/         React + Vite SPA
│   └── src/              Pages, components (incl. MilestonePlan), SessionContext
│                         (localStorage state), API client, utils/exportPlan.js
│                         (Markdown/PDF export builders)
├── Dockerfile · Procfile · render.yaml
└── PRODUCT.md        Product/design context
```

## Acknowledgements

Built with Flask, React, Vite, Tailwind CSS, and the Groq API. Aura AI was created as a team project for CS50x 2026: Kartik Pareek led the architecture and overall build, with contributions from Vijay Dhakad and Anubhav Joshi.

## Contributors

- Kartik Pareek — team lead · [kartik-pareek-ai](https://github.com/kartik-pareek-ai)
- Vijay Dhakad — contributor · [vijaydhakad9](https://github.com/vijaydhakad9)
- Anubhav Joshi — contributor · [AnavJoshi](https://github.com/AnavJoshi)
