import { demoStore } from '../../database/demoStore.ts';
import {
  assertBookingTransition,
  assertCompletionAllowed,
  calculateCancellationRefund,
  validateBookingCreation,
  type RefundCalculation,
} from '../../rules/bookingRules.ts';
import { ForbiddenError, NotFoundError } from '../../utils/errors.ts';
import type { Booking } from '../../utils/types.ts';
import { walletService } from '../wallet/wallet.service.ts';

export interface CreateBookingInput {
  offerId: string;
  slotId: string;
  meetingLink?: string;
}

export class BookingService {
  async listUserBookings(userId: string): Promise<Booking[]> {
    return Array.from(demoStore.bookings.values())
      .filter((b) => b.learner_id === userId || b.mentor_id === userId)
      .map((b) => {
        const offer = demoStore.offers.get(b.offer_id);
        return {
          ...b,
          offer_title: offer?.title ?? b.offer_title,
          has_review: Array.from(demoStore.reviews.values()).some(
            (r) => r.booking_id === b.id
          ),
        };
      })
      .sort(
        (a, b) =>
          new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
      );
  }

  async createBooking(
    learnerId: string,
    input: CreateBookingInput
  ): Promise<Booking> {
    const offer = demoStore.offers.get(input.offerId);
    if (!offer) throw new NotFoundError('Skill offer not found');

    const slot = demoStore.slots.get(input.slotId);
    if (!slot || slot.offer_id !== offer.id) {
      throw new NotFoundError('Selected time slot not found for this offer');
    }

    const wallet = demoStore.wallets.get(learnerId);
    if (!wallet) throw new NotFoundError('Learner wallet not found');

    const learnerActiveBookings = Array.from(demoStore.bookings.values()).filter(
      (b) => b.learner_id === learnerId && b.status === 'Booked'
    );

    // Enforce all 5 booking validation blocks
    validateBookingCreation({
      learnerId,
      offer,
      slot,
      learnerWallet: wallet,
      learnerActiveBookings,
    });

    const bookingId = demoStore.nextId('bk');
    const booking: Booking = {
      id: bookingId,
      offer_id: offer.id,
      offer_title: offer.title,
      slot_id: slot.id,
      learner_id: learnerId,
      mentor_id: offer.mentor_id,
      scheduled_at: slot.start_time,
      end_at: slot.end_time,
      status: 'Booked',
      credits_locked: offer.credit_cost,
      meeting_link: input.meetingLink ?? null,
      has_review: false,
      created_at: new Date().toISOString(),
    };

    // Immediately deduct credits & lock slot
    await walletService.lockCreditsInEscrow(
      learnerId,
      offer.credit_cost,
      bookingId
    );

    slot.is_booked = true;
    demoStore.bookings.set(bookingId, booking);

    demoStore.notifications.unshift({
      id: demoStore.nextId('notif'),
      user_id: offer.mentor_id,
      title: 'New Session Booked',
      message: `A learner booked "${offer.title}" (${offer.credit_cost} CR).`,
      type: 'BOOKING_CREATED',
      is_read: false,
      created_at: new Date().toISOString(),
    });

    demoStore.persist();
    return { ...booking };
  }

  async completeBooking(bookingId: string, actorId: string) {
    const booking = this.getBookingOrThrow(bookingId);

    if (booking.mentor_id !== actorId) {
      throw new ForbiddenError(
        'Only the mentor of this session can mark it Completed'
      );
    }

    // Enforce end-time completion lock and disallow Cancelled bookings
    assertCompletionAllowed(booking.status, new Date(booking.end_at));

    const release = await walletService.releaseEscrowToMentor(
      booking.learner_id,
      booking.mentor_id,
      booking.credits_locked,
      booking.id
    );

    booking.status = 'Completed';

    const nowIso = new Date().toISOString();
    demoStore.notifications.unshift(
      {
        id: demoStore.nextId('notif'),
        user_id: booking.learner_id,
        title: 'Session Completed — XP Earned!',
        message: `Session completed! You earned +${release.learnerXpAwarded} XP. Leave a 1–5 star rating.`,
        type: 'SESSION_COMPLETED',
        is_read: false,
        created_at: nowIso,
      },
      {
        id: demoStore.nextId('notif'),
        user_id: booking.mentor_id,
        title: 'Session Completed — Credits Released!',
        message: `You received ${booking.credits_locked} CR and +${release.mentorXpAwarded} XP!`,
        type: 'SESSION_COMPLETED',
        is_read: false,
        created_at: nowIso,
      }
    );

    demoStore.persist();
    return {
      booking: { ...booking },
      release,
    };
  }

  async cancelBooking(
    bookingId: string,
    actorId: string
  ): Promise<{ booking: Booking; refund: RefundCalculation }> {
    const booking = this.getBookingOrThrow(bookingId);

    if (booking.learner_id !== actorId && booking.mentor_id !== actorId) {
      throw new ForbiddenError(
        'Only booking participants can cancel this booking'
      );
    }

    assertBookingTransition(booking.status, ['Booked'], 'cancel');

    const refund = calculateCancellationRefund(
      booking.credits_locked,
      new Date(booking.scheduled_at),
      new Date()
    );

    await walletService.refundEscrowToLearner(
      booking.learner_id,
      refund.refundAmount,
      booking.id,
      booking.credits_locked
    );

    // Reopen freed slot
    const slot = demoStore.slots.get(booking.slot_id);
    if (slot) {
      slot.is_booked = false;
    }

    booking.status = 'Cancelled';

    const otherUserId =
      actorId === booking.learner_id ? booking.mentor_id : booking.learner_id;
    const nowIso = new Date().toISOString();

    demoStore.notifications.unshift(
      {
        id: demoStore.nextId('notif'),
        user_id: booking.learner_id,
        title: 'Booking Cancelled',
        message: `Cancelled (${refund.refundPercentage}% refund: ${refund.refundAmount} CR returned).`,
        type: 'BOOKING_CANCELLED',
        is_read: false,
        created_at: nowIso,
      },
      {
        id: demoStore.nextId('notif'),
        user_id: otherUserId,
        title: 'Session Cancelled',
        message: 'A scheduled session was cancelled and the time slot reopened.',
        type: 'BOOKING_CANCELLED',
        is_read: false,
        created_at: nowIso,
      }
    );

    demoStore.persist();
    return {
      booking: { ...booking },
      refund,
    };
  }

  private getBookingOrThrow(bookingId: string): Booking {
    const booking = demoStore.bookings.get(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    return booking;
  }
}

export const bookingService = new BookingService();
