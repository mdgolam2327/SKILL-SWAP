import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { rateLimiter } from './middleware/rateLimiter.ts';
import { aiRouter } from './modules/ai/aiRoutes.ts';
import { bookingRouter } from './modules/booking/booking.routes.ts';
import { demoRouter } from './modules/demo/demo.routes.ts';
import { marketplaceRouter } from './modules/marketplace/marketplace.routes.ts';
import { mentorRouter } from './modules/mentor/mentor.routes.ts';
import { reviewsRouter } from './modules/reviews/reviews.routes.ts';
import { walletRouter } from './modules/wallet/wallet.routes.ts';

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json());
app.use('/api', rateLimiter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'skillswap-backend' });
});

app.use('/api/demo', demoRouter);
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
