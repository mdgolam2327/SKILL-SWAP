# SkillSwap: The Learning Arena — Architecture & System Guide

> **Tagline:** `TEACH. LEARN. LEVEL UP.`  
> **Roll No:** `2601010051`  
> **Live Frontend:** https://skill-swap-beta-jade.vercel.app

SkillSwap is a peer-to-peer skill-exchange marketplace with a dark industrial sci-fi learning arena aesthetic (`#07090E` obsidian base, `#0F1420` holographic panels, Neon Cyan `#00F0FF` for learning, Neon Orange `#FF5E00` for teaching). Members earn credits by mentoring others and spend credits to book live learning sessions—supported by an atomic escrow ledger, strict booking guardrails, a multi-provider AI Gateway, and a zero-MP3 procedural Web Audio Engine.

---

## 1. How SkillSwap Works (End-to-End User & System Workflow)

1. **Direct Login-Free Entry (`/`):**
   - Opening the site renders `CyberHudLayout` and `MarketplacePage` immediately with no login or sign-up wall.
   - `HudNavbar` displays the `ROLL NO: 2601010051` badge, live XP/Level bar, Available & Escrow credit balances, Notification bell, **Demo Member Switcher**, **Reset Demo Data** button, **AI Mentor** drawer toggle, and **Enable Sound** / Audio Mixer deck.
2. **Switching Demo Members (`10 CR` Initial Balance):**
   - The active demo member (`demo-aria` by default) is persisted in `localStorage` via `useAuthStore` (`skillswap-demo-member`).
   - Every outgoing API call from `frontend/src/lib/api.ts` attaches `X-Demo-User-Id: <activeMemberId>`.
   - Five fictional demo members (`Aria Vance`, `Kael Mercer`, `Lyra Chen`, `Orion Solis`, `Sera Kova`) start with `10 CR` available, `0 CR` in escrow, and an initial `SIGNUP_BONUS (+10 CR)` ledger entry.
3. **Browsing, Filtering & Sorting Skill Stations:**
   - `MarketplacePage` fetches `GET /api/offers`, returning 14 seeded offers across categories (`Full-Stack`, `AI & ML`, `System Design`, `UI/UX`, `DevOps`, `Audio & 3D`, `Music & Creative`).
   - Each offer has a strict credit cost (`1–5 CR`), duration (`30` or `60` minutes), level (`Beginner`, `Intermediate`, `Advanced`), and concrete `time_slots` over the next 7 days.
   - `SmartSearchBar` supports combined keyword search (by offer title or mentor name), category/level filters, sorting (`newest`, `credit_asc`, `credit_desc`, `rating_desc`), and an **AI Smart Search** mode (`POST /api/ai/natural-search`).
   - Offers with zero open future slots display a **Fully Booked** badge and disable booking.
4. **Booking a Session & Escrow Locking:**
   - Selecting an open time slot and clicking Book sends `POST /api/bookings` with `{ offerId, slotId }`.
   - `BookingService` runs all validation guardrails in `bookingRules.ts`, locks the selected slot (`is_booked = true`), generates a unique booking ID (`bk-...`), immediately deducts `credit_cost` from `available_credits` into `escrow_credits`, and inserts a `BOOKING_ESCROW` row into `credit_ledger`.
   - The frontend plays `bookingSuccess` + `creditDeducted` (or `bookingFailed` on rejection) and invalidates TanStack Query caches.
5. **Cancelling or Completing a Session (`SessionsPage`):**
   - **Cancellation (`PATCH /api/bookings/:id/cancel`):** Allowed while status is `Booked`. Cancelling `> 2 hours` before `scheduled_at` refunds `100%`; cancelling `<= 2 hours` before start refunds `50%` rounded down (`Math.floor(credit_cost * 0.5)`), logs `REFUND` (and `PENALTY` if applicable) in `credit_ledger`, reopens the freed slot, and plays `refund`.
   - **Completion (`PATCH /api/bookings/:id/complete`):** Only the offer's mentor can mark a `Booked` session `Completed`, and only once `now >= booking.end_at`. Completing moves `credits_locked` from the learner's `escrow_credits` to the mentor's `available_credits`, logs `SESSION_EARNED`, awards XP (`+30` learner / `+50` mentor) and recalculates levels (`floor(xp / 100) + 1`), and plays `sessionCompleted` + `creditEarned` + `levelUp`.
6. **Rating a Completed Session:**
   - Once a session is `Completed`, the learner can submit a single `1–5` star rating (`POST /api/reviews`), which dynamically recalculates the offer's `average_rating` and `rating_count`.
7. **Creating & AI-Drafting Offers (`MentorDeskPage`):**
   - Mentors can create (`POST /api/offers`) or edit/pause (`PATCH /api/offers/:id`) Skill Stations (enforcing `1–5 CR`, `30/60` min, `Beginner/Intermediate/Advanced`, auto-generating 3 upcoming slots over the next 7 days).
   - Clicking **Generate with AI** sends rough mentor notes to `POST /api/ai/generate-offer` and auto-fills Title, Description, Category, Level, Credit Cost, Duration, and Tags.
8. **Resetting Demo Data:**
   - Clicking **Reset Demo Data** calls `POST /api/demo/reset`, restoring all 5 demo members (`10 CR` each), clearing bookings/reviews/notifications, resetting the 14 seeded offers and slots, returning `{ ok: true, members }`, and immediately refetching all active TanStack Query caches without requiring a page reload.

---

## 2. System Architecture & Tech Stack

```mermaid
flowchart LR
  User["Browser (React 19 + Vite + Tailwind v4)"] -->|"REST JSON + X-Demo-User-Id"| API["Express 5 API (Node.js + TypeScript)"]
  User -->|"Web Audio API (AudioContext)"| Audio["Procedural Sound Engine (4 GainNode Buses)"]
  API -->|"Validation & Rules"| Rules["bookingRules.ts + xpRules.ts"]
  API -->|"State & Snapshot"| Store["DemoStore + .demo-state.json"]
  API -.->|"Production Schema / RPCs"| Supa["Supabase PostgreSQL + RLS"]
  API -->|"Round-Robin + Circuit Breaker"| AI["AI Gateway (Gemini, OpenRouter, Cloudflare, NVIDIA NIM, GPT-OSS)"]
```

### Tech Stack
- **Frontend (`frontend/`, hosted on Vercel):** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, TanStack Query v5, Zustand v5 (with `persist`), Framer Motion, Lucide React, native HTML5 `<canvas>`, and Web Audio API.
- **Backend (`backend/`, hosted on Render):** Node.js 24 (ESM), Express 5, TypeScript 5.8, Zod (`validateRequest`), Helmet, multi-origin CORS (`credentials: true`), windowed rate limiter (`rateLimiter.ts`), `@supabase/supabase-js`, and Node's native test runner (`node --test`).
- **AI Gateway (`backend/src/modules/ai/`):** Backend-only multi-key rotation and circuit-breaker layer routing structured JSON prompts across `gemini`, `openrouter`, `cloudflare`, `nvidia_nim`, and `gpt_oss`.

---

## 3. Project Folder & File Map

### `frontend/`

| Path | Responsibility |
| --- | --- |
| `frontend/index.html` | Loads Google Fonts (`Orbitron`, `Plus Jakarta Sans`, `JetBrains Mono`), links `/favicon.svg` and `/manifest.webmanifest` |
| `frontend/public/favicon.svg`, `images/icon.svg`, `manifest.webmanifest` | PWA manifest and Neon Cyan/Orange SVG icons |
| `frontend/src/styles/index.css` | Tailwind v4 `@theme` tokens (`#07090E`, `#0F1420`, `#00F0FF`, `#FF5E00`) and glow utilities |
| `frontend/src/app/main.tsx`, `App.tsx` | React root mount, TanStack `QueryClientProvider`, and login-free `BrowserRouter` routes (`/`, `/sessions`, `/wallet`, `/mentor-desk`, `/profile`) |
| `frontend/src/lib/api.ts`, `supabase.ts` | Typed `apiRequest` wrapper injecting `X-Demo-User-Id` (and optional Bearer token) toward `VITE_API_URL` |
| `frontend/src/stores/useAuthStore.ts` | Persists `activeMemberId` (`demo-aria` default) for Demo Member Switching |
| `frontend/src/stores/useAudioStore.ts`, `hooks/useSound.ts` | Persists audio mute/channel volumes in `localStorage` and exposes crash-safe `play(soundName)` |
| `frontend/src/audio/AudioEngine.ts`, `soundMap.ts` | Singleton `AudioContext`, 4 `GainNode` buses (`master`, `ambient`, `ui`, `effects`), and 12 procedural synthesizers |
| `frontend/src/components/effects/ArenaCanvas.tsx` | 60fps `requestAnimationFrame` perspective cyber-grid and floating Cyan/Orange particles |
| `frontend/src/components/effects/HolographicCard.tsx`, `AudioControlDeck.tsx` | Glassmorphic corner-bracket card container and top-bar **Enable Sound** + channel mixer widget |
| `frontend/src/components/layout/HudNavbar.tsx`, `CyberHudLayout.tsx` | Persistent HUD navbar (`ROLL NO: 2601010051`, Demo Switcher, **Reset Demo Data**, Level/XP/Credit telemetry, Notifications) and side navigation |
| `frontend/src/features/marketplace/MarketplacePage.tsx` | Skill Stations grid, `Fully Booked` badge logic, and concrete time-slot booking modal |
| `frontend/src/features/ai-assistant/SmartSearchBar.tsx`, `AiMentorAssistant.tsx` | Natural-language search toggle (`POST /api/ai/natural-search`) and holographic Mentor Matchmaker drawer (`POST /api/ai/mentor-match`) |
| `frontend/src/features/sessions/SessionsPage.tsx`, `bookings/BookingRefundButton.tsx` | Mentor Teaching Queue (`Complete & Claim` with `end_at` lock), Learner Pods (`Cancel` with `>2h 100%` / `<=2h 50%` preview), and `1–5★` rating modal |
| `frontend/src/features/wallet/WalletPage.tsx` | Available vs. Escrow credit cards and immutable `credit_ledger` history table |
| `frontend/src/features/mentor-desk/MentorDeskPage.tsx` | Create/Edit/Pause offers (`1–5 CR`, `30/60 min`, levels) + **Generate with AI** button |
| `frontend/src/features/profiles/ProfilePage.tsx` | Operator holographic badge, XP level bar, skill tags, and received session reviews |

### `backend/`

| Path | Responsibility |
| --- | --- |
| `backend/src/index.ts` | Express bootstrap, `helmet()`, dynamic Vercel/local CORS (`credentials: true`), `/api` rate limiter, route mounting, `errorHandler` |
| `backend/src/config/env.ts`, `aiConfig.ts` | Zod-validated server env and backend-only AI provider key pool config |
| `backend/src/middleware/authMiddleware.ts` | Resolves `req.user` from `X-Demo-User-Id` (demo mode) or Supabase JWT (`Authorization: Bearer`) |
| `backend/src/middleware/validate.ts`, `rateLimiter.ts`, `errorHandler.ts` | Express-5-safe Zod validation (`req.validatedQuery`), windowed rate limiter, and structured JSON error logger |
| `backend/src/rules/bookingRules.ts`, `xpRules.ts` | Pure business rules: 5 booking blocks + same-offer check, 2-hour rounded-down refund math, `end_at` completion lock, and XP/level formula |
| `backend/src/database/demoStore.ts`, `supabase.ts` | Seeded DemoStore (5 members, 14 offers, concrete slots) with `.demo-state.json` persistence + Supabase Service Role client |
| `backend/src/modules/demo/demo.routes.ts` | `GET /api/demo/members`, `POST /api/demo/reset`, `GET /api/demo/profile/:id`, `GET /api/demo/notifications` |
| `backend/src/modules/marketplace/` | `GET /api/offers` with combined title/mentor search, category/level filters, and sorting |
| `backend/src/modules/mentor/` | `GET /api/offers/mine`, `POST /api/offers`, `PATCH /api/offers/:id` |
| `backend/src/modules/booking/` | `GET /api/bookings/me`, `POST /api/bookings`, `PATCH /api/bookings/:id/complete`, `PATCH /api/bookings/:id/cancel` |
| `backend/src/modules/wallet/` | `GET /api/wallet/me` and atomic escrow lock, release, and refund operations (`DemoWalletRepository` & `SupabaseWalletRepository`) |
| `backend/src/modules/reviews/` | `POST /api/reviews` (single `1–5` rating after `Completed`, dynamically updating `average_rating`) |
| `backend/src/modules/ai/` | `KeyManager.ts` (round-robin + circuit breaker), `aiGateway.ts` (multi-provider HTTP client), `aiService.ts`, `aiRoutes.ts` |
| `backend/supabase/migrations/` & `seed.sql` | PostgreSQL schema (`001_initial_schema.sql`), atomic RPCs (`002_atomic_wallet_rpc.sql`), and demo constraint alignment (`003_demo_arena_alignment.sql`) |
| `backend/src/tests/` | Node native tests (`bookingRules.test.ts`, `walletEscrow.test.ts`, `keyManager.test.ts`, `smoke.test.ts`) |

---

## 4. Database Schema & Persistence

### Core Data Models

- **`profiles`:** `id`, `username`, `full_name`, `bio`, `xp_points` (default `0`), `level` (default `1`), `skills_teaching[]`, `skills_learning[]`, `created_at`.
- **`wallets`:** `user_id` (PK), `available_credits` (default `10`, `>= 0`), `escrow_credits` (default `0`, `>= 0`), `updated_at`.
- **`credit_ledger`:** Append-only immutable ledger (`id`, `user_id`, `amount`, `transaction_type` in `SIGNUP_BONUS | BOOKING_ESCROW | SESSION_EARNED | REFUND | PENALTY`, `reference_id`, `description`, `created_at`). Protected in PostgreSQL by an immutability trigger (`trg_credit_ledger_immutable`).
- **`skill_offers` & `skill_offer_slots`:** `id`, `mentor_id`, `title`, `description`, `category`, `level` (`Beginner | Intermediate | Advanced`), `credit_cost` (`1–5`), `duration_minutes` (`30 | 60`), `average_rating`, `rating_count`, `is_active`, plus child concrete `time_slots` (`start_time`, `end_time`, `is_booked`).
- **`bookings`:** `id`, `offer_id`, `slot_id`, `learner_id`, `mentor_id`, `scheduled_at`, `end_at`, `status` (`Booked | Completed | Cancelled`), `credits_locked`, `has_review`, `created_at`.
- **`reviews`, `notifications`, `audit_logs`:** Single rating per completed booking (`booking_id` unique), per-user notification feed, and non-secret backend audit log.

### Persistence Across Refreshes & Restarts
- In the running Express backend, `DemoStore` holds active state in memory and persists mutations (offers, bookings, cancellations, completions, ratings, wallet balances, ledger entries) to `.demo-state.json` (outside `NODE_ENV=test`), reloading it automatically on server startup so all actions survive both browser refreshes and backend restarts until **Reset Demo Data** is triggered.
- In `backend/supabase/migrations/`, RLS is enabled on all tables with `SELECT`-only client policies and `REVOKE INSERT, UPDATE, DELETE` from `anon`/`authenticated` on protected tables so mutations route exclusively through the backend.

---

## 5. Core Business Rules & Math Logic

### Credit & Escrow Flow

```mermaid
flowchart TD
  Start["Member starts with 10 CR (SIGNUP_BONUS +10)"] --> Book["Book Slot: available_credits -= cost, escrow_credits += cost (BOOKING_ESCROW -cost)"]
  Book --> Decision{"Cancel or Complete?"}
  Decision -->|"Cancel > 2h before start"| Full["100% Refund: escrow -= cost, available += cost (REFUND +cost)"]
  Decision -->|"Cancel <= 2h before start"| Half["50% Rounded Down: refund = floor(cost * 0.5), penalty = cost - refund"]
  Decision -->|"Mentor Completes (now >= end_at)"| Release["escrow -= cost, mentor.available += cost (SESSION_EARNED +cost), +30/+50 XP"]
```

- **Rounding Example:** Cancelling a `3 CR` booking `<= 2 hours` before start computes `Math.floor(3 * 0.5) = 1 CR` refunded (`REFUND +1`) and `2 CR` forfeited (`PENALTY -2`), clearing all `3 CR` from `escrow_credits`.
- **XP & Level Formula:** `calculateLevelFromXp(xp) = Math.floor(xp / 100) + 1`. Session completion awards `+30 XP` to the learner and `+50 XP` to the mentor.

### Validation Guardrails (`backend/src/rules/bookingRules.ts`)
1. **Self-Booking Block:** `learnerId === offer.mentor_id` → `400 SELF_BOOKING_NOT_ALLOWED`.
2. **Slot Availability & Past Block:** `slot.is_booked` → `400 SLOT_ALREADY_BOOKED`; `slot.start_time <= now` → `400 SLOT_IN_PAST`.
3. **Insufficient Credits Block:** `available_credits < offer.credit_cost` → `400 INSUFFICIENT_CREDITS`.
4. **Double-Booking Same Offer Block:** Active `Booked` session already exists for `offer.id` → `400 DOUBLE_BOOKING_SAME_OFFER`.
5. **Max Active Bookings Block:** Learner already has `3` active `Booked` sessions → `400 MAX_ACTIVE_BOOKINGS_REACHED`.
6. **Time-Window Overlap Block:** `existingStart < slotEnd && slotStart < existingEnd` on an active `Booked` session → `400 TIME_WINDOW_OVERLAP`.
7. **End-Time Completion Lock:** `now < booking.end_at` or `status !== 'Booked'` → `400 SESSION_NOT_ENDED_YET` / `INVALID_BOOKING_STATE`.
8. **Single Rating Guard:** Only the learner of a `Completed` booking can submit `1–5` once (`409 ConflictError` on duplicate).

### Reset Demo Data Pipeline
- `POST /api/demo/reset` invokes `demoStore.reset()`, clearing dependent records first (`auditLogs`, `notifications`, `reviews`, `bookings`, `ledger`, `slots`, `offers`, `wallets`, `profiles`), re-seeding the 5 demo members (`10 CR` each + `SIGNUP_BONUS` ledger entry) and 14 valid offers with future 7-day slots, persisting the clean snapshot, and returning `{ ok: true, message, members }`.
- In relational Supabase deployments, deletions follow strict foreign-key child-to-parent order (`reviews`/`notifications`/`audit_logs` → `bookings` → `credit_ledger` → `skill_offer_slots` → `skill_offers` → `wallets` → `profiles`).

---

## 6. API Endpoints Summary

| Method | Route | Auth / Header | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Backend liveness check (`{ status: 'ok' }`) |
| `GET` | `/api/demo/members` | Public | List all 5 demo members with current profiles and wallet balances |
| `POST` | `/api/demo/reset` | Public | Reset demo state to 10 CR/member & 14 initial offers; returns `{ ok: true, members }` |
| `GET` | `/api/demo/profile/:id` | Public | Fetch demo member profile and received reviews |
| `GET` | `/api/demo/notifications` | `authMiddleware` | Fetch active member's latest notifications |
| `GET` | `/api/offers` | Public | List active offers (`q`, `category`, `level`, `maxCredits`, `sort`) with open slots |
| `GET` | `/api/offers/mine` | `authMiddleware` | List offers owned by the active mentor |
| `POST` | `/api/offers` | `authMiddleware` | Create offer (`1–5 CR`, `30/60 min`, `Beginner/Intermediate/Advanced`, 3 default slots) |
| `PATCH` | `/api/offers/:id` | `authMiddleware` | Edit or pause/activate mentor's own offer |
| `GET` | `/api/wallet/me` | `authMiddleware` | Return active member's wallet (`available_credits`, `escrow_credits`) and `credit_ledger` |
| `GET` | `/api/bookings/me` | `authMiddleware` | List active member's bookings as learner and mentor |
| `POST` | `/api/bookings` | `authMiddleware` | Validate 5+ rules, deduct credits into escrow, lock slot, create `Booked` session |
| `PATCH` | `/api/bookings/:id/complete` | `authMiddleware` | Mentor completes session after `end_at`; transfers credits + awards XP |
| `PATCH` | `/api/bookings/:id/cancel` | `authMiddleware` | Cancels `Booked` session, applies `>2h 100%` or `<=2h 50%` refund, reopens slot |
| `POST` | `/api/reviews` | `authMiddleware` | Submit single `1–5` rating for a `Completed` session; updates offer `average_rating` |
| `POST` | `/api/ai/mentor-match` | `authMiddleware` + 20/hr | Recommend up to 3 active offers for a learner's EN/বাংলা goal |
| `POST` | `/api/ai/generate-offer` | `authMiddleware` + 20/hr | Convert rough mentor notes into structured offer draft JSON |
| `POST` | `/api/ai/natural-search` | `authMiddleware` + 20/hr | Translate natural-language query into structured filters + matching offers |

---

## 7. AI Features & Sound Engine

### Multi-Provider AI Gateway (`KeyManager.ts` + `aiGateway.ts`)
- Loads comma-separated key pools strictly from backend env (`GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `CLOUDFLARE_API_KEYS`, `NVIDIA_NIM_API_KEYS`, `GPT_OSS_API_KEYS`).
- Selects keys round-robin per provider, tracks health (`HEALTHY`, `RATE_LIMITED`, `EXHAUSTED`, `CIRCUIT_OPEN` after 3 consecutive failures), applies exponential backoff recovery, and fails over automatically across keys and providers on `429` or `5xx` errors.
- Enforces `20` AI requests/hour per user (`aiRoutes.ts`) and logs non-secret token/latency telemetry to `auditLogs`.

### Procedural Web Audio Engine (`AudioEngine.ts` + `soundMap.ts`)
- Zero external MP3s: synthesizes all 12 events (`ambientStart`, `enableSound`, `buttonClick`, `navWhoosh`, `bookingSuccess`, `bookingFailed`, `creditEarned`, `creditDeducted`, `refund`, `sessionCompleted`, `notification`, `levelUp`) using native Web Audio `OscillatorNode`, `BiquadFilterNode`, `GainNode`, and cached pink noise buffers.
- Routes 3 channel buses (`ambient`, `ui`, `effects`) into a `master` `GainNode`, persists volume/mute preferences in `localStorage` (`skillswap-audio-settings`), and respects browser autoplay policy by keeping `AudioContext` suspended until the user clicks **Enable Sound** in `AudioControlDeck`.
