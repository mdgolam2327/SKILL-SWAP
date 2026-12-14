import { Router } from 'express';
import { authMiddleware } from "../../middleware/authMiddleware.js";
import { walletService } from "./wallet.service.js";
export const walletRouter = Router();
walletRouter.get('/me', authMiddleware, async (req, res, next) => {
    try {
        const result = await walletService.getWalletWithLedger(req.user.id);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
