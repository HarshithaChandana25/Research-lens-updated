# ResearchLens — AI-Powered Research Paper Discovery, Analysis & Reproducibility Platform

ResearchLens is a full-stack academic intelligence platform built with **React + Vite** on the frontend, **FastAPI + Uvicorn + PyMuPDF** on the backend, **Supabase (PostgreSQL + Auth + RLS)** for persistent storage, **Google Gemini API (`google-genai`)** for structured analysis and synthesis, and **OpenAlex + Semantic Scholar** for live academic paper discovery and citation exploration.

---

## 1. Problem Statement & Objectives

Researchers, students, and engineers spend hours manually reading dense PDFs, tracking citations, comparing methodologies across papers, and checking whether experimental claims report enough detail to be reproduced. ResearchLens solves this by:

- Providing fast (<1s UI response) discovery, library management, collections, notes, and filtering.
- Extracting clean page-by-page text from academic PDFs via **PyMuPDF**.
- Running staged **Google Gemini** analysis with strict grounding, verbatim page-numbered evidence verification, and a 10-item **Reproducibility & Reporting Completeness Checklist**.
- Supporting multi-paper comparison, AI research gap synthesis, interactive knowledge graphs, live citation networks, chronological timelines, literature review drafting, and a grounded Q&A research assistant.

---

## 2. Architecture & Technology Stack

- **Frontend:** React 18, Vite 5 (code-split lazy routes), Recharts, Lucide React
- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic v2, NetworkX, PyMuPDF (`pymupdf`), HTTPX, `google-genai`, `supabase`
- **Database & Auth:** Supabase PostgreSQL with Row Level Security (`auth.uid()` isolation)

---

## 3. One-Time Setup (Windows PowerShell)

### Backend Setup

Open PowerShell in `backend`:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` locally (never commit `.env` or share keys):

- `GEMINI_API_KEY`: Your Google Gemini API key
- `GEMINI_MODEL`: e.g. `gemini-2.5-flash`
- `GEMINI_FALLBACK_MODELS`: e.g. `gemini-2.5-flash-lite,gemini-2.0-flash`
- `SUPABASE_URL`: Your Supabase project URL (`https://<project-ref>.supabase.co`)
- `SUPABASE_KEY`: Your Supabase anon/publishable key (never put service-role keys in frontend code)
- `CORS_ORIGINS`: Comma-separated allowed frontend origins (e.g. `http://localhost:5173,https://your-app.vercel.app`)
- Optional per-IP rate limits (`RATE_LIMIT_ANALYSIS_PER_MIN`, `RATE_LIMIT_INTELLIGENCE_PER_MIN`, `RATE_LIMIT_PDF_PER_MIN`, `RATE_LIMIT_DISCOVERY_PER_MIN`, `RATE_LIMIT_AUTH_PER_MIN`)

### Supabase Database Migrations

In your Supabase Dashboard → **SQL Editor**, review and execute the idempotent SQL migrations in exact order (`backend/migrations/README.md`):

1. `backend/migrations/001_align_analyses_schema.sql` — Safely creates `public.papers` and `public.analyses` if missing and adds all Gemini schema columns.
2. `backend/migrations/002_papers_insert_policies.sql` — Safely creates `public.papers` and `public.saved_papers` if missing, enables RLS, and adds library insert/select policies.
3. `backend/migrations/003_complete_schema_and_rls.sql` — Ensures all 9 tables (`profiles`, `papers`, `saved_papers`, `analyses`, `collections`, `collection_papers`, `notes`, `comparisons`, `paper_relationships`), performance indexes, `handle_new_user()` profile trigger, and complete per-user Row Level Security policies exist.
4. `backend/migrations/004_harden_rls_and_paper_deletion.sql` — Removes any legacy overly permissive (`true`/`anon`/`public`) policies on private tables, removes user-level `DELETE` policies on shared `public.papers` so shared catalogue rows are never deleted via user JWTs, and tightens `paper_relationships` ownership.

### Frontend Setup

Open PowerShell in `frontend`:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
```

Edit `frontend/.env.local` if your backend runs on a non-default URL:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

---

## 4. Running Locally (Windows PowerShell)

### Terminal 1 — FastAPI Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Health check: `http://127.0.0.1:8000/api/health`

### Terminal 2 — React + Vite Frontend

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 5. Testing & Production Build

### Backend Automated Tests (Mocked Supabase, Gemini & Academic APIs)

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v tests
```

### Frontend Production Build

```powershell
cd frontend
npm run build
```

---

## 6. Deployment Guide

1. **Database (Supabase):** Apply migrations in exact order **`001` → `002` → `003` → `004`** inside Supabase SQL Editor (`001_align_analyses_schema.sql`, `002_papers_insert_policies.sql`, `003_complete_schema_and_rls.sql`, `004_harden_rls_and_paper_deletion.sql`; see `backend/migrations/README.md`) and confirm Email/Password auth is enabled in Supabase Auth.
2. **Backend (Render / Railway / Fly.io / Docker):**
   - Root directory: `backend`
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - Environment variables: `SUPABASE_URL`, `SUPABASE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `CORS_ORIGINS` (set to your deployed frontend URL).
3. **Frontend (Vercel / Netlify / Cloudflare Pages):**
   - Root directory: `frontend`
   - Build command: `npm ci && npm run build`
   - Output directory: `dist`
   - Environment variable: `VITE_API_BASE_URL=https://your-backend-domain.com`

---

## 7. Known Limitations

- **Scanned image-only PDFs:** PyMuPDF extracts embedded digital text; scanned PDFs without an OCR text layer are rejected with HTTP 422 and a clear message.
- **External API Latency & Quotas:** OpenAlex, Semantic Scholar, Supabase, and Gemini requests depend on external network availability and configured API keys/quotas (local UI interactions, filtering, sorting, caching, and navigation remain under 1 second).
- **Live Verification Requirement:** Automated tests use mocked Supabase, Gemini, and HTTPX responses; configure `backend/.env` with real Supabase and Gemini credentials to verify live external persistence and AI generation end-to-end.
