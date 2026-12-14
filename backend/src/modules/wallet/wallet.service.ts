import { demoStore } from '../../database/demoStore.ts';
import { getSupabaseAdmin } from '../../database/supabase.ts';
import { applyXpAward, XP_REWARDS } from '../../rules/xpRules.ts';
import { BadRequestError, NotFoundError } from '../../utils/errors.ts';
import type { CreditLedgerEntry, Wallet } from '../../utils/types.ts';

export interface EscrowReleaseResult {
  learnerWallet: Wallet;
  mentorWallet: Wallet;
  learnerXpAwarded: number;
  mentorXpAwarded: number;
}

export interface WalletRepository {
  getWallet(userId: string): Promise<Wallet | null>;
  getLedger(userId: string, limit?: number): Promise<CreditLedgerEntry[]>;
  lockCreditsInEscrow(
    userId: string,
    amount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet>;
  releaseEscrowToMentor(
    learnerId: string,
    mentorId: string,
    amount: number,
    bookingId: string,
    learnerXp: number,
    mentorXp: number
  ): Promise<EscrowReleaseResult>;
  refundEscrowToLearner(
    learnerId: string,
    totalLocked: number,
    refundAmount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet>;
}

function mapRpcError(message: string): Error {
  if (
    message.includes('INSUFFICIENT_CREDITS') ||
    message.includes('INSUFFICIENT_ESCROW')
  ) {
    return new BadRequestError(message, 'INSUFFICIENT_CREDITS');
  }
  if (message.includes('WALLET_NOT_FOUND')) {
    return new NotFoundError(message);
  }
  if (message.includes('INVALID_')) {
    return new BadRequestError(message, 'INVALID_WALLET_OPERATION');
  }
  return new Error(message);
}

export class DemoWalletRepository implements WalletRepository {
  async getWallet(userId: string): Promise<Wallet | null> {
    const wallet = demoStore.wallets.get(userId);
    return wallet ? { ...wallet } : null;
  }

  async getLedger(userId: string, limit = 50): Promise<CreditLedgerEntry[]> {
    return demoStore.ledger
      .filter((entry) => entry.user_id === userId)
      .slice()
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .slice(0, limit);
  }

  async lockCreditsInEscrow(
    userId: string,
    amount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet> {
    const wallet = demoStore.wallets.get(userId);
    if (!wallet) throw new NotFoundError('Wallet not found');
    if (wallet.available_credits < amount) {
      throw new BadRequestError(
        `Insufficient credits: need ${amount} CR, available ${wallet.available_credits} CR`,
        'INSUFFICIENT_CREDITS'
      );
    }

    wallet.available_credits -= amount;
    wallet.escrow_credits += amount;
    wallet.updated_at = new Date().toISOString();

    demoStore.ledger.push({
      id: demoStore.nextId('led'),
      user_id: userId,
      amount: -amount,
      transaction_type: 'BOOKING_ESCROW',
      reference_id: bookingId,
      description,
      created_at: new Date().toISOString(),
    });

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: userId,
      action: 'WALLET_ESCROW_LOCKED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: {
        amount,
        available_credits: wallet.available_credits,
        escrow_credits: wallet.escrow_credits,
      },
      created_at: new Date().toISOString(),
    });

    return { ...wallet };
  }

  async releaseEscrowToMentor(
    learnerId: string,
    mentorId: string,
    amount: number,
    bookingId: string,
    learnerXp: number,
    mentorXp: number
  ): Promise<EscrowReleaseResult> {
    const learner = demoStore.wallets.get(learnerId);
    const mentor = demoStore.wallets.get(mentorId);
    if (!learner || !mentor) throw new NotFoundError('Participant wallet not found');
    if (learner.escrow_credits < amount) {
      throw new BadRequestError('Insufficient escrow credits', 'INSUFFICIENT_CREDITS');
    }

    const nowIso = new Date().toISOString();
    learner.escrow_credits -= amount;
    learner.updated_at = nowIso;
    mentor.available_credits += amount;
    mentor.updated_at = nowIso;

    demoStore.ledger.push({
      id: demoStore.nextId('led'),
      user_id: mentorId,
      amount,
      transaction_type: 'SESSION_EARNED',
      reference_id: bookingId,
      description: 'Credits earned for completed mentoring session',
      created_at: nowIso,
    });

    const learnerProfile = demoStore.profiles.get(learnerId);
    if (learnerProfile) {
      const award = applyXpAward(learnerProfile.xp_points, learnerXp);
      learnerProfile.xp_points = award.newXp;
      learnerProfile.level = award.newLevel;
    }

    const mentorProfile = demoStore.profiles.get(mentorId);
    if (mentorProfile) {
      const award = applyXpAward(mentorProfile.xp_points, mentorXp);
      mentorProfile.xp_points = award.newXp;
      mentorProfile.level = award.newLevel;
    }

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: mentorId,
      action: 'WALLET_ESCROW_RELEASED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: { learnerId, mentorId, amount, learnerXp, mentorXp },
      created_at: nowIso,
    });

    return {
      learnerWallet: { ...learner },
      mentorWallet: { ...mentor },
      learnerXpAwarded: learnerXp,
      mentorXpAwarded: mentorXp,
    };
  }

  async refundEscrowToLearner(
    learnerId: string,
    totalLocked: number,
    refundAmount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet> {
    const learner = demoStore.wallets.get(learnerId);
    if (!learner) throw new NotFoundError('Wallet not found');
    if (learner.escrow_credits < totalLocked) {
      throw new BadRequestError('Insufficient escrow credits', 'INSUFFICIENT_CREDITS');
    }

    const nowIso = new Date().toISOString();
    const penalty = totalLocked - refundAmount;
    learner.escrow_credits -= totalLocked;
    learner.available_credits += refundAmount;
    learner.updated_at = nowIso;

    if (refundAmount > 0) {
      demoStore.ledger.push({
        id: demoStore.nextId('led'),
        user_id: learnerId,
        amount: refundAmount,
        transaction_type: 'REFUND',
        reference_id: bookingId,
        description,
        created_at: nowIso,
      });
    }

    if (penalty > 0) {
      demoStore.ledger.push({
        id: demoStore.nextId('led'),
        user_id: learnerId,
        amount: -penalty,
        transaction_type: 'PENALTY',
        reference_id: bookingId,
        description: 'Late cancellation fee (< 2h before scheduled session)',
        created_at: nowIso,
      });
    }

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: learnerId,
      action: 'WALLET_ESCROW_REFUNDED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: { totalLocked, refundAmount, penalty },
      created_at: nowIso,
    });

    return { ...learner };
  }
}

export class SupabaseWalletRepository implements WalletRepository {
  async getWallet(userId: string): Promise<Wallet | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('wallets')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(`Failed to fetch wallet: ${error.message}`);
    return data as Wallet | null;
  }

  async getLedger(userId: string, limit = 50): Promise<CreditLedgerEntry[]> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('credit_ledger')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(`Failed to fetch credit ledger: ${error.message}`);
    return (data ?? []) as CreditLedgerEntry[];
  }

  async lockCreditsInEscrow(
    userId: string,
    amount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('rpc_lock_credits_in_escrow', {
      p_user_id: userId,
      p_amount: amount,
      p_booking_id: bookingId,
      p_description: description,
    });

    if (error) throw mapRpcError(error.message);
    return data as Wallet;
  }

  async releaseEscrowToMentor(
    learnerId: string,
    mentorId: string,
    amount: number,
    bookingId: string,
    learnerXp: number,
    mentorXp: number
  ): Promise<EscrowReleaseResult> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('rpc_release_escrow_to_mentor', {
      p_learner_id: learnerId,
      p_mentor_id: mentorId,
      p_amount: amount,
      p_booking_id: bookingId,
      p_learner_xp: learnerXp,
      p_mentor_xp: mentorXp,
    });

    if (error) throw mapRpcError(error.message);

    const payload = data as {
      learner_wallet: Wallet;
      mentor_wallet: Wallet;
    };

    return {
      learnerWallet: payload.learner_wallet,
      mentorWallet: payload.mentor_wallet,
      learnerXpAwarded: learnerXp,
      mentorXpAwarded: mentorXp,
    };
  }

  async refundEscrowToLearner(
    learnerId: string,
    totalLocked: number,
    refundAmount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('rpc_refund_escrow_to_learner', {
      p_learner_id: learnerId,
      p_total_locked: totalLocked,
      p_refund_amount: refundAmount,
      p_booking_id: bookingId,
      p_description: description,
    });

    if (error) throw mapRpcError(error.message);
    return data as Wallet;
  }
}

export class WalletService {
  private readonly repo: WalletRepository;

  constructor(repo: WalletRepository = new DemoWalletRepository()) {
    this.repo = repo;
  }

  async getWalletWithLedger(userId: string) {
    const wallet = await this.repo.getWallet(userId);
    if (!wallet) {
      throw new NotFoundError('Wallet not found');
    }
    const ledger = await this.repo.getLedger(userId);
    return { wallet, ledger };
  }

  async lockCreditsInEscrow(
    userId: string,
    amount: number,
    bookingId: string
  ): Promise<Wallet> {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new BadRequestError('Escrow amount must be a positive integer', 'INVALID_AMOUNT');
    }
    return this.repo.lockCreditsInEscrow(
      userId,
      amount,
      bookingId,
      `Credits deducted for booking ${bookingId}`
    );
  }

  async releaseEscrowToMentor(
    learnerId: string,
    mentorId: string,
    amount: number,
    bookingId: string
  ): Promise<EscrowReleaseResult> {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new BadRequestError('Release amount must be a positive integer', 'INVALID_AMOUNT');
    }
    if (learnerId === mentorId) {
      throw new BadRequestError('Learner and mentor cannot be the same user', 'INVALID_PARTICIPANTS');
    }
    return this.repo.releaseEscrowToMentor(
      learnerId,
      mentorId,
      amount,
      bookingId,
      XP_REWARDS.LEARNER_SESSION_COMPLETE,
      XP_REWARDS.MENTOR_SESSION_COMPLETE
    );
  }

  async refundEscrowToLearner(
    learnerId: string,
    amount: number,
    bookingId: string,
    totalLocked = amount
  ): Promise<Wallet> {
    if (!Number.isInteger(totalLocked) || totalLocked <= 0) {
      throw new BadRequestError('Total locked credits must be a positive integer', 'INVALID_AMOUNT');
    }
    if (!Number.isInteger(amount) || amount < 0 || amount > totalLocked) {
      throw new BadRequestError(
        'Refund amount must be between 0 and total locked credits',
        'INVALID_REFUND'
      );
    }
    return this.repo.refundEscrowToLearner(
      learnerId,
      totalLocked,
      amount,
      bookingId,
      `Refund for cancelled booking ${bookingId}`
    );
  }
}

export const walletService = new WalletService();
