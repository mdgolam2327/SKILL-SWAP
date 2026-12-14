import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';

export interface RateLimiterOptions {
  windowMs?: number;
  maxRequests?: number;
  keyPrefix?: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * Creates a lightweight in-memory rate limiter middleware to protect
 * API endpoints against bursts and abuse.
 */
export function createRateLimiter(options: RateLimiterOptions = {}) {
  const windowMs = options.windowMs ?? 60_000;
  const maxRequests = options.maxRequests ?? 100;
  const keyPrefix = options.keyPrefix ?? 'global';
  const buckets = new Map<string, RateLimitBucket>();

  // Periodic cleanup of expired buckets to prevent unbounded memory growth
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, windowMs);
  cleanupInterval.unref?.();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const clientIdentity = req.user?.id ?? req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const key = `${keyPrefix}:${clientIdentity}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, maxRequests - bucket.count);
    const resetSeconds = Math.ceil((bucket.resetAt - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetSeconds));

    if (bucket.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      next(new AppError('Too many requests, please try again later', 429, 'RATE_LIMITED'));
      return;
    }

    next();
  };
}

export const rateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  keyPrefix: 'api',
});
