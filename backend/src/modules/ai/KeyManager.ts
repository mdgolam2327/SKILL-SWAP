import {
  ACTIVE_AI_PROVIDERS,
  aiConfig,
  type AIProvider,
} from '../../config/aiConfig.ts';
import { AppError } from '../../utils/errors.ts';

export type KeyHealthState =
  | 'HEALTHY'
  | 'RATE_LIMITED'
  | 'EXHAUSTED'
  | 'CIRCUIT_OPEN';

export interface ManagedKeyRecord {
  id: string;
  provider: AIProvider;
  key: string;
  state: KeyHealthState;
  consecutiveFailures: number;
  cooldownUntil: number;
  lastError?: string;
}

export interface SelectedKey {
  id: string;
  provider: AIProvider;
  key: string;
}

export interface KeyHealthSnapshot {
  id: string;
  provider: AIProvider;
  state: KeyHealthState;
  consecutiveFailures: number;
  cooldownUntil: number;
}

export class ProviderHttpError extends Error {
  public readonly statusCode: number;
  public readonly retryable: boolean;

  constructor(message: string, statusCode: number, retryable = true) {
    super(message);
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export interface KeyManagerOptions {
  pools?: Partial<Record<AIProvider, string[]>>;
  providerOrder?: AIProvider[];
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  circuitFailureThreshold?: number;
  nowFn?: () => number;
}

export class KeyManager {
  private readonly pools = new Map<AIProvider, ManagedKeyRecord[]>();
  private readonly rrIndex = new Map<AIProvider, number>();
  private readonly providerOrder: AIProvider[];
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly circuitFailureThreshold: number;
  private readonly nowFn: () => number;

  constructor(options: KeyManagerOptions = {}) {
    this.providerOrder = options.providerOrder ?? aiConfig.providerOrder;
    this.baseBackoffMs = options.baseBackoffMs ?? 15_000;
    this.maxBackoffMs = options.maxBackoffMs ?? 300_000;
    this.circuitFailureThreshold = options.circuitFailureThreshold ?? 3;
    this.nowFn = options.nowFn ?? (() => Date.now());

    for (const provider of ACTIVE_AI_PROVIDERS) {
      const rawKeys =
        options.pools?.[provider] ?? aiConfig.providers[provider].keys;
      if (rawKeys.length === 0) continue;

      const records: ManagedKeyRecord[] = rawKeys.map((key, idx) => ({
        id: `${provider}#${idx}`,
        provider,
        key,
        state: 'HEALTHY',
        consecutiveFailures: 0,
        cooldownUntil: 0,
      }));
      this.pools.set(provider, records);
      this.rrIndex.set(provider, 0);
    }
  }

  /**
   * Selects the next available healthy key for a provider using Round-Robin.
   * Automatically recovers RATE_LIMITED / CIRCUIT_OPEN keys whose cooldown expired.
   */
  public acquireKey(provider: AIProvider): SelectedKey | null {
    const pool = this.pools.get(provider);
    if (!pool || pool.length === 0) return null;

    const now = this.nowFn();
    const startIdx = this.rrIndex.get(provider) ?? 0;

    for (let offset = 0; offset < pool.length; offset++) {
      const idx = (startIdx + offset) % pool.length;
      const record = pool[idx];

      if (record.state === 'EXHAUSTED') {
        continue;
      }

      if (
        (record.state === 'RATE_LIMITED' || record.state === 'CIRCUIT_OPEN') &&
        now >= record.cooldownUntil
      ) {
        record.state = 'HEALTHY';
        record.cooldownUntil = 0;
      }

      if (record.state === 'HEALTHY') {
        this.rrIndex.set(provider, (idx + 1) % pool.length);
        return { id: record.id, provider: record.provider, key: record.key };
      }
    }

    return null;
  }

  public reportSuccess(provider: AIProvider, keyId: string): void {
    const record = this.findRecord(provider, keyId);
    if (!record) return;

    record.state = 'HEALTHY';
    record.consecutiveFailures = 0;
    record.cooldownUntil = 0;
    record.lastError = undefined;
  }

  public reportFailure(
    provider: AIProvider,
    keyId: string,
    statusCode: number,
    errorMessage?: string
  ): void {
    const record = this.findRecord(provider, keyId);
    if (!record) return;

    const now = this.nowFn();
    record.consecutiveFailures += 1;
    record.lastError = errorMessage;

    if (statusCode === 402 || errorMessage?.toLowerCase().includes('quota exceeded')) {
      record.state = 'EXHAUSTED';
      record.cooldownUntil = Number.MAX_SAFE_INTEGER;
      return;
    }

    const exponent = Math.max(0, record.consecutiveFailures - 1);
    const backoff = Math.min(
      this.maxBackoffMs,
      this.baseBackoffMs * Math.pow(2, exponent)
    );
    record.cooldownUntil = now + backoff;

    if (record.consecutiveFailures >= this.circuitFailureThreshold) {
      record.state = 'CIRCUIT_OPEN';
    } else if (statusCode === 429 || statusCode >= 500) {
      record.state = 'RATE_LIMITED';
    } else {
      record.state = 'RATE_LIMITED';
    }
  }

  /**
   * Executes an AI operation with automatic key rotation within each provider
   * and seamless failover across configured providers (Provider A -> B -> C).
   */
  public async executeWithFailover<T>(
    operation: (selection: SelectedKey) => Promise<T>
  ): Promise<{ result: T; selected: SelectedKey }> {
    let lastError: unknown = null;

    for (const provider of this.providerOrder) {
      const pool = this.pools.get(provider) ?? [];
      if (pool.length === 0) continue;

      for (let attempt = 0; attempt < pool.length; attempt++) {
        const selected = this.acquireKey(provider);
        if (!selected) break;

        try {
          const result = await operation(selected);
          this.reportSuccess(provider, selected.id);
          return { result, selected };
        } catch (err) {
          lastError = err;
          if (err instanceof ProviderHttpError) {
            this.reportFailure(provider, selected.id, err.statusCode, err.message);
            if (!err.retryable) {
              throw err;
            }
          } else {
            const message = err instanceof Error ? err.message : 'Unknown provider error';
            this.reportFailure(provider, selected.id, 500, message);
          }
        }
      }
    }

    throw new AppError(
      lastError instanceof Error
        ? `All AI providers failed or are rate-limited: ${lastError.message}`
        : 'No healthy AI API keys are configured or available',
      503,
      'AI_GATEWAY_UNAVAILABLE'
    );
  }

  /**
   * Returns sanitized health telemetry without ever exposing raw API keys.
   */
  public getPoolHealth(): KeyHealthSnapshot[] {
    const snapshot: KeyHealthSnapshot[] = [];
    for (const pool of this.pools.values()) {
      for (const record of pool) {
        snapshot.push({
          id: record.id,
          provider: record.provider,
          state: record.state,
          consecutiveFailures: record.consecutiveFailures,
          cooldownUntil: record.cooldownUntil,
        });
      }
    }
    return snapshot;
  }

  private findRecord(
    provider: AIProvider,
    keyId: string
  ): ManagedKeyRecord | undefined {
    return this.pools.get(provider)?.find((r) => r.id === keyId);
  }
}

export const keyManager = new KeyManager();
