import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.ts';
import { marketplaceService } from './marketplace.service.ts';

export const marketplaceRouter = Router();

const listOffersQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  maxCredits: z.coerce.number().int().min(1).max(5).optional(),
  q: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
  sort: z
    .enum(['newest', 'credit_asc', 'credit_desc', 'rating_desc'])
    .optional(),
});

marketplaceRouter.get(
  '/',
  validateRequest({ query: listOffersQuerySchema }),
  async (req, res, next) => {
    try {
      const { category, level, maxCredits, q, search, sort } = (req.validatedQuery ??
        req.query) as z.infer<typeof listOffersQuerySchema>;

      const offers = await marketplaceService.listActiveOffers({
        category,
        level,
        maxCredits,
        search: search ?? q,
        sort,
      });
      res.json({ offers });
    } catch (err) {
      next(err);
    }
  }
);
