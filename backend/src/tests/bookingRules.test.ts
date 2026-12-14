import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { demoStore, STARTING_DEMO_CREDITS } from '../database/demoStore.ts';
import { bookingService } from '../modules/booking/booking.service.ts';
import { reviewsService } from '../modules/reviews/reviews.service.ts';
import {
  assertCompletionAllowed,
  calculateCancellationRefund,
  validateBookingCreation,
} from '../rules/bookingRules.ts';
import { applyXpAward, calculateLevelFromXp } from '../rules/xpRules.ts';
import { BadRequestError } from '../utils/errors.ts';

describe('Booking Rules Engine (5 Validation Blocks & 2-Hour Rule)', () => {
  const now = new Date('2026-12-14T10:00:00.000Z');
  const futureSlot = {
    id: 'slot-1',
    start_time: '2026-12-15T10:00:00.000Z',
    end_time: '2026-12-15T11:00:00.000Z',
    is_booked: false,
  };

  it('Block 5: rejects self-booking when learner is the offer mentor', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'user-1',
          offer: { id: 'offer-1', mentor_id: 'user-1', credit_cost: 3, is_active: true },
          slot: futureSlot,
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'SELF_BOOKING_NOT_ALLOWED'
    );
  });

  it('Block 2a: rejects booking when slot is already taken', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 3, is_active: true },
          slot: { ...futureSlot, is_booked: true },
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'SLOT_ALREADY_BOOKED'
    );
  });

  it('Block 2b: rejects booking when slot start_time is in the past', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 3, is_active: true },
          slot: {
            id: 'slot-past',
            start_time: '2026-12-14T09:59:00.000Z',
            end_time: '2026-12-14T10:59:00.000Z',
            is_booked: false,
          },
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'SLOT_IN_PAST'
    );
  });

  it('Block 1: rejects booking when learner has insufficient credits', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 5, is_active: true },
          slot: futureSlot,
          learnerWallet: { available_credits: 4 },
          learnerActiveBookings: [],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'INSUFFICIENT_CREDITS'
    );
  });

  it('Block 3: rejects booking when learner already has 3 active Booked sessions', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 2, is_active: true },
          slot: futureSlot,
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [
            {
              id: 'b1',
              offer_id: 'offer-2',
              status: 'Booked',
              scheduled_at: '2026-12-16T08:00:00.000Z',
              end_at: '2026-12-16T09:00:00.000Z',
            },
            {
              id: 'b2',
              offer_id: 'offer-3',
              status: 'Booked',
              scheduled_at: '2026-12-17T08:00:00.000Z',
              end_at: '2026-12-17T09:00:00.000Z',
            },
            {
              id: 'b3',
              offer_id: 'offer-4',
              status: 'Booked',
              scheduled_at: '2026-12-18T08:00:00.000Z',
              end_at: '2026-12-18T09:00:00.000Z',
            },
          ],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'MAX_ACTIVE_BOOKINGS_REACHED'
    );
  });

  it('rejects double-booking the same offer while an active booking exists', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 2, is_active: true },
          slot: futureSlot,
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [
            {
              id: 'b-same-offer',
              offer_id: 'offer-1',
              status: 'Booked',
              scheduled_at: '2026-12-17T08:00:00.000Z',
              end_at: '2026-12-17T09:00:00.000Z',
            },
          ],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'DOUBLE_BOOKING_SAME_OFFER'
    );
  });

  it('Block 4: rejects booking when time window overlaps an existing Booked session', () => {
    assert.throws(
      () =>
        validateBookingCreation({
          learnerId: 'learner-1',
          offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 2, is_active: true },
          slot: futureSlot,
          learnerWallet: { available_credits: 10 },
          learnerActiveBookings: [
            {
              id: 'b-overlap',
              offer_id: 'offer-2',
              status: 'Booked',
              scheduled_at: '2026-12-15T10:30:00.000Z',
              end_at: '2026-12-15T11:30:00.000Z',
            },
          ],
          now,
        }),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'TIME_WINDOW_OVERLAP'
    );
  });

  it('passes validation when all 5 booking rules are satisfied', () => {
    assert.doesNotThrow(() =>
      validateBookingCreation({
        learnerId: 'learner-1',
        offer: { id: 'offer-1', mentor_id: 'mentor-1', credit_cost: 5, is_active: true },
        slot: futureSlot,
        learnerWallet: { available_credits: 10 },
        learnerActiveBookings: [
          {
            id: 'b-non-overlap',
            offer_id: 'offer-2',
            status: 'Booked',
            scheduled_at: '2026-12-15T11:00:00.000Z',
            end_at: '2026-12-15T12:00:00.000Z',
          },
        ],
        now,
      })
    );
  });

  it('2-Hour Cancellation Rule: 100% refund when > 2h before start, 50% rounded down when <= 2h', () => {
    const start = new Date('2026-12-15T12:00:00.000Z');

    // > 2 hours before (2h 01m) -> 100% refund
    const fullRefund = calculateCancellationRefund(
      3,
      start,
      new Date('2026-12-15T09:59:00.000Z')
    );
    assert.equal(fullRefund.refundPercentage, 100);
    assert.equal(fullRefund.refundAmount, 3);
    assert.equal(fullRefund.penaltyAmount, 0);

    // Exactly 2 hours before (<= 2h) -> 50% rounded down (3 -> 1)
    const boundaryHalfRefund = calculateCancellationRefund(
      3,
      start,
      new Date('2026-12-15T10:00:00.000Z')
    );
    assert.equal(boundaryHalfRefund.refundPercentage, 50);
    assert.equal(boundaryHalfRefund.refundAmount, 1);
    assert.equal(boundaryHalfRefund.penaltyAmount, 2);
  });

  it('Mentor Completion Time Lock: blocks completion before end_at or if Cancelled', () => {
    const endAt = new Date('2026-12-15T13:00:00.000Z');

    assert.throws(
      () =>
        assertCompletionAllowed(
          'Booked',
          endAt,
          new Date('2026-12-15T12:59:59.000Z')
        ),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'SESSION_NOT_ENDED_YET'
    );

    assert.throws(
      () =>
        assertCompletionAllowed(
          'Cancelled',
          endAt,
          new Date('2026-12-15T13:05:00.000Z')
        ),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'INVALID_BOOKING_STATE'
    );

    assert.doesNotThrow(() =>
      assertCompletionAllowed(
        'Booked',
        endAt,
        new Date('2026-12-15T13:00:00.000Z')
      )
    );
  });
});

describe('DemoStore Seed & Lifecycle Rules', () => {
  it('seeds 5 demo members with 10 starting credits and >= 12 valid offers', () => {
    demoStore.reset();
    assert.equal(STARTING_DEMO_CREDITS, 10);
    assert.equal(demoStore.profiles.size, 5);

    for (const wallet of demoStore.wallets.values()) {
      assert.equal(wallet.available_credits, 10);
      assert.equal(wallet.escrow_credits, 0);
    }

    const offers = demoStore.listOffersWithSlots();
    assert.ok(offers.length >= 12);
    for (const offer of offers) {
      assert.ok(offer.duration_minutes === 30 || offer.duration_minutes === 60);
      assert.ok(offer.credit_cost >= 1 && offer.credit_cost <= 5);
      assert.ok(['Beginner', 'Intermediate', 'Advanced'].includes(offer.level));
      assert.ok((offer.time_slots?.length ?? 0) >= 2);
    }
  });

  it('reopens slot on cancel and allows single rating after completion', async () => {
    demoStore.reset();
    const offer = demoStore.offers.get('offer-01')!;
    const slot = (demoStore.getOfferWithSlots('offer-01')!.time_slots ?? [])[0];

    // Aria books Kael's offer (3 credits)
    const booking = await bookingService.createBooking('demo-aria', {
      offerId: offer.id,
      slotId: slot.id,
    });
    assert.equal(demoStore.wallets.get('demo-aria')?.available_credits, 7);
    assert.equal(demoStore.slots.get(slot.id)?.is_booked, true);

    // Cancel and verify slot reopens
    const cancelled = await bookingService.cancelBooking(booking.id, 'demo-aria');
    assert.equal(cancelled.booking.status, 'Cancelled');
    assert.equal(demoStore.slots.get(slot.id)?.is_booked, false);

    // Re-book, verify completion blocked before end_at, then pass end_at, complete, and submit single rating
    const rebooked = await bookingService.createBooking('demo-aria', {
      offerId: offer.id,
      slotId: slot.id,
    });
    await assert.rejects(
      () => bookingService.completeBooking(rebooked.id, offer.mentor_id),
      (err: unknown) =>
        err instanceof BadRequestError && err.code === 'SESSION_NOT_ENDED_YET'
    );

    const storedBooking = demoStore.bookings.get(rebooked.id)!;
    storedBooking.scheduled_at = new Date(Date.now() - 120_000).toISOString();
    storedBooking.end_at = new Date(Date.now() - 60_000).toISOString();

    await bookingService.completeBooking(rebooked.id, offer.mentor_id);
    assert.equal(demoStore.bookings.get(rebooked.id)?.status, 'Completed');
    assert.equal(
      demoStore.wallets.get(offer.mentor_id)?.available_credits,
      10 + offer.credit_cost
    );

    const reviewRes = await reviewsService.createReview('demo-aria', {
      bookingId: rebooked.id,
      rating: 5,
      comment: 'Crystal clear explanation!',
    });
    assert.equal(reviewRes.averageRating, 5);
    assert.equal(demoStore.offers.get(offer.id)?.average_rating, 5);

    // Duplicate rating must fail
    await assert.rejects(() =>
      reviewsService.createReview('demo-aria', {
        bookingId: rebooked.id,
        rating: 4,
      })
    );
  });
});

describe('XP & Level Rules', () => {
  it('computes levels and level-up transitions accurately', () => {
    assert.equal(calculateLevelFromXp(0), 1);
    assert.equal(calculateLevelFromXp(99), 1);
    assert.equal(calculateLevelFromXp(100), 2);

    const award = applyXpAward(80, 50);
    assert.equal(award.previousLevel, 1);
    assert.equal(award.newXp, 130);
    assert.equal(award.newLevel, 2);
    assert.equal(award.leveledUp, true);
  });
});
