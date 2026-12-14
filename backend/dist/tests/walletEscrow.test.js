import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WalletService, } from "../modules/wallet/wallet.service.js";
import { BadRequestError } from "../utils/errors.js";
class InMemoryWalletRepository {
    wallets = new Map();
    ledger = [];
    auditLogs = [];
    seedWallet(userId, availableCredits, escrowCredits = 0) {
        this.wallets.set(userId, {
            user_id: userId,
            available_credits: availableCredits,
            escrow_credits: escrowCredits,
            updated_at: new Date().toISOString(),
        });
    }
    async getWallet(userId) {
        return this.wallets.get(userId) ?? null;
    }
    async getLedger(userId) {
        return this.ledger.filter((entry) => entry.user_id === userId);
    }
    async lockCreditsInEscrow(userId, amount, bookingId, description) {
        const wallet = this.wallets.get(userId);
        if (!wallet)
            throw new Error('WALLET_NOT_FOUND');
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
    async releaseEscrowToMentor(learnerId, mentorId, amount, bookingId, learnerXp, mentorXp) {
        const learner = this.wallets.get(learnerId);
        const mentor = this.wallets.get(mentorId);
        if (!learner || !mentor)
            throw new Error('WALLET_NOT_FOUND');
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
    async refundEscrowToLearner(learnerId, totalLocked, refundAmount, bookingId, description) {
        const learner = this.wallets.get(learnerId);
        if (!learner)
            throw new Error('WALLET_NOT_FOUND');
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
    it('locks credits in escrow and records ledger + audit entries', async () => {
        const repo = new InMemoryWalletRepository();
        repo.seedWallet('learner-1', 100, 0);
        const service = new WalletService(repo);
        const wallet = await service.lockCreditsInEscrow('learner-1', 40, 'booking-1');
        assert.equal(wallet.available_credits, 60);
        assert.equal(wallet.escrow_credits, 40);
        assert.equal(repo.ledger.length, 1);
        assert.equal(repo.ledger[0].transaction_type, 'BOOKING_ESCROW');
        assert.equal(repo.ledger[0].amount, -40);
        assert.equal(repo.auditLogs.length, 1);
        assert.equal(repo.auditLogs[0].action, 'WALLET_ESCROW_LOCKED');
    });
    it('rejects locking more credits than available without mutating state', async () => {
        const repo = new InMemoryWalletRepository();
        repo.seedWallet('learner-1', 25, 0);
        const service = new WalletService(repo);
        await assert.rejects(() => service.lockCreditsInEscrow('learner-1', 50, 'booking-2'), (err) => err instanceof BadRequestError && err.code === 'INSUFFICIENT_CREDITS');
        const wallet = await repo.getWallet('learner-1');
        assert.equal(wallet?.available_credits, 25);
        assert.equal(wallet?.escrow_credits, 0);
        assert.equal(repo.ledger.length, 0);
    });
    it('releases escrow credits to mentor and awards XP', async () => {
        const repo = new InMemoryWalletRepository();
        repo.seedWallet('learner-1', 60, 40);
        repo.seedWallet('mentor-1', 100, 0);
        const service = new WalletService(repo);
        const result = await service.releaseEscrowToMentor('learner-1', 'mentor-1', 40, 'booking-1');
        assert.equal(result.learnerWallet.escrow_credits, 0);
        assert.equal(result.mentorWallet.available_credits, 140);
        assert.equal(result.learnerXpAwarded, 30);
        assert.equal(result.mentorXpAwarded, 50);
        assert.equal(repo.ledger[0].transaction_type, 'SESSION_EARNED');
        assert.equal(repo.ledger[0].amount, 40);
    });
    it('handles 50% partial refund without stranding escrow credits', async () => {
        const repo = new InMemoryWalletRepository();
        repo.seedWallet('learner-1', 40, 60);
        const service = new WalletService(repo);
        const updated = await service.refundEscrowToLearner('learner-1', 30, 'booking-3', 60);
        assert.equal(updated.escrow_credits, 0);
        assert.equal(updated.available_credits, 70);
        assert.equal(repo.ledger.length, 2);
        assert.equal(repo.ledger[0].transaction_type, 'REFUND');
        assert.equal(repo.ledger[0].amount, 30);
        assert.equal(repo.ledger[1].transaction_type, 'PENALTY');
        assert.equal(repo.ledger[1].amount, -30);
    });
});
