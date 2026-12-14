import { getSupabaseAdmin } from "../../database/supabase.js";
import { assertBookingTransition, calculateCancellationRefund, validateBookingCreation, } from "../../rules/bookingRules.js";
import { ForbiddenError, NotFoundError, } from "../../utils/errors.js";
import { walletService } from "../wallet/wallet.service.js";
export class BookingService {
    async createBooking(learnerId, input) {
        const supabase = getSupabaseAdmin();
        const { data: offerData, error: offerError } = await supabase
            .from('skill_offers')
            .select('*')
            .eq('id', input.offerId)
            .maybeSingle();
        if (offerError)
            throw new Error(`Failed to fetch offer: ${offerError.message}`);
        if (!offerData)
            throw new NotFoundError('Skill offer not found');
        const offer = offerData;
        const { data: walletData, error: walletError } = await supabase
            .from('wallets')
            .select('*')
            .eq('user_id', learnerId)
            .maybeSingle();
        if (walletError)
            throw new Error(`Failed to fetch wallet: ${walletError.message}`);
        if (!walletData)
            throw new NotFoundError('Learner wallet not found');
        const wallet = walletData;
        validateBookingCreation({
            learnerId,
            offer,
            learnerWallet: wallet,
            scheduledAt: new Date(input.scheduledAt),
        });
        const { data: bookingData, error: insertError } = await supabase
            .from('bookings')
            .insert({
            offer_id: offer.id,
            learner_id: learnerId,
            mentor_id: offer.mentor_id,
            scheduled_at: input.scheduledAt,
            status: 'PENDING',
            credits_locked: offer.credit_cost,
            meeting_link: input.meetingLink ?? null,
        })
            .select('*')
            .single();
        if (insertError || !bookingData) {
            throw new Error(`Failed to create booking: ${insertError?.message}`);
        }
        const booking = bookingData;
        try {
            await walletService.lockCreditsInEscrow(learnerId, offer.credit_cost, booking.id);
        }
        catch (escrowError) {
            // Compensating cleanup if escrow lock fails
            await supabase.from('bookings').delete().eq('id', booking.id);
            throw escrowError;
        }
        await supabase.from('notifications').insert({
            user_id: offer.mentor_id,
            title: 'New Booking Request',
            message: `You have a new session booking for "${offer.title}".`,
            type: 'BOOKING_CREATED',
        });
        return booking;
    }
    async confirmBooking(bookingId, mentorId) {
        const supabase = getSupabaseAdmin();
        const booking = await this.getBookingOrThrow(bookingId);
        if (booking.mentor_id !== mentorId) {
            throw new ForbiddenError('Only the mentor can confirm this booking');
        }
        assertBookingTransition(booking.status, ['PENDING'], 'confirm');
        const { data, error } = await supabase
            .from('bookings')
            .update({ status: 'CONFIRMED' })
            .eq('id', bookingId)
            .select('*')
            .single();
        if (error || !data) {
            throw new Error(`Failed to confirm booking: ${error?.message}`);
        }
        await supabase.from('audit_logs').insert({
            actor_id: mentorId,
            action: 'BOOKING_CONFIRMED',
            entity_type: 'booking',
            entity_id: bookingId,
            metadata: { learner_id: booking.learner_id },
        });
        await supabase.from('notifications').insert({
            user_id: booking.learner_id,
            title: 'Booking Confirmed',
            message: 'Your mentor has confirmed your upcoming session.',
            type: 'BOOKING_CONFIRMED',
        });
        return data;
    }
    async completeBooking(bookingId, actorId) {
        const supabase = getSupabaseAdmin();
        const booking = await this.getBookingOrThrow(bookingId);
        if (booking.mentor_id !== actorId && booking.learner_id !== actorId) {
            throw new ForbiddenError('Only booking participants can complete this session');
        }
        assertBookingTransition(booking.status, ['CONFIRMED'], 'complete');
        const releaseResult = await walletService.releaseEscrowToMentor(booking.learner_id, booking.mentor_id, booking.credits_locked, booking.id);
        const { data, error } = await supabase
            .from('bookings')
            .update({ status: 'COMPLETED' })
            .eq('id', bookingId)
            .select('*')
            .single();
        if (error || !data) {
            throw new Error(`Failed to complete booking: ${error?.message}`);
        }
        await supabase.from('notifications').insert([
            {
                user_id: booking.learner_id,
                title: 'Session Completed — XP Earned!',
                message: `Session completed! You earned +${releaseResult.learnerXpAwarded} XP.`,
                type: 'SESSION_COMPLETED',
            },
            {
                user_id: booking.mentor_id,
                title: 'Session Completed — Credits & XP Earned!',
                message: `You earned ${booking.credits_locked} credits and +${releaseResult.mentorXpAwarded} XP!`,
                type: 'SESSION_COMPLETED',
            },
        ]);
        return {
            booking: data,
            release: releaseResult,
        };
    }
    async cancelBooking(bookingId, actorId) {
        const supabase = getSupabaseAdmin();
        const booking = await this.getBookingOrThrow(bookingId);
        if (booking.learner_id !== actorId && booking.mentor_id !== actorId) {
            throw new ForbiddenError('Only booking participants can cancel this booking');
        }
        assertBookingTransition(booking.status, ['PENDING', 'CONFIRMED'], 'cancel');
        const refund = calculateCancellationRefund(booking.credits_locked, new Date(booking.scheduled_at), new Date());
        await walletService.refundEscrowToLearner(booking.learner_id, refund.refundAmount, booking.id, booking.credits_locked);
        const nextStatus = refund.refundAmount > 0 ? 'REFUNDED' : 'CANCELLED';
        const { data, error } = await supabase
            .from('bookings')
            .update({ status: nextStatus })
            .eq('id', bookingId)
            .select('*')
            .single();
        if (error || !data) {
            throw new Error(`Failed to cancel booking: ${error?.message}`);
        }
        const otherUserId = actorId === booking.learner_id ? booking.mentor_id : booking.learner_id;
        await supabase.from('notifications').insert([
            {
                user_id: booking.learner_id,
                title: 'Booking Cancelled',
                message: `Booking cancelled (${refund.refundPercentage}% refund: ${refund.refundAmount} credits).`,
                type: 'BOOKING_CANCELLED',
            },
            {
                user_id: otherUserId,
                title: 'Booking Cancelled',
                message: 'A scheduled session was cancelled.',
                type: 'BOOKING_CANCELLED',
            },
        ]);
        return {
            booking: data,
            refund,
        };
    }
    async getBookingOrThrow(bookingId) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
            .from('bookings')
            .select('*')
            .eq('id', bookingId)
            .maybeSingle();
        if (error)
            throw new Error(`Failed to fetch booking: ${error.message}`);
        if (!data)
            throw new NotFoundError('Booking not found');
        return data;
    }
}
export const bookingService = new BookingService();
