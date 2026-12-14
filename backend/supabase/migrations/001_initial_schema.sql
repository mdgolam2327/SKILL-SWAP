-- ============================================================================
-- SKILLSWAP: THE LEARNING ARENA
-- Migration: 001_initial_schema.sql
-- Description: Core schema, constraints, indexes, immutability guards, and RLS
-- ============================================================================

-- Enable pgcrypto if not already enabled (for gen_random_uuid)
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- Profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text,
  avatar_url text,
  bio text,
  xp_points integer not null default 0 check (xp_points >= 0),
  level integer not null default 1 check (level >= 1),
  skills_teaching text[] not null default '{}',
  skills_learning text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Wallets (1:1 with profiles, mutated exclusively by Node.js backend)
create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  available_credits integer not null default 100 check (available_credits >= 0),
  escrow_credits integer not null default 0 check (escrow_credits >= 0),
  updated_at timestamptz not null default now()
);

-- Credit Ledger (Append-only immutable ledger, mutated exclusively by backend)
create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  transaction_type text not null check (
    transaction_type in (
      'SIGNUP_BONUS',
      'BOOKING_ESCROW',
      'SESSION_EARNED',
      'REFUND',
      'PENALTY'
    )
  ),
  reference_id uuid,
  description text,
  created_at timestamptz not null default now()
);

-- Skill Offers
create table public.skill_offers (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  category text not null,
  credit_cost integer not null check (credit_cost > 0),
  duration_minutes integer not null check (duration_minutes > 0),
  availability_tags text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Bookings (Mutated exclusively by Node.js backend)
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.skill_offers(id) on delete restrict,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  scheduled_at timestamptz not null,
  status text not null default 'PENDING' check (
    status in (
      'PENDING',
      'CONFIRMED',
      'COMPLETED',
      'CANCELLED',
      'REFUNDED'
    )
  ),
  credits_locked integer not null check (credits_locked > 0),
  meeting_link text,
  created_at timestamptz not null default now(),
  constraint bookings_distinct_participants check (learner_id <> mentor_id)
);

-- Reviews (One review per booking)
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now(),
  constraint reviews_distinct_participants check (reviewer_id <> reviewee_id)
);

-- Notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Audit Logs (Mutated exclusively by Node.js backend)
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index idx_credit_ledger_user_created
  on public.credit_ledger (user_id, created_at desc);

create index idx_skill_offers_mentor_id
  on public.skill_offers (mentor_id);

create index idx_skill_offers_active_category
  on public.skill_offers (category, created_at desc)
  where is_active = true;

create index idx_bookings_learner_status
  on public.bookings (learner_id, status);

create index idx_bookings_mentor_status
  on public.bookings (mentor_id, status);

create index idx_bookings_offer_id
  on public.bookings (offer_id);

create index idx_reviews_reviewee_id
  on public.reviews (reviewee_id);

create index idx_reviews_reviewer_id
  on public.reviews (reviewer_id);

create index idx_notifications_user_unread
  on public.notifications (user_id, is_read, created_at desc);

create index idx_audit_logs_actor_created
  on public.audit_logs (actor_id, created_at desc);

create index idx_audit_logs_entity
  on public.audit_logs (entity_type, entity_id);

-- ============================================================================
-- 3. TRIGGERS (IMMUTABILITY & TIMESTAMPS)
-- ============================================================================

-- Prevent updates or deletes on the append-only credit_ledger
create or replace function public.prevent_credit_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'credit_ledger is append-only and cannot be modified or deleted';
end;
$$;

create trigger trg_credit_ledger_immutable
  before update or delete on public.credit_ledger
  for each row
  execute function public.prevent_credit_ledger_mutation();

-- Automatically keep wallets.updated_at current
create or replace function public.set_wallet_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_wallets_updated_at
  before update on public.wallets
  for each row
  execute function public.set_wallet_updated_at();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) & PRIVILEGE HARDENING
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.skill_offers enable row level security;
alter table public.bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Strictly block direct client-side INSERT/UPDATE/DELETE on protected tables
revoke insert, update, delete on public.wallets from anon, authenticated;
revoke insert, update, delete on public.credit_ledger from anon, authenticated;
revoke insert, update, delete on public.bookings from anon, authenticated;
revoke insert, update, delete on public.audit_logs from anon, authenticated;

-- Also restrict direct client-side writes on profiles, skill_offers, reviews,
-- and notifications so all state mutations route through the Node.js backend.
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke insert, update, delete on public.skill_offers from anon, authenticated;
revoke insert, update, delete on public.reviews from anon, authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;

-- READ POLICIES (Public data or own records only)

-- profiles: publicly readable
create policy "Profiles are publicly readable"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

-- wallets: users can read only their own wallet
create policy "Users can read own wallet"
  on public.wallets
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- credit_ledger: users can read only their own ledger entries
create policy "Users can read own credit ledger"
  on public.credit_ledger
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- skill_offers: active offers are publicly readable; mentors can also read their own inactive offers
create policy "Active skill offers are publicly readable"
  on public.skill_offers
  for select
  to anon, authenticated
  using (is_active = true or (select auth.uid()) = mentor_id);

-- bookings: only learner or mentor involved in the booking can read it
create policy "Participants can read own bookings"
  on public.bookings
  for select
  to authenticated
  using (
    (select auth.uid()) = learner_id
    or (select auth.uid()) = mentor_id
  );

-- reviews: publicly readable
create policy "Reviews are publicly readable"
  on public.reviews
  for select
  to anon, authenticated
  using (true);

-- notifications: users can read only their own notifications
create policy "Users can read own notifications"
  on public.notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- audit_logs: actors can read only their own audit log records
create policy "Actors can read own audit logs"
  on public.audit_logs
  for select
  to authenticated
  using ((select auth.uid()) = actor_id);
