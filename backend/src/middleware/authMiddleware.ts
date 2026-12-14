import type { NextFunction, Request, Response } from 'express';
import { demoStore } from '../database/demoStore.ts';
import { getSupabaseAdmin } from '../database/supabase.ts';
import { UnauthorizedError } from '../utils/errors.ts';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Resolves the active user either from the Demo Member Switcher header
 * (`X-Demo-User-Id`) or from a Supabase Bearer JWT.
 */
export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const demoUserId = req.headers['x-demo-user-id'];
    if (typeof demoUserId === 'string' && demoUserId.trim().length > 0) {
      const member = demoStore.profiles.get(demoUserId.trim());
      if (!member) {
        throw new UnauthorizedError(`Unknown demo member: ${demoUserId}`);
      }
      req.user = {
        id: member.id,
        role: 'demo',
      };
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError(
        'Missing X-Demo-User-Id or Authorization Bearer header'
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('Missing bearer token');
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedError('Invalid or expired authentication token');
    }

    req.user = {
      id: data.user.id,
      email: data.user.email,
      role: data.user.role,
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Authentication verification failed'));
  }
}
