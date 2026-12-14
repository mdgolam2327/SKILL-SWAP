import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { validateRequest } from '../../middleware/validate.ts';
import { mentorService } from './mentor.service.ts';

export const mentorRouter = Router();

const offerIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

const createOfferBodySchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  category: z.string().trim().min(2).max(60),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Beginner'),
  creditCost: z.number().int().min(1).max(5),
  durationMinutes: z.union([z.literal(30), z.literal(60)]),
  availabilityTags: z.array(z.string().trim().min(1)).optional(),
  slotStartTimes: z.array(z.string().datetime()).optional(),
  isActive: z.boolean().optional(),
});

const updateOfferBodySchema = createOfferBodySchema
  .omit({ slotStartTimes: true })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

mentorRouter.get('/mine', authMiddleware, async (req, res, next) => {
  try {
    const offers = await mentorService.listMentorOffers(req.user!.id);
    res.json({ offers });
  } catch (err) {
    next(err);
  }
});

mentorRouter.post(
  '/',
  authMiddleware,
  validateRequest({ body: createOfferBodySchema }),
  async (req, res, next) => {
    try {
      const offer = await mentorService.createOffer(req.user!.id, req.body);
      res.status(201).json({ offer });
    } catch (err) {
      next(err);
    }
  }
);

mentorRouter.patch(
  '/:id',
  authMiddleware,
  validateRequest({ params: offerIdParamsSchema, body: updateOfferBodySchema }),
  async (req, res, next) => {
    try {
      const offer = await mentorService.updateOffer(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.json({ offer });
    } catch (err) {
      next(err);
    }
  }
);
