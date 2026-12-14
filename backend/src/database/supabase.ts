import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.ts';

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the Supabase admin client using the Service Role key.
 * All backend mutations use this client so RLS-protected tables remain
 * inaccessible to direct client-side writes.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables'
    );
  }

  if (env.SUPABASE_URL.includes('<') || env.SUPABASE_URL.includes('>')) {
    throw new Error(
      'SUPABASE_URL contains placeholder angle brackets (<...>); replace with your actual project URL'
    );
  }

  cachedClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedClient;
}
