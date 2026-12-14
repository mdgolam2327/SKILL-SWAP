import { demoStore } from '../../database/demoStore.ts';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.ts';
import type { Review } from '../../utils/types.ts';

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  comment?: string;
}

export class ReviewsService {
  async createReview(
    reviewerId: string,
    input: CreateReviewInput
  ): Promise<{ review: Review; averageRating: number; ratingCount: number }> {
    const booking = demoStore.bookings.get(input.bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.learner_id !== reviewerId) {
      throw new ForbiddenError(
        'Only the learner of a completed session can submit a rating'
      );
    }

    if (booking.status !== 'Completed') {
      throw new BadRequestError(
        'Ratings can only be submitted after a session is Completed',
        'BOOKING_NOT_COMPLETED'
      );
    }

    const existing = Array.from(demoStore.reviews.values()).find(
      (r) => r.booking_id === input.bookingId
    );
    if (existing) {
      throw new ConflictError('You have already rated this completed session');
    }

    const review: Review = {
      id: demoStore.nextId('rev'),
      booking_id: input.bookingId,
      offer_id: booking.offer_id,
      reviewer_id: reviewerId,
      reviewee_id: booking.mentor_id,
      rating: input.rating,
      comment: input.comment ?? null,
      created_at: new Date().toISOString(),
    };

    demoStore.reviews.set(review.id, review);
    booking.has_review = true;

    // Dynamically recalculate offer's average_rating
    const offerReviews = Array.from(demoStore.reviews.values()).filter(
      (r) => r.offer_id === booking.offer_id
    );
    const total = offerReviews.reduce((sum, r) => sum + r.rating, 0);
    const ratingCount = offerReviews.length;
    const averageRating = Number((total / ratingCount).toFixed(2));

    const offer = demoStore.offers.get(booking.offer_id);
    if (offer) {
      offer.average_rating = averageRating;
      offer.rating_count = ratingCount;
    }

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: reviewerId,
      action: 'REVIEW_CREATED',
      entity_type: 'review',
      entity_id: review.id,
      metadata: {
        booking_id: input.bookingId,
        offer_id: booking.offer_id,
        rating: input.rating,
        average_rating: averageRating,
      },
      created_at: new Date().toISOString(),
    });

    demoStore.persist();
    return { review, averageRating, ratingCount };
  }
}

export const reviewsService = new ReviewsService();
