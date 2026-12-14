import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { validateRequest } from '../../middleware/validate.ts';
import { reviewsService } from './reviews.service.ts';

export const reviewsRouter = Router();

const createReviewBodySchema = z.object({
  bookingId: z.string().trim().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

reviewsRouter.post(
  '/',
  authMiddleware,
  validateRequest({ body: createReviewBodySchema }),
  async (req, res, next) => {
    try {
      const result = await reviewsService.createReview(req.user!.id, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);
