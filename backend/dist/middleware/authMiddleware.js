import { getSupabaseAdmin } from "../database/supabase.js";
import { UnauthorizedError } from "../utils/errors.js";
/**
 * Verifies the Supabase JWT from the Authorization Bearer header,
 * attaches req.user, and rejects unauthorized requests.
 */
export async function authMiddleware(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new UnauthorizedError('Missing or malformed Authorization header');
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
    }
    catch (err) {
        if (err instanceof UnauthorizedError) {
            next(err);
            return;
        }
        next(new UnauthorizedError('Authentication verification failed'));
    }
}
