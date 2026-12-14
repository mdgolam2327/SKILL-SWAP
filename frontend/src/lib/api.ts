import { useAuthStore } from '../stores/useAuthStore.ts';
import { supabase } from './supabase.ts';

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getAccessToken();
  const activeMemberId = useAuthStore.getState().activeMemberId;

  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('X-Demo-User-Id', activeMemberId);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errField = payload?.error;
    const errObj =
      errField && typeof errField === 'object' ? errField : undefined;
    const extractedMessage =
      errObj?.message ??
      (typeof errField === 'string' ? errField : undefined) ??
      (typeof payload?.message === 'string' ? payload.message : undefined) ??
      `Request failed (${response.status})`;

    throw new ApiError(
      extractedMessage,
      response.status,
      errObj?.code ?? 'API_ERROR'
    );
  }

  return payload as T;
}
