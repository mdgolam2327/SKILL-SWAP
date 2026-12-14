import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { validateRequest } from '../../middleware/validate.ts';
import { bookingService } from './booking.service.ts';

export const bookingRouter = Router();

const bookingIdParamsSchema = z.object({
  id: z.string().uuid(),
});

const createBookingBodySchema = z.object({
  offerId: z.string().uuid(),
  scheduledAt: z.string().datetime(),
  meetingLink: z.string().url().optional(),
});

bookingRouter.post(
  '/',
  authMiddleware,
  validateRequest({ body: createBookingBodySchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.createBooking(req.user!.id, req.body);
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.patch(
  '/:id/confirm',
  authMiddleware,
  validateRequest({ params: bookingIdParamsSchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.confirmBooking(
        req.params.id as string,
        req.user!.id
      );
      res.json({ booking });
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.patch(
  '/:id/complete',
  authMiddleware,
  validateRequest({ params: bookingIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await bookingService.completeBooking(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.patch(
  '/:id/cancel',
  authMiddleware,
  validateRequest({ params: bookingIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await bookingService.cancelBooking(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);
