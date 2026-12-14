-- ============================================================================
-- SKILLSWAP: THE LEARNING ARENA
-- Migration: 003_demo_arena_alignment.sql
-- Description: Aligns credit defaults (10 CR), offer constraints (30/60m,
--              1-5 CR, level, average_rating), time_slots, and booking statuses
-- ============================================================================

-- 1. Align wallet starting credits default to 10
alter table public.wallets
  alter column available_credits set default 10;

-- 2. Align skill_offers with level, rating summary, and strict duration/credit bounds
alter table public.skill_offers
  add column if not exists level text not null default 'Beginner',
  add column if not exists average_rating numeric(3,2) not null default 0,
  add column if not exists rating_count integer not null default 0;

alter table public.skill_offers
  drop constraint if exists skill_offers_level_check,
  add constraint skill_offers_level_check
    check (level in ('Beginner', 'Intermediate', 'Advanced'));

alter table public.skill_offers
  drop constraint if exists skill_offers_duration_check,
  add constraint skill_offers_duration_check
    check (duration_minutes in (30, 60));

alter table public.skill_offers
  drop constraint if exists skill_offers_credit_range_check,
  add constraint skill_offers_credit_range_check
    check (credit_cost between 1 and 5);

-- 3. Concrete Time Slots per Skill Offer (1 learner per slot)
create table if not exists public.skill_offer_slots (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.skill_offers(id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz not null,
  is_booked boolean not null default false,
  created_at timestamptz not null default now(),
  constraint skill_offer_slots_valid_window check (end_time > start_time)
);

create index if not exists idx_skill_offer_slots_offer_start
  on public.skill_offer_slots (offer_id, start_time);

alter table public.skill_offer_slots enable row level security;
revoke insert, update, delete on public.skill_offer_slots from anon, authenticated;

create policy "Offer slots are publicly readable"
  on public.skill_offer_slots
  for select
  to anon, authenticated
  using (true);

-- 4. Align bookings with slot_id and Booked/Completed/Cancelled statuses
alter table public.bookings
  add column if not exists slot_id uuid references public.skill_offer_slots(id) on delete set null;

alter table public.bookings
  drop constraint if exists bookings_status_check,
  add constraint bookings_status_check
    check (
      status in (
        'Booked',
        'Completed',
        'Cancelled',
        'PENDING',
        'CONFIRMED',
        'COMPLETED',
        'CANCELLED',
        'REFUNDED'
      )
    );
