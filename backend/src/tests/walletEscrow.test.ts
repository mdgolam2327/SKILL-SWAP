import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  WalletService,
  type EscrowReleaseResult,
  type WalletRepository,
} from '../modules/wallet/wallet.service.ts';
import { BadRequestError } from '../utils/errors.ts';
import type { AuditLog, CreditLedgerEntry, Wallet } from '../utils/types.ts';

class InMemoryWalletRepository implements WalletRepository {
  public wallets = new Map<string, Wallet>();
  public ledger: CreditLedgerEntry[] = [];
  public auditLogs: AuditLog[] = [];

  seedWallet(userId: string, availableCredits: number, escrowCredits = 0): void {
    this.wallets.set(userId, {
      user_id: userId,
      available_credits: availableCredits,
      escrow_credits: escrowCredits,
      updated_at: new Date().toISOString(),
    });
  }

  async getWallet(userId: string): Promise<Wallet | null> {
    return this.wallets.get(userId) ?? null;
  }

  async getLedger(userId: string): Promise<CreditLedgerEntry[]> {
    return this.ledger.filter((entry) => entry.user_id === userId);
  }

  async lockCreditsInEscrow(
    userId: string,
    amount: number,
    bookingId: string,
    description: string
  ): Promise<Wallet> {
    const wallet = this.wallets.get(userId);
    if (!wallet) throw new Error('WALLET_NOT_FOUND');
    if (wallet.available_credits < amount) {
      throw new BadRequestError('Insufficient credits', 'INSUFFICIENT_CREDITS');
    }

    wallet.available_credits -= amount;
    wallet.escrow_credits += amount;

    this.ledger.push({
      id: `led-${this.ledger.length + 1}`,
      user_id: userId,
      amount: -amount,
      transaction_type: 'BOOKING_ESCROW',
      reference_id: bookingId,
      description,
      created_at: new Date().toISOString(),
    });

    this.auditLogs.push({
      id: `aud-${this.auditLogs.length + 1}`,
      actor_id: userId,
      action: 'WALLET_ESCROW_LOCKED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: { amount },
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
    const learner = this.wallets.get(learnerId);
    const mentor = this.wallets.get(mentorId);
    if (!learner || !mentor) throw new Error('WALLET_NOT_FOUND');
    if (learner.escrow_credits < amount) {
      throw new BadRequestError('Insufficient escrow', 'INSUFFICIENT_CREDITS');
    }

    learner.escrow_credits -= amount;
    mentor.available_credits += amount;

    this.ledger.push({
      id: `led-${this.ledger.length + 1}`,
      user_id: mentorId,
      amount,
      transaction_type: 'SESSION_EARNED',
      reference_id: bookingId,
      description: 'Session completed',
      created_at: new Date().toISOString(),
    });

    this.auditLogs.push({
      id: `aud-${this.auditLogs.length + 1}`,
      actor_id: mentorId,
      action: 'WALLET_ESCROW_RELEASED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: { amount, learnerXp, mentorXp },
      created_at: new Date().toISOString(),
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
    const learner = this.wallets.get(learnerId);
    if (!learner) throw new Error('WALLET_NOT_FOUND');
    if (learner.escrow_credits < totalLocked) {
      throw new BadRequestError('Insufficient escrow', 'INSUFFICIENT_CREDITS');
    }

    const penalty = totalLocked - refundAmount;
    learner.escrow_credits -= totalLocked;
    learner.available_credits += refundAmount;

    if (refundAmount > 0) {
      this.ledger.push({
        id: `led-${this.ledger.length + 1}`,
        user_id: learnerId,
        amount: refundAmount,
        transaction_type: 'REFUND',
        reference_id: bookingId,
        description,
        created_at: new Date().toISOString(),
      });
    }

    if (penalty > 0) {
      this.ledger.push({
        id: `led-${this.ledger.length + 1}`,
        user_id: learnerId,
        amount: -penalty,
        transaction_type: 'PENALTY',
        reference_id: bookingId,
        description: 'Late cancellation fee',
        created_at: new Date().toISOString(),
      });
    }

    this.auditLogs.push({
      id: `aud-${this.auditLogs.length + 1}`,
      actor_id: learnerId,
      action: 'WALLET_ESCROW_REFUNDED',
      entity_type: 'booking',
      entity_id: bookingId,
      metadata: { totalLocked, refundAmount, penalty },
      created_at: new Date().toISOString(),
    });

    return { ...learner };
  }
}

describe('Wallet & Escrow Credit Math', () => {
  it('locks credits in escrow from 10 starting credits and records ledger + audit entries', async () => {
    const repo = new InMemoryWalletRepository();
    repo.seedWallet('learner-1', 10, 0);
    const service = new WalletService(repo);

    const wallet = await service.lockCreditsInEscrow('learner-1', 4, 'booking-1');

    assert.equal(wallet.available_credits, 6);
    assert.equal(wallet.escrow_credits, 4);
    assert.equal(repo.ledger.length, 1);
    assert.equal(repo.ledger[0].transaction_type, 'BOOKING_ESCROW');
    assert.equal(repo.ledger[0].amount, -4);
    assert.equal(repo.auditLogs.length, 1);
    assert.equal(repo.auditLogs[0].action, 'WALLET_ESCROW_LOCKED');
  });

  it('rejects locking more credits than available without mutating state', async () => {
    const repo = new InMemoryWalletRepository();
    repo.seedWallet('learner-1', 2, 0);
    const service = new WalletService(repo);

    await assert.rejects(
      () => service.lockCreditsInEscrow('learner-1', 5, 'booking-2'),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'INSUFFICIENT_CREDITS'
    );

    const wallet = await repo.getWallet('learner-1');
    assert.equal(wallet?.available_credits, 2);
    assert.equal(wallet?.escrow_credits, 0);
    assert.equal(repo.ledger.length, 0);
  });

  it('releases escrow credits to mentor and awards XP', async () => {
    const repo = new InMemoryWalletRepository();
    repo.seedWallet('learner-1', 6, 4);
    repo.seedWallet('mentor-1', 10, 0);
    const service = new WalletService(repo);

    const result = await service.releaseEscrowToMentor(
      'learner-1',
      'mentor-1',
      4,
      'booking-1'
    );

    assert.equal(result.learnerWallet.escrow_credits, 0);
    assert.equal(result.mentorWallet.available_credits, 14);
    assert.equal(result.learnerXpAwarded, 30);
    assert.equal(result.mentorXpAwarded, 50);
    assert.equal(repo.ledger[0].transaction_type, 'SESSION_EARNED');
    assert.equal(repo.ledger[0].amount, 4);
  });

  it('handles 50% rounded-down refund (3 CR -> 1 CR) without stranding escrow credits', async () => {
    const repo = new InMemoryWalletRepository();
    repo.seedWallet('learner-1', 7, 3);
    const service = new WalletService(repo);

    const updated = await service.refundEscrowToLearner(
      'learner-1',
      1,
      'booking-3',
      3
    );

    assert.equal(updated.escrow_credits, 0);
    assert.equal(updated.available_credits, 8);
    assert.equal(repo.ledger.length, 2);
    assert.equal(repo.ledger[0].transaction_type, 'REFUND');
    assert.equal(repo.ledger[0].amount, 1);
    assert.equal(repo.ledger[1].transaction_type, 'PENALTY');
    assert.equal(repo.ledger[1].amount, -2);
  });
});
