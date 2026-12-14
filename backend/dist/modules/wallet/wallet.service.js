import { getSupabaseAdmin } from "../../database/supabase.js";
import { XP_REWARDS } from "../../rules/xpRules.js";
import { BadRequestError, NotFoundError } from "../../utils/errors.js";
function mapRpcError(message) {
    if (message.includes('INSUFFICIENT_CREDITS') || message.includes('INSUFFICIENT_ESCROW')) {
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
export class SupabaseWalletRepository {
    async getWallet(userId) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
            .from('wallets')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle();
        if (error)
            throw new Error(`Failed to fetch wallet: ${error.message}`);
        return data;
    }
    async getLedger(userId, limit = 50) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
            .from('credit_ledger')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error)
            throw new Error(`Failed to fetch credit ledger: ${error.message}`);
        return (data ?? []);
    }
    async lockCreditsInEscrow(userId, amount, bookingId, description) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase.rpc('rpc_lock_credits_in_escrow', {
            p_user_id: userId,
            p_amount: amount,
            p_booking_id: bookingId,
            p_description: description,
        });
        if (error)
            throw mapRpcError(error.message);
        return data;
    }
    async releaseEscrowToMentor(learnerId, mentorId, amount, bookingId, learnerXp, mentorXp) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase.rpc('rpc_release_escrow_to_mentor', {
            p_learner_id: learnerId,
            p_mentor_id: mentorId,
            p_amount: amount,
            p_booking_id: bookingId,
            p_learner_xp: learnerXp,
            p_mentor_xp: mentorXp,
        });
        if (error)
            throw mapRpcError(error.message);
        const payload = data;
        return {
            learnerWallet: payload.learner_wallet,
            mentorWallet: payload.mentor_wallet,
            learnerXpAwarded: learnerXp,
            mentorXpAwarded: mentorXp,
        };
    }
    async refundEscrowToLearner(learnerId, totalLocked, refundAmount, bookingId, description) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase.rpc('rpc_refund_escrow_to_learner', {
            p_learner_id: learnerId,
            p_total_locked: totalLocked,
            p_refund_amount: refundAmount,
            p_booking_id: bookingId,
            p_description: description,
        });
        if (error)
            throw mapRpcError(error.message);
        return data;
    }
}
export class WalletService {
    repo;
    constructor(repo = new SupabaseWalletRepository()) {
        this.repo = repo;
    }
    async getWalletWithLedger(userId) {
        const wallet = await this.repo.getWallet(userId);
        if (!wallet) {
            throw new NotFoundError('Wallet not found');
        }
        const ledger = await this.repo.getLedger(userId);
        return { wallet, ledger };
    }
    /**
     * Atomically deducts credits from available_credits, adds to escrow_credits,
     * and writes immutable credit_ledger + audit_logs records.
     */
    async lockCreditsInEscrow(userId, amount, bookingId) {
        if (!Number.isInteger(amount) || amount <= 0) {
            throw new BadRequestError('Escrow amount must be a positive integer', 'INVALID_AMOUNT');
        }
        return this.repo.lockCreditsInEscrow(userId, amount, bookingId, `Escrow lock for booking ${bookingId}`);
    }
    /**
     * Atomically deducts learner escrow_credits, credits mentor available_credits,
     * awards XP to both participants, and records credit_ledger + audit_logs.
     */
    async releaseEscrowToMentor(learnerId, mentorId, amount, bookingId) {
        if (!Number.isInteger(amount) || amount <= 0) {
            throw new BadRequestError('Release amount must be a positive integer', 'INVALID_AMOUNT');
        }
        if (learnerId === mentorId) {
            throw new BadRequestError('Learner and mentor cannot be the same user', 'INVALID_PARTICIPANTS');
        }
        return this.repo.releaseEscrowToMentor(learnerId, mentorId, amount, bookingId, XP_REWARDS.LEARNER_SESSION_COMPLETE, XP_REWARDS.MENTOR_SESSION_COMPLETE);
    }
    /**
     * Atomically refunds escrow credits back to the learner's available_credits.
     * Supports full (100%) and partial (e.g., 50%) refunds without leaving stranded escrow.
     */
    async refundEscrowToLearner(learnerId, amount, bookingId, totalLocked = amount) {
        if (!Number.isInteger(totalLocked) || totalLocked <= 0) {
            throw new BadRequestError('Total locked credits must be a positive integer', 'INVALID_AMOUNT');
        }
        if (!Number.isInteger(amount) || amount < 0 || amount > totalLocked) {
            throw new BadRequestError('Refund amount must be between 0 and total locked credits', 'INVALID_REFUND');
        }
        return this.repo.refundEscrowToLearner(learnerId, totalLocked, amount, bookingId, `Refund for cancelled booking ${bookingId}`);
    }
}
export const walletService = new WalletService();
