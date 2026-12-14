# SKILLSWAP: THE LEARNING ARENA

> **TEACH. LEARN. LEVEL UP.**

A peer-to-peer skill-exchange marketplace with a futuristic sci-fi gaming aesthetic where teaching earns credits and learning spends credits.

## Monorepo Structure

- `frontend/` — React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Zustand, Lucide React, Framer Motion, Procedural Web Audio Engine
- `backend/` — Node.js, Express, TypeScript, Supabase (`@supabase/supabase-js`), Zod, Multi-Provider AI Gateway, Node native test runner (`node --test`)
- `docs/` — Architecture & design documentation

## Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure:

- **Server**: `NODE_ENV`, `PORT`, `CORS_ORIGIN`
- **Supabase Admin**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- **AI Gateway Providers**:
  - `GEMINI_API_KEYS`, `GEMINI_MODEL`
  - `OPENROUTER_API_KEYS`, `OPENROUTER_MODEL`
  - `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_KEYS`, `CLOUDFLARE_MODEL`
  - `NVIDIA_NIM_API_KEYS`, `NVIDIA_NIM_MODEL`
  - `GPT_OSS_API_KEYS`, `GPT_OSS_BASE_URL`, `GPT_OSS_MODEL`
- **AI Routing & Limits**: `AI_PROVIDER_ORDER` (`gemini,openrouter,cloudflare,nvidia_nim,gpt_oss`), `AI_MAX_REQUESTS_PER_HOUR`

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env` and configure:

- `VITE_API_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

## Verification Commands

```bash
# Backend typecheck, build, and unit tests
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix backend test

# Frontend typecheck and production build
npm --prefix frontend run typecheck
npm --prefix frontend run build
```
