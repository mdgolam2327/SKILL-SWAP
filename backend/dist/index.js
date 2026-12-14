import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { rateLimiter } from "./middleware/rateLimiter.js";
import { aiRouter } from "./modules/ai/aiRoutes.js";
import { bookingRouter } from "./modules/booking/booking.routes.js";
import { marketplaceRouter } from "./modules/marketplace/marketplace.routes.js";
import { mentorRouter } from "./modules/mentor/mentor.routes.js";
import { reviewsRouter } from "./modules/reviews/reviews.routes.js";
import { walletRouter } from "./modules/wallet/wallet.routes.js";
const app = express();
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json());
app.use('/api', rateLimiter);
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'skillswap-backend' });
});
app.use('/api/offers', marketplaceRouter);
app.use('/api/offers', mentorRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/ai', aiRouter);
app.use(errorHandler);
if (env.NODE_ENV !== 'test') {
    app.listen(env.PORT, () => {
        console.log(`SkillSwap backend listening on port ${env.PORT}`);
    });
}
export { app };
