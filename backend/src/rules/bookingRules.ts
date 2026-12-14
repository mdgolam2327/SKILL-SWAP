import { BadRequestError } from '../utils/errors.ts';
import type { BookingStatus, SkillOffer, Wallet } from '../utils/types.ts';

export interface BookingCreationContext {
  learnerId: string;
  offer: Pick<SkillOffer, 'id' | 'mentor_id' | 'credit_cost' | 'is_active'>;
  learnerWallet: Pick<Wallet, 'available_credits'>;
  scheduledAt: Date;
  now?: Date;
}

/**
 * Enforces all business rules before creating a booking:
 * a) Learner cannot book their own offer.
 * b) Offer must be active (is_active = true).
 * c) Learner must have available_credits >= offer.credit_cost.
 * d) Scheduled time must be strictly in the future.
 */
export function validateBookingCreation(ctx: BookingCreationContext): void {
  const now = ctx.now ?? new Date();

  if (ctx.learnerId === ctx.offer.mentor_id) {
    throw new BadRequestError(
      'Learners cannot book their own skill offer',
      'SELF_BOOKING_NOT_ALLOWED'
    );
  }

  if (!ctx.offer.is_active) {
    throw new BadRequestError(
      'This skill offer is no longer active',
      'OFFER_INACTIVE'
    );
  }

  if (ctx.learnerWallet.available_credits < ctx.offer.credit_cost) {
    throw new BadRequestError(
      'Insufficient available credits to book this session',
      'INSUFFICIENT_CREDITS',
      {
        required: ctx.offer.credit_cost,
        available: ctx.learnerWallet.available_credits,
      }
    );
  }

  if (
    Number.isNaN(ctx.scheduledAt.getTime()) ||
    ctx.scheduledAt.getTime() <= now.getTime()
  ) {
    throw new BadRequestError(
      'Scheduled session time must be in the future',
      'INVALID_SCHEDULED_TIME'
    );
  }
}

export interface RefundCalculation {
  refundPercentage: 100 | 50;
  refundAmount: number;
  penaltyAmount: number;
  hoursUntilSession: number;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Calculates cancellation refund:
 * - 100% refund if cancelled > 24 hours before scheduled_at
 * - 50% refund if cancelled <= 24 hours before scheduled_at
 */
export function calculateCancellationRefund(
  creditsLocked: number,
  scheduledAt: Date,
  cancelledAt: Date = new Date()
): RefundCalculation {
  if (!Number.isInteger(creditsLocked) || creditsLocked <= 0) {
    throw new BadRequestError('Invalid locked credits amount', 'INVALID_AMOUNT');
  }

  const diffMs = scheduledAt.getTime() - cancelledAt.getTime();
  const hoursUntilSession = diffMs / (60 * 60 * 1000);

  if (diffMs > TWENTY_FOUR_HOURS_MS) {
    return {
      refundPercentage: 100,
      refundAmount: creditsLocked,
      penaltyAmount: 0,
      hoursUntilSession,
    };
  }

  const refundAmount = Math.floor(creditsLocked * 0.5);
  return {
    refundPercentage: 50,
    refundAmount,
    penaltyAmount: creditsLocked - refundAmount,
    hoursUntilSession,
  };
}

export function assertBookingTransition(
  currentStatus: BookingStatus,
  allowedFrom: BookingStatus[],
  targetAction: string
): void {
  if (!allowedFrom.includes(currentStatus)) {
    throw new BadRequestError(
      `Cannot ${targetAction} booking in status ${currentStatus}`,
      'INVALID_BOOKING_STATE'
    );
  }
}
