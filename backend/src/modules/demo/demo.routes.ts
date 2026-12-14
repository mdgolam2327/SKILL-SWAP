import { Router } from 'express';
import { demoStore } from '../../database/demoStore.ts';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { NotFoundError } from '../../utils/errors.ts';

export const demoRouter = Router();

demoRouter.get('/members', (_req, res) => {
  const members = Array.from(demoStore.profiles.values()).map((profile) => {
    const wallet = demoStore.wallets.get(profile.id);
    return {
      profile,
      wallet: wallet ?? {
        user_id: profile.id,
        available_credits: 10,
        escrow_credits: 0,
        updated_at: profile.created_at,
      },
    };
  });
  res.json({ members });
});

demoRouter.post('/reset', (_req, res) => {
  demoStore.reset();
  const members = Array.from(demoStore.profiles.values()).map((profile) => ({
    profile,
    wallet: demoStore.wallets.get(profile.id)!,
  }));
  res.json({
    ok: true,
    message: 'Demo Arena data reset to initial state',
    members,
  });
});

demoRouter.get('/profile/:id', (req, res, next) => {
  try {
    const profile = demoStore.profiles.get(req.params.id);
    if (!profile) {
      throw new NotFoundError('Demo member not found');
    }
    const reviews = Array.from(demoStore.reviews.values())
      .filter((r) => r.reviewee_id === profile.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    res.json({ profile, reviews });
  } catch (err) {
    next(err);
  }
});

demoRouter.get('/notifications', authMiddleware, (req, res) => {
  const notifications = demoStore.notifications
    .filter((n) => n.user_id === req.user!.id)
    .slice(0, 12);
  res.json({ notifications });
});
