# Key Learnings & Insights — SkillSwap: The Learning Arena

> **Project:** SKILLSWAP: THE LEARNING ARENA (`TEACH. LEARN. LEVEL UP.`)  
> **Roll No:** `2601010051`

Building SkillSwap from initial scaffolding through production deployment with AI-assisted engineering surfaced several practical insights across spec-driven development, root-cause debugging, and human verification of critical invariants.

---

## 1. Spec-Driven Development & Explicit Constraints

- **Anchor AI generation to concrete contracts first**: Defining the database schema (`001_initial_schema.sql`), domain types (`types.ts`), and Zod request schemas before generating UI components eliminated contract drift between `frontend/` and `backend/`.
- **Negative constraints matter as much as positive ones**: Explicitly documenting exclusions (no combat/weapon motifs, no `new Function` execution, no client-side secret keys, and strict `1–5` credit / `30` or `60` minute bounds) prevented generic boilerplate and kept the UI focused on futuristic skill stations and personal XP progression.
- **Keep business rules pure and unit-testable**: Isolating validation (`validateBookingCreation`, `calculateCancellationRefund`, `assertCompletionAllowed`) in pure TypeScript modules (`backend/src/rules/bookingRules.ts`) allowed fast verification with Node's native `node --test` runner without needing live database roundtrips for every edge case.

---

## 2. Root-Cause Debugging Lessons

Several real-world bugs highlighted why AI-assisted output still requires live verification and log inspection:

1. **Express 5 Read-Only `req.query`**:
   - *Symptom*: `GET /api/offers` failed with `500 Internal Server Error` (`TypeError: Cannot set property query of #<IncomingMessage> which has only a getter`).
   - *Insight*: Express 5 makes `req.query` a getter-only property, unlike Express 4. Mutating `req.query = parsed` in Zod middleware crashed every query-validated route. Storing parsed params on `req.validatedQuery` fixed the root cause cleanly.
2. **CORS Preflight & Preview Domain Patterns (`backend/src/index.ts`)**:
   - *Symptom*: Deployed Vercel previews and production origins needed credentialed cross-origin requests to the Express backend.
   - *Insight*: Configuring a single static `CORS_ORIGIN` string breaks on Vercel preview URLs. Implementing an explicit allowlist (`http://localhost:5173`, `https://skill-swap-beta-jade.vercel.app`, `FRONTEND_URL`, `CORS_ORIGIN`) plus an anchored `^https:\/\/([a-zA-Z0-9-]+\.)+vercel\.app$` regex with `credentials: true` handles both production and preview branches safely without opening a wildcard `*`.
3. **Database Reset & Foreign-Key Ordering**:
   - *Insight*: Resetting relational demo state safely requires clearing dependent entities before parent records (reviews/notifications/audit logs → bookings & ledger entries → slots/offers → wallets/profiles) and returning `{ ok: true }` so the frontend can immediately synchronize TanStack Query caches (`invalidateQueries()` + `refetchQueries()`) without requiring a manual browser refresh.
4. **GitHub Push Protection & `.env` Hygiene**:
   - *Insight*: Having real API keys in `.env` requires strict `.gitignore` rules (`.env`, `.env.*`, `!.env.example`, `*.key`, `.demo-state.json`) and periodic `grep` audits confirming zero backend or AI secrets leak into `frontend/src/`, `.env.example`, or documentation.
5. **Placeholder Validation Traps in `.env`**:
   - *Insight*: Leaving `<project-ref>` angle brackets in `SUPABASE_URL` caused Zod URL validation to crash even during unit tests that did not touch Supabase. Deferring strict URL checks to `getSupabaseAdmin()` keeps unit tests resilient while still catching misconfigured URLs at connection time.

---

## 3. Improving Application UX Without Compromising Business Integrity

- **Zero-Friction Evaluation vs. Real Invariants**: Removing the login gate and introducing a 5-member Demo Switcher (`10` starting credits each) plus one-click `Reset Demo Data` made evaluation effortless while preserving every real backend validation rule (5 booking blocks, escrow locking, 2-hour rounded-down refund math, end-time completion lock, and single rating).
- **Procedural Web Audio & Browser Autoplay Policy**: Generating all 12 sound cues procedurally with `AudioContext` and 4 `GainNode` buses eliminated external MP3 asset failures, while gating `AudioContext.resume()` behind an explicit **Enable Sound** button honored browser autoplay policies.

---

## 4. Maintaining Human Verification Over Critical Logic

AI dramatically accelerates scaffolding and refactoring, but human review and deterministic tests remain essential for financial/credit state machines:
- **Boundary Conditions**: Catching `> 2 hours` (`100%`) vs `<= 2 hours` (`50%` rounded down via `Math.floor(credit_cost * 0.5)`, e.g., `3 CR → 1 CR`), checking mentor completion against `end_at` rather than `start_time`, and blocking double-booking on the same `offer_id` all required careful human inspection of edge cases.
- **Verification Discipline**: Running `tsc --noEmit`, `vite build`, `node --test`, and live HTTP smoke checks after every change ensured reported passes reflected actual observed behavior.
