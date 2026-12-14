import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertBookingTransition, calculateCancellationRefund, validateBookingCreation, } from "../rules/bookingRules.js";
import { applyXpAward, calculateLevelFromXp } from "../rules/xpRules.js";
import { BadRequestError } from "../utils/errors.js";
describe('Booking Rules Engine', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    const futureDate = new Date('2026-12-16T10:00:00.000Z');
    it('rejects self-booking when learner is the offer mentor', () => {
        assert.throws(() => validateBookingCreation({
            learnerId: 'user-1',
            offer: {
                id: 'offer-1',
                mentor_id: 'user-1',
                credit_cost: 50,
                is_active: true,
            },
            learnerWallet: { available_credits: 100 },
            scheduledAt: futureDate,
            now,
        }), (err) => err instanceof BadRequestError && err.code === 'SELF_BOOKING_NOT_ALLOWED');
    });
    it('rejects booking an inactive offer', () => {
        assert.throws(() => validateBookingCreation({
            learnerId: 'learner-1',
            offer: {
                id: 'offer-1',
                mentor_id: 'mentor-1',
                credit_cost: 50,
                is_active: false,
            },
            learnerWallet: { available_credits: 100 },
            scheduledAt: futureDate,
            now,
        }), (err) => err instanceof BadRequestError && err.code === 'OFFER_INACTIVE');
    });
    it('rejects booking when learner has insufficient available credits', () => {
        assert.throws(() => validateBookingCreation({
            learnerId: 'learner-1',
            offer: {
                id: 'offer-1',
                mentor_id: 'mentor-1',
                credit_cost: 80,
                is_active: true,
            },
            learnerWallet: { available_credits: 79 },
            scheduledAt: futureDate,
            now,
        }), (err) => err instanceof BadRequestError && err.code === 'INSUFFICIENT_CREDITS');
    });
    it('rejects booking when scheduled time is not in the future', () => {
        assert.throws(() => validateBookingCreation({
            learnerId: 'learner-1',
            offer: {
                id: 'offer-1',
                mentor_id: 'mentor-1',
                credit_cost: 50,
                is_active: true,
            },
            learnerWallet: { available_credits: 100 },
            scheduledAt: new Date('2026-12-14T09:59:59.000Z'),
            now,
        }), (err) => err instanceof BadRequestError && err.code === 'INVALID_SCHEDULED_TIME');
    });
    it('passes validation when all booking rules are satisfied', () => {
        assert.doesNotThrow(() => validateBookingCreation({
            learnerId: 'learner-1',
            offer: {
                id: 'offer-1',
                mentor_id: 'mentor-1',
                credit_cost: 100,
                is_active: true,
            },
            learnerWallet: { available_credits: 100 },
            scheduledAt: futureDate,
            now,
        }));
    });
    it('calculates 100% refund when cancelled more than 24 hours before session', () => {
        const scheduledAt = new Date('2026-12-16T12:00:00.000Z');
        const cancelledAt = new Date('2026-12-15T11:00:00.000Z'); // 25 hours before
        const result = calculateCancellationRefund(100, scheduledAt, cancelledAt);
        assert.equal(result.refundPercentage, 100);
        assert.equal(result.refundAmount, 100);
        assert.equal(result.penaltyAmount, 0);
    });
    it('calculates 50% refund when cancelled less than 24 hours before session', () => {
        const scheduledAt = new Date('2026-12-16T12:00:00.000Z');
        const cancelledAt = new Date('2026-12-16T00:00:00.000Z'); // 12 hours before
        const result = calculateCancellationRefund(75, scheduledAt, cancelledAt);
        assert.equal(result.refundPercentage, 50);
        assert.equal(result.refundAmount, 37);
        assert.equal(result.penaltyAmount, 38);
    });
    it('enforces valid booking status transitions', () => {
        assert.doesNotThrow(() => assertBookingTransition('PENDING', ['PENDING'], 'confirm'));
        assert.throws(() => assertBookingTransition('COMPLETED', ['PENDING', 'CONFIRMED'], 'cancel'), (err) => err instanceof BadRequestError && err.code === 'INVALID_BOOKING_STATE');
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
