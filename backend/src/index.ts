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

const allowedOrigins = new Set<string>(
  [
    'http://localhost:5173',
    'https://skill-swap-beta-jade.vercel.app',
    ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : []),
    ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : []),
  ]
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

const vercelPreviewRegex = /^https:\/\/([a-zA-Z0-9-]+\.)+vercel\.app$/;

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(normalized) || vercelPreviewRegex.test(normalized)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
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
