import { getSupabaseAdmin } from '../../database/supabase.ts';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.ts';
import type { Booking, Review } from '../../utils/types.ts';

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  comment?: string;
}

export class ReviewsService {
  async createReview(reviewerId: string, input: CreateReviewInput): Promise<Review> {
    const supabase = getSupabaseAdmin();

    const { data: bookingData, error: bookingError } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (bookingError) {
      throw new Error(`Failed to fetch booking: ${bookingError.message}`);
    }
    if (!bookingData) {
      throw new NotFoundError('Booking not found');
    }

    const booking = bookingData as Booking;

    if (booking.learner_id !== reviewerId && booking.mentor_id !== reviewerId) {
      throw new ForbiddenError('Only booking participants can submit a review');
    }

    if (booking.status !== 'COMPLETED') {
      throw new BadRequestError(
        'Reviews can only be submitted after a booking is COMPLETED',
        'BOOKING_NOT_COMPLETED'
      );
    }

    const revieweeId =
      reviewerId === booking.learner_id ? booking.mentor_id : booking.learner_id;

    const { data: existingReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('booking_id', input.bookingId)
      .maybeSingle();

    if (existingReview) {
      throw new ConflictError('A review has already been submitted for this booking');
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        booking_id: input.bookingId,
        reviewer_id: reviewerId,
        reviewee_id: revieweeId,
        rating: input.rating,
        comment: input.comment ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create review: ${error?.message}`);
    }

    await supabase.from('audit_logs').insert({
      actor_id: reviewerId,
      action: 'REVIEW_CREATED',
      entity_type: 'review',
      entity_id: (data as Review).id,
      metadata: { booking_id: input.bookingId, rating: input.rating },
    });

    return data as Review;
  }
}

export const reviewsService = new ReviewsService();
