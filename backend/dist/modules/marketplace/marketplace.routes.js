import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from "../../middleware/validate.js";
import { marketplaceService } from "./marketplace.service.js";
export const marketplaceRouter = Router();
const listOffersQuerySchema = z.object({
    category: z.string().trim().min(1).optional(),
    maxCredits: z.coerce.number().int().positive().optional(),
    q: z.string().trim().min(1).optional(),
    search: z.string().trim().min(1).optional(),
});
marketplaceRouter.get('/', validateRequest({ query: listOffersQuerySchema }), async (req, res, next) => {
    try {
        const { category, maxCredits, q, search } = req.query;
        const offers = await marketplaceService.listActiveOffers({
            category,
            maxCredits,
            search: search ?? q,
        });
        res.json({ offers });
    }
    catch (err) {
        next(err);
    }
});
