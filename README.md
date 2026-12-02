# THUNA AI (തുണ) — Judges-Ready Hackathon MVP

**Prevent. Protect. Respond. Reassure.**

THUNA AI protects elderly citizens living alone in Kerala through three connected experiences:
1. **Senior Citizen App** (`lakshmi.amma@thuna.demo`) — Malayalam-first home, SOS, Financial Shield, Malayalam/English/Manglish AI Companion, Fall Prevention + Demo Fall Sensor, Medication Reminders, and Trusted Contacts.
2. **Family Dashboard** (`rahul.nair@thuna.demo`) — Live parent safety status, emergency timelines, fraud reports, medication logs, fall-risk & home safety assessments, and in-app notifications.
3. **Community Responder Dashboard** (`bindu.responder@thuna.demo`) — Availability toggle, incoming SOS/fall requests, status progression (`Accepted` → `Responding` → `Arrived` → `Resolved`), and full incident timelines.

## Persistence & AI Modes
- **Default Out-of-the-Box Mode**: Uses the Node.js SQLite + SSE Realtime backend (`server/index.mjs` -> `server/thuna.db`) with all 12 tables and clearly labelled rule-based AI fallbacks when `GEMINI_API_KEY` or Supabase credentials are not supplied.
- **Supabase Mode**: Run `supabase/schema.sql` in your Supabase project, deploy `supabase/functions/thuna-ai/index.ts`, and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`.
- **Secure LLM Mode**: Set `GEMINI_API_KEY` in your server environment before running `npm run server`. Keys are never exposed in frontend code.

## Running Locally
```powershell
npm run server   # Starts SQLite + SSE Realtime API on http://127.0.0.1:8787
npm run dev      # Starts Vite frontend on http://127.0.0.1:5173
```

**Admin Demo Reset PIN**: `THUNA-ADMIN-2026`
