import { BadRequestError } from '../utils/errors.ts';
import type {
  Booking,
  BookingStatus,
  OfferTimeSlot,
  SkillOffer,
  Wallet,
} from '../utils/types.ts';

export const MAX_ACTIVE_BOOKINGS = 3;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export interface BookingCreationContext {
  learnerId: string;
  offer: Pick<SkillOffer, 'id' | 'mentor_id' | 'credit_cost' | 'is_active'>;
  slot: Pick<OfferTimeSlot, 'id' | 'start_time' | 'end_time' | 'is_booked'>;
  learnerWallet: Pick<Wallet, 'available_credits'>;
  learnerActiveBookings: Array<
    Pick<Booking, 'id' | 'offer_id' | 'scheduled_at' | 'end_at' | 'status'>
  >;
  now?: Date;
}

/**
 * Enforces all 5 required booking validation blocks:
 * 1) Insufficient credits (available_credits < offer.credit_cost).
 * 2) Slot already taken or in the past (slot.is_booked or slot.start_time <= now).
 * 3) Learner already has 3 active ('Booked') sessions.
 * 4) Learner already has another active session overlapping the same time window.
 * 5) Learner attempting to book their own offer.
 */
export function validateBookingCreation(ctx: BookingCreationContext): void {
  const now = ctx.now ?? new Date();
  const slotStart = new Date(ctx.slot.start_time);
  const slotEnd = new Date(ctx.slot.end_time);

  // Block 5: Self-booking prevention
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

  // Block 2: Slot already taken or in the past
  if (ctx.slot.is_booked) {
    throw new BadRequestError(
      'This time slot has already been booked by another learner',
      'SLOT_ALREADY_BOOKED'
    );
  }

  if (
    Number.isNaN(slotStart.getTime()) ||
    Number.isNaN(slotEnd.getTime()) ||
    slotStart.getTime() <= now.getTime()
  ) {
    throw new BadRequestError(
      'Selected time slot is in the past; please pick an upcoming slot',
      'SLOT_IN_PAST'
    );
  }

  // Block 1: Insufficient credits
  if (ctx.learnerWallet.available_credits < ctx.offer.credit_cost) {
    throw new BadRequestError(
      `Insufficient credits: need ${ctx.offer.credit_cost} CR but only ${ctx.learnerWallet.available_credits} CR available`,
      'INSUFFICIENT_CREDITS',
      {
        required: ctx.offer.credit_cost,
        available: ctx.learnerWallet.available_credits,
      }
    );
  }

  const activeBooked = ctx.learnerActiveBookings.filter(
    (b) => b.status === 'Booked'
  );

  // Prevent double-booking the same offer while an active booking exists
  const sameOfferBooking = activeBooked.find(
    (existing) => existing.offer_id === ctx.offer.id
  );
  if (sameOfferBooking) {
    throw new BadRequestError(
      'You already have an active Booked session for this skill offer',
      'DOUBLE_BOOKING_SAME_OFFER',
      { conflictingBookingId: sameOfferBooking.id }
    );
  }

  // Block 3: Max 3 active ('Booked') sessions
  if (activeBooked.length >= MAX_ACTIVE_BOOKINGS) {
    throw new BadRequestError(
      `Active booking limit reached: maximum ${MAX_ACTIVE_BOOKINGS} active Booked sessions allowed at once`,
      'MAX_ACTIVE_BOOKINGS_REACHED',
      { activeCount: activeBooked.length, maxAllowed: MAX_ACTIVE_BOOKINGS }
    );
  }

  // Block 4: Overlapping time window with another active session
  const overlapping = activeBooked.find((existing) => {
    const existingStart = new Date(existing.scheduled_at).getTime();
    const existingEnd = new Date(existing.end_at).getTime();
    return (
      existingStart < slotEnd.getTime() && slotStart.getTime() < existingEnd
    );
  });

  if (overlapping) {
    throw new BadRequestError(
      'Time conflict: you already have another active session overlapping this time window',
      'TIME_WINDOW_OVERLAP',
      { conflictingBookingId: overlapping.id }
    );
  }
}

export interface RefundCalculation {
  refundPercentage: 100 | 50;
  refundAmount: number;
  penaltyAmount: number;
  hoursUntilSession: number;
}

/**
 * 2-Hour Cancellation Rule:
 * - > 2 hours before start_time  -> 100% refund
 * - <= 2 hours before start_time -> 50% refund rounded down (e.g., 3 -> 1)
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

  if (diffMs > TWO_HOURS_MS) {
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

/**
 * Mentor Completion Time Lock:
 * Mentors can mark a 'Booked' session as 'Completed' ONLY after its scheduled
 * end time has passed (now >= session.end_at), and never if 'Cancelled'.
 */
export function assertCompletionAllowed(
  status: BookingStatus,
  endAt: Date,
  now: Date = new Date()
): void {
  assertBookingTransition(status, ['Booked'], 'complete');

  if (now.getTime() < endAt.getTime()) {
    throw new BadRequestError(
      'Cannot complete session before its scheduled end time has passed',
      'SESSION_NOT_ENDED_YET'
    );
  }
}
