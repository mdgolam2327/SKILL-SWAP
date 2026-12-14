-- ============================================================================
-- SKILLSWAP: THE LEARNING ARENA
-- Migration: 002_atomic_wallet_rpc.sql
-- Description: Atomic PostgreSQL RPCs for wallet escrow, release, and refunds
-- ============================================================================

-- 1. Lock credits in escrow atomically
create or replace function public.rpc_lock_credits_in_escrow(
  p_user_id uuid,
  p_amount integer,
  p_booking_id uuid,
  p_description text default 'Credits locked in escrow for booking'
)
returns public.wallets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_wallet public.wallets;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT: Escrow amount must be positive';
  end if;

  select *
    into v_wallet
    from public.wallets
   where user_id = p_user_id
   for update;

  if not found then
    raise exception 'WALLET_NOT_FOUND: Wallet not found for user %', p_user_id;
  end if;

  if v_wallet.available_credits < p_amount then
    raise exception 'INSUFFICIENT_CREDITS: Available credits (%) < required (%)',
      v_wallet.available_credits, p_amount;
  end if;

  update public.wallets
     set available_credits = available_credits - p_amount,
         escrow_credits = escrow_credits + p_amount
   where user_id = p_user_id
   returning * into v_wallet;

  insert into public.credit_ledger (
    user_id, amount, transaction_type, reference_id, description
  ) values (
    p_user_id, -p_amount, 'BOOKING_ESCROW', p_booking_id, p_description
  );

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata
  ) values (
    p_user_id,
    'WALLET_ESCROW_LOCKED',
    'booking',
    p_booking_id,
    jsonb_build_object(
      'amount', p_amount,
      'available_credits', v_wallet.available_credits,
      'escrow_credits', v_wallet.escrow_credits
    )
  );

  return v_wallet;
end;
$$;

-- 2. Release escrow credits to mentor and award XP atomically
create or replace function public.rpc_release_escrow_to_mentor(
  p_learner_id uuid,
  p_mentor_id uuid,
  p_amount integer,
  p_booking_id uuid,
  p_learner_xp integer default 30,
  p_mentor_xp integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_first_id uuid;
  v_second_id uuid;
  v_learner_wallet public.wallets;
  v_mentor_wallet public.wallets;
  v_learner_profile public.profiles;
  v_mentor_profile public.profiles;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT: Release amount must be positive';
  end if;

  if p_learner_id = p_mentor_id then
    raise exception 'INVALID_PARTICIPANTS: Learner and mentor must differ';
  end if;

  -- Lock wallets in deterministic UUID order to prevent deadlocks
  if p_learner_id < p_mentor_id then
    v_first_id := p_learner_id;
    v_second_id := p_mentor_id;
  else
    v_first_id := p_mentor_id;
    v_second_id := p_learner_id;
  end if;

  perform 1 from public.wallets where user_id = v_first_id for update;
  perform 1 from public.wallets where user_id = v_second_id for update;

  select * into v_learner_wallet from public.wallets where user_id = p_learner_id;
  select * into v_mentor_wallet from public.wallets where user_id = p_mentor_id;

  if v_learner_wallet.user_id is null or v_mentor_wallet.user_id is null then
    raise exception 'WALLET_NOT_FOUND: Participant wallet missing';
  end if;

  if v_learner_wallet.escrow_credits < p_amount then
    raise exception 'INSUFFICIENT_ESCROW: Escrow credits (%) < release (%)',
      v_learner_wallet.escrow_credits, p_amount;
  end if;

  update public.wallets
     set escrow_credits = escrow_credits - p_amount
   where user_id = p_learner_id
   returning * into v_learner_wallet;

  update public.wallets
     set available_credits = available_credits + p_amount
   where user_id = p_mentor_id
   returning * into v_mentor_wallet;

  insert into public.credit_ledger (
    user_id, amount, transaction_type, reference_id, description
  ) values (
    p_mentor_id, p_amount, 'SESSION_EARNED', p_booking_id,
    'Credits earned for completed mentoring session'
  );

  -- Award XP and recalculate levels for both learner and mentor
  update public.profiles
     set xp_points = xp_points + greatest(0, p_learner_xp),
         level = floor((xp_points + greatest(0, p_learner_xp)) / 100.0)::integer + 1
   where id = p_learner_id
   returning * into v_learner_profile;

  update public.profiles
     set xp_points = xp_points + greatest(0, p_mentor_xp),
         level = floor((xp_points + greatest(0, p_mentor_xp)) / 100.0)::integer + 1
   where id = p_mentor_id
   returning * into v_mentor_profile;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata
  ) values (
    p_mentor_id,
    'WALLET_ESCROW_RELEASED',
    'booking',
    p_booking_id,
    jsonb_build_object(
      'learner_id', p_learner_id,
      'mentor_id', p_mentor_id,
      'amount', p_amount,
      'learner_xp_awarded', p_learner_xp,
      'mentor_xp_awarded', p_mentor_xp
    )
  );

  return jsonb_build_object(
    'learner_wallet', to_jsonb(v_learner_wallet),
    'mentor_wallet', to_jsonb(v_mentor_wallet),
    'learner_level', v_learner_profile.level,
    'mentor_level', v_mentor_profile.level
  );
end;
$$;

-- 3. Refund escrow credits to learner (supports 100% and partial refunds)
create or replace function public.rpc_refund_escrow_to_learner(
  p_learner_id uuid,
  p_total_locked integer,
  p_refund_amount integer,
  p_booking_id uuid,
  p_description text default 'Booking cancellation refund'
)
returns public.wallets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_wallet public.wallets;
  v_penalty integer;
begin
  if p_total_locked is null or p_total_locked <= 0 then
    raise exception 'INVALID_AMOUNT: Total locked amount must be positive';
  end if;

  if p_refund_amount is null or p_refund_amount < 0 or p_refund_amount > p_total_locked then
    raise exception 'INVALID_REFUND: Refund amount must be between 0 and total locked';
  end if;

  select *
    into v_wallet
    from public.wallets
   where user_id = p_learner_id
   for update;

  if not found then
    raise exception 'WALLET_NOT_FOUND: Wallet not found for user %', p_learner_id;
  end if;

  if v_wallet.escrow_credits < p_total_locked then
    raise exception 'INSUFFICIENT_ESCROW: Escrow credits (%) < locked (%)',
      v_wallet.escrow_credits, p_total_locked;
  end if;

  v_penalty := p_total_locked - p_refund_amount;

  update public.wallets
     set escrow_credits = escrow_credits - p_total_locked,
         available_credits = available_credits + p_refund_amount
   where user_id = p_learner_id
   returning * into v_wallet;

  if p_refund_amount > 0 then
    insert into public.credit_ledger (
      user_id, amount, transaction_type, reference_id, description
    ) values (
      p_learner_id, p_refund_amount, 'REFUND', p_booking_id, p_description
    );
  end if;

  if v_penalty > 0 then
    insert into public.credit_ledger (
      user_id, amount, transaction_type, reference_id, description
    ) values (
      p_learner_id, -v_penalty, 'PENALTY', p_booking_id,
      'Late cancellation fee (< 24h before scheduled session)'
    );
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata
  ) values (
    p_learner_id,
    'WALLET_ESCROW_REFUNDED',
    'booking',
    p_booking_id,
    jsonb_build_object(
      'total_locked', p_total_locked,
      'refund_amount', p_refund_amount,
      'penalty_amount', v_penalty
    )
  );

  return v_wallet;
end;
$$;

-- Restrict execution strictly to service_role
revoke all on function public.rpc_lock_credits_in_escrow(uuid, integer, uuid, text) from public, anon, authenticated;
revoke all on function public.rpc_release_escrow_to_mentor(uuid, uuid, integer, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.rpc_refund_escrow_to_learner(uuid, integer, integer, uuid, text) from public, anon, authenticated;

grant execute on function public.rpc_lock_credits_in_escrow(uuid, integer, uuid, text) to service_role;
grant execute on function public.rpc_release_escrow_to_mentor(uuid, uuid, integer, uuid, integer, integer) to service_role;
grant execute on function public.rpc_refund_escrow_to_learner(uuid, integer, integer, uuid, text) to service_role;
