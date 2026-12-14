import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';

/**
 * Centralized Express error handler that formats AppError, ZodError,
 * and unexpected runtime errors into consistent JSON responses.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: err.flatten(),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      console.error(
        `[${req.method} ${req.originalUrl}] ${err.code}: ${err.message}`,
        err.details ?? ''
      );
    }
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  const message =
    err instanceof Error ? err.message : 'An unexpected error occurred';
  console.error(`[${req.method} ${req.originalUrl}] Unhandled error:`, err);

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected error occurred'
          : message,
    },
  });
}
