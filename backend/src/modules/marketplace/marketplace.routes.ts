import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.ts';
import { marketplaceService } from './marketplace.service.ts';

export const marketplaceRouter = Router();

const listOffersQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  maxCredits: z.coerce.number().int().positive().optional(),
  q: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
});

marketplaceRouter.get(
  '/',
  validateRequest({ query: listOffersQuerySchema }),
  async (req, res, next) => {
    try {
      const { category, maxCredits, q, search } = req.query as z.infer<
        typeof listOffersQuerySchema
      >;
      const offers = await marketplaceService.listActiveOffers({
        category,
        maxCredits,
        search: search ?? q,
      });
      res.json({ offers });
    } catch (err) {
      next(err);
    }
  }
);
