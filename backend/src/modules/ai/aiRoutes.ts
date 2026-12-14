import { Router } from 'express';
import { z } from 'zod';
import { aiConfig } from '../../config/aiConfig.ts';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { createRateLimiter } from '../../middleware/rateLimiter.ts';
import { validateRequest } from '../../middleware/validate.ts';
import { aiService } from './aiService.ts';

export const aiRouter = Router();

const aiUserRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: aiConfig.maxRequestsPerHourPerUser,
  keyPrefix: 'ai-user',
});

const mentorMatchSchema = z.object({
  goal: z.string().trim().min(3).max(600),
});

const generateOfferSchema = z.object({
  notes: z.string().trim().min(5).max(1000),
});

const naturalSearchSchema = z.object({
  query: z.string().trim().min(2).max(400),
});

aiRouter.use(authMiddleware, aiUserRateLimiter);

aiRouter.post(
  '/mentor-match',
  validateRequest({ body: mentorMatchSchema }),
  async (req, res, next) => {
    try {
      const result = await aiService.matchMentors(req.user!.id, req.body.goal);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.post(
  '/generate-offer',
  validateRequest({ body: generateOfferSchema }),
  async (req, res, next) => {
    try {
      const result = await aiService.generateOfferDraft(
        req.user!.id,
        req.body.notes
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.post(
  '/natural-search',
  validateRequest({ body: naturalSearchSchema }),
  async (req, res, next) => {
    try {
      const result = await aiService.naturalSearch(
        req.user!.id,
        req.body.query
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);
