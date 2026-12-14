import { ZodError } from 'zod';
import { AppError } from "../utils/errors.js";
/**
 * Centralized Express error handler that formats AppError, ZodError,
 * and unexpected runtime errors into consistent JSON responses.
 */
export function errorHandler(err, _req, res, _next) {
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
        res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                ...(err.details !== undefined ? { details: err.details } : {}),
            },
        });
        return;
    }
    console.error('Unhandled error:', err);
    res.status(500).json({
        error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'An unexpected error occurred',
        },
    });
}
