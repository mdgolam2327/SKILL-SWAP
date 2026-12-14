# AI Tools Usage — SkillSwap: The Learning Arena

> **Project:** SKILLSWAP: THE LEARNING ARENA (`TEACH. LEARN. LEVEL UP.`)  
> **Roll No:** `2601010051`  
> **Live Deployment:** https://skill-swap-beta-jade.vercel.app

This document details how AI tools were integrated across both the **engineering workflow** and the **in-app runtime architecture** of SkillSwap.

---

## 1. AI Tools Used in Development & Production

| Tool / Platform | Role in Project | Scope |
| --- | --- | --- |
| **Antigravity (AI-Assisted Coding IDE & Agent)** | Spec-driven architecture scaffolding, full-stack TypeScript code generation, test authoring, and root-cause debugging | Monorepo (`frontend/` & `backend/`), Supabase SQL migrations, Node.js test suite |
| **Google Gemini** | Architectural planning, prompt engineering for structured JSON extraction, and primary in-app LLM inference provider | AI Mentor Matchmaker, AI Smart Search, AI Offer Writer |
| **Multi-Provider Failover Pool (`OpenRouter`, `Cloudflare Workers AI`, `NVIDIA NIM`, `GPT-OSS`)** | High-availability runtime fallback managed by `KeyManager` behind the backend AI Gateway | `backend/src/modules/ai/` |

---

## 2. How Each Tool Was Incorporated Across the Stack

### A. Antigravity AI-Assisted IDE & Agent

Antigravity was used as a structured full-stack engineering partner across six incremental phases:

1. **Monorepo & Frontend Architecture (`frontend/`)**:
   - Scaffolded the React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Zustand architecture.
   - Designed the Futuristic Digital Learning Arena aesthetic (`#07090E` obsidian base, `#0F1420` holographic panels, Neon Cyan `#00F0FF`, Neon Orange `#FF5E00`) with an HTML5 `<canvas>` backdrop (`ArenaCanvas.tsx`) and a zero-MP3 procedural Web Audio Engine (`AudioEngine.ts` + `soundMap.ts`).
2. **Backend API & Business Rules (`backend/`)**:
   - Implemented Express + TypeScript modules (`marketplace`, `mentor`, `booking`, `wallet`, `reviews`, `demo`, `ai`) with Zod request validation and centralized error handling.
   - Encoded deterministic rules in `backend/src/rules/bookingRules.ts` and `backend/src/rules/xpRules.ts`, verified by 23 automated unit tests under Node's native `node --test` runner.
3. **Database Schema & RLS Design (`backend/supabase/migrations/`)**:
   - Authored PostgreSQL schema migrations (`001_initial_schema.sql`, `002_atomic_wallet_rpc.sql`, `003_demo_arena_alignment.sql`) enforcing Row-Level Security (RLS), append-only `credit_ledger` immutability triggers, and `service_role`-only RPCs.
4. **Deployment & Pre-Submission Auditing**:
   - Diagnosed Express 5 read-only `req.query` behavior, configured multi-origin CORS for Vercel preview/production domains (`backend/src/index.ts`), added SVG favicon support (`frontend/public/favicon.svg`), and verified end-to-end demo reset flows.

### B. Google Gemini & Multi-Provider AI Gateway (`backend/src/modules/ai/`)

Google Gemini (supported by a provider-agnostic multi-key rotation and circuit-breaker layer in `KeyManager.ts` and `aiGateway.ts`) powers three in-app AI capabilities—all strictly gated behind backend environment variables so zero API keys ever reach the browser:

1. **AI Mentor Matchmaker (`POST /api/ai/mentor-match` → `AiMentorAssistant.tsx`)**:
   - Accepts a learner's plain-language goal (supporting both **English** and **বাংলা**), supplies compact active offer metadata from the backend store, and instructs the model to return strict JSON (`{ matches: [{ offerId, reasoning }] }`).
   - Every returned `offerId` is validated against active backend offers to prevent hallucinated IDs before rendering one-click slot booking cards.
2. **Natural Language Smart Search (`POST /api/ai/natural-search` → `SmartSearchBar.tsx`)**:
   - Translates multilingual search queries (e.g., *"Weekend-এ কম Credit-এ Guitar শেখার Offer দেখাও"* or *"Beginner React under 3 credits"*) into structured filter JSON (`category`, `level`, `maxCredits`, `availabilityTags`, `keywords`), displays extracted filter pills in the UI, and filters active marketplace offers.
3. **AI Offer Description Writer (`POST /api/ai/generate-offer` → `MentorDeskPage.tsx`)**:
   - Expands rough mentor notes (e.g., *"teach react hooks 60 mins intermediate"*) into a structured station title, concise syllabus description, category, level (`Beginner` / `Intermediate` / `Advanced`), credit suggestion (`1–5 CR`), duration (`30` or `60` min), and availability tags.

---

## 3. Security & Cost Safeguards Around AI Usage

- **Backend-Only Key Isolation**: Provider key pools (`GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `CLOUDFLARE_API_KEYS`, `NVIDIA_NIM_API_KEYS`, `GPT_OSS_API_KEYS`) are loaded solely in `backend/src/config/aiConfig.ts`. `frontend/src/` references only public `VITE_*` variables.
- **Per-User Rate Limiting & Audit Logging**: `/api/ai/*` routes enforce a per-user hourly limit (`AI_MAX_REQUESTS_PER_HOUR`, default `20`) and log non-secret telemetry (`provider`, `key_id`, `total_tokens`, `latency_ms`) to `audit_logs`.
- **Circuit Breaker & Failover**: `KeyManager.ts` tracks `HEALTHY`, `RATE_LIMITED`, `EXHAUSTED`, and `CIRCUIT_OPEN` states per key, rotating round-robin and failing over seamlessly across providers on `429` or `5xx` responses.
