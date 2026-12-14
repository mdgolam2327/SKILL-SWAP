import { Router } from 'express';
import { authMiddleware } from '../../middleware/authMiddleware.ts';
import { walletService } from './wallet.service.ts';

export const walletRouter = Router();

walletRouter.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const result = await walletService.getWalletWithLedger(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
