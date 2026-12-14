# Pre-Submission Testing Checklist — SkillSwap: The Learning Arena

> **Live Application:** https://skill-swap-beta-jade.vercel.app  
> **Roll No:** `2601010051`  
> **Scope:** End-to-end manual QA guide for live deployment & local verification

---

## 1. Initial Load, No Login Gate & Header HUD

- [ ] **Direct Access (No Auth Wall)**: Open `https://skill-swap-beta-jade.vercel.app` in a fresh incognito/private browser window. Confirm the app loads directly into the **Learning Arena Marketplace** (`/`) with no login or sign-up gate.
- [ ] **Roll Number Visibility**: Verify the header displays `ROLL NO: 2601010051` clearly next to `SKILLSWAP`.
- [ ] **Clean Console & Favicon**: Open Browser DevTools → **Console** and **Network**. Confirm `/favicon.svg` loads (`200 OK`) and there is no `/favicon.ico` 404 or CORS error.
- [ ] **Demo Member Switcher & 10 CR Starting Balance**: Open the Demo Member Switcher dropdown in the top HUD and verify 5 fictional demo members (`Aria Vance`, `Kael Mercer`, `Lyra Chen`, `Orion Solis`, `Sera Kova`), each starting with **`10 CR`** available and **`0 CR`** in escrow.

---

## 2. Marketplace Offers, Search, Filtering & Sorting

- [ ] **12+ Valid Seeded Offers**: Confirm at least 12 active Skill Stations appear (14 seeded by default). Verify every card displays a valid credit cost (**`1–5 CR`**), duration (**`30 min`** or **`60 min`**), level (`Beginner`, `Intermediate`, or `Advanced`), mentor name, rating status, and open slot count.
- [ ] **Search by Title or Mentor**: Type a skill title (e.g., `React`) or mentor name (e.g., `Sera`) in the search input and verify the grid filters accurately.
- [ ] **Combined Category, Level & Sort**:
  - Select a Category (e.g., `Full-Stack`) and Level (e.g., `Beginner`) together; verify only matching offers appear.
  - Test sorting by **Credits: Low to High**, **Credits: High to Low**, and **Rating: Highest First**.
- [ ] **Create New Offer (`Mentor Desk`)**:
  - Navigate to **Mentor Desk** (`/mentor-desk`).
  - Verify credit cost is constrained to **`1–5 CR`** and duration to **`30`** or **`60` minutes**.
  - Deploy a new offer and verify it persists in the Marketplace across browser refresh.

---

## 3. Booking Validation Rules & Escrow Locking

Switch to **`Aria Vance`** (`10 CR`) via the Demo Member Switcher and test all 5 booking blocks:

- [ ] **Block 1 — Self-Booking Prevention**: Find an offer owned by `Aria Vance` (labeled `Your Station`) and confirm booking is disabled/blocked.
- [ ] **Block 2 — Insufficient Credits**: Book sessions until `Aria Vance` has fewer credits than an offer's cost (e.g., `< 5 CR`), attempt to book a `5 CR` offer, and verify the backend rejects it with an insufficient-credits error message and plays `bookingFailed`.
- [ ] **Block 3 — Double-Booking Same Offer**: Book one open slot on an offer, then attempt to book a second slot on that **same offer** as the same learner; confirm it is blocked (`active Booked session for this skill offer`).
- [ ] **Block 4 — Max 3 Active (`Booked`) Sessions**: With 3 active `Booked` sessions on a learner, attempt a 4th booking (even with enough credits) and confirm it is blocked (`maximum 3 active Booked sessions`).
- [ ] **Block 5 — Overlapping Time Window**: Attempt to book another offer whose slot overlaps an existing active `Booked` session's `[start_time, end_time]` window; confirm a time-conflict error is shown.
- [ ] **Fully Booked State**: Book all open slots on a single offer across different demo members and confirm the card displays **`Fully Booked`** with the action button disabled.
- [ ] **Escrow & Wallet Ledger Accuracy**: Navigate to **Credit Vault** (`/wallet`). Verify booking immediately deducted the credit cost from **Available Credits**, moved it to **Locked in Escrow**, and appended a `BOOKING_ESCROW` (`-X CR`) row with a unique Booking ID in the **Append-Only Credit Ledger**.

---

## 4. Cancellation Refund Policy (`> 2h` vs `<= 2h`)

- [ ] **Cancel `> 2 Hours` Before Start (`100%` Refund)**:
  - Navigate to **Sessions** (`/sessions`) → **Learning Pods (Learner)**.
  - Pick a `Booked` session starting more than 2 hours in the future (preview shows `Cancel (100% · X CR refund)`).
  - Click Cancel; confirm status becomes `Cancelled`, **100%** of credits return to Available Credits, a `REFUND` ledger entry is recorded, and the slot reopens in the Marketplace.
- [ ] **Cancel `<= 2 Hours` Before Start (`50%` Rounded Down)**:
  - Book a `3 CR` session starting within 2 hours (e.g., the `+0.02h` or `< 2h` slot on `React 19 Hooks & Concurrent Patterns`).
  - Confirm the button preview displays **`50% · 1 CR refund`** (`Math.floor(3 * 0.5) = 1`).
  - Cancel it; confirm `1 CR` returns to Available Credits, `REFUND (+1 CR)` and `PENALTY (-2 CR)` appear in the ledger, escrow drops by `3 CR`, and the slot reopens.

---

## 5. Time-Locked Completion & Single 1–5 Star Rating

- [ ] **End-Time Completion Lock**:
  - Switch to the **Mentor** of a `Booked` session on **Sessions** (`/sessions`) → **Teaching Queue (Mentor)**.
  - Click **Complete & Claim** while the session's `end_at` time is still in the future; confirm it is blocked (`Cannot complete session before its scheduled end time has passed`) and no credits transfer.
- [ ] **Completion & Credit Release (Once `now >= end_at`)**:
  - Once a session's scheduled end time has passed, click **Complete & Claim** as the mentor; confirm status becomes `Completed`, escrowed credits transfer to the mentor's **Available Credits**, a `SESSION_EARNED` ledger entry is added for the mentor, XP/levels update for both participants, and `sessionCompleted` + `creditEarned` + `levelUp` audio cues trigger.
- [ ] **Single `1–5` Star Rating**:
  - Switch back to the **Learner** of that `Completed` session.
  - Click **Rate Session (1–5★)**, submit a rating (e.g., `5★`), and verify:
    - The Marketplace card's `average_rating` updates dynamically.
    - The button changes to `★ Rating Submitted` (preventing duplicate ratings for the same booking).

---

## 6. AI Features, Procedural Audio, Persistence & Reset

- [ ] **AI Mentor Matchmaker**: Click **AI Mentor** in the HUD, enter a learning goal in English or বাংলা (e.g., *"আমি React hooks শিখতে চাই"*), and verify up to 3 relevant active offers appear with reasoning and one-click slot booking.
- [ ] **AI Smart Search**: On the Marketplace, toggle **AI Smart Search: ON**, query *"Weekend-এ কম Credit-এ Guitar শেখার Offer দেখাও"*, and verify extracted filter pills (`Category`, `Max Credits`, `Tag`, `Keyword`) update the offer grid.
- [ ] **AI Offer Writer**: On **Mentor Desk**, enter rough notes (e.g., *"teach python automation 30 mins beginner"*) and click **Generate with AI**; verify Title, Description, Category, Level, Credits (`1–5`), Duration (`30`/`60`), and Tags auto-populate with a cyan shimmer and `notification` chime.
- [ ] **Procedural Web Audio Engine**: Click **Enable Sound** in the top HUD, verify ambient drone + UI clicks (`buttonClick`) + navigation sweeps (`navWhoosh`), and test the **Mixer** sliders (`Master`, `Ambient`, `UI`, `Effects`) + Mute toggle. Refresh the page and verify audio settings persist in `localStorage`.
- [ ] **Browser Refresh Persistence**: After creating an offer or booking, refresh the browser (`Cmd+R` / `F5`) and verify all balances, bookings, ledger rows, and offers persist from the backend.
- [ ] **Reset Demo Data (End-to-End)**:
  - Click **Reset Demo Data** in the top HUD navbar.
  - Confirm **without refreshing the page** that:
    - All 5 demo members reset immediately to **`10 CR`** available and **`0 CR`** escrow.
    - Created bookings, custom offers, and reviews are cleared back to the initial seeded offers.
    - The Wallet ledger resets cleanly to the initial `SIGNUP_BONUS (+10 CR)` entry.
