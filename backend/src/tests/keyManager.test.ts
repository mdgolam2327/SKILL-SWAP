import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { demoStore } from '../database/demoStore.ts';
import { aiService } from '../modules/ai/aiService.ts';
import { KeyManager, ProviderHttpError } from '../modules/ai/KeyManager.ts';

describe('AI KeyManager & Circuit Breaker', () => {
  it('rotates keys round-robin within a provider pool', () => {
    const km = new KeyManager({
      pools: { gemini: ['g-key-1', 'g-key-2', 'g-key-3'] },
      providerOrder: ['gemini'],
    });

    assert.equal(km.acquireKey('gemini')?.key, 'g-key-1');
    assert.equal(km.acquireKey('gemini')?.key, 'g-key-2');
    assert.equal(km.acquireKey('gemini')?.key, 'g-key-3');
    assert.equal(km.acquireKey('gemini')?.key, 'g-key-1');
  });

  it('immediately fails over from rate-limited Key A to Key B', async () => {
    const km = new KeyManager({
      pools: { gemini: ['g-key-1', 'g-key-2'] },
      providerOrder: ['gemini'],
    });

    const attemptedKeys: string[] = [];
    const { result, selected } = await km.executeWithFailover(async (sel) => {
      attemptedKeys.push(sel.key);
      if (sel.key === 'g-key-1') {
        throw new ProviderHttpError('Rate limited', 429, true);
      }
      return 'ok-from-key-2';
    });

    assert.equal(result, 'ok-from-key-2');
    assert.equal(selected.key, 'g-key-2');
    assert.deepEqual(attemptedKeys, ['g-key-1', 'g-key-2']);

    const health = km.getPoolHealth();
    const key1Health = health.find((h) => h.id === 'gemini#0');
    assert.equal(key1Health?.state, 'RATE_LIMITED');
  });

  it('fails over across providers when primary provider pool is exhausted', async () => {
    const km = new KeyManager({
      pools: {
        gemini: ['g-key-1'],
        openrouter: ['or-key-1'],
      },
      providerOrder: ['gemini', 'openrouter'],
    });

    const { result, selected } = await km.executeWithFailover(async (sel) => {
      if (sel.provider === 'gemini') {
        throw new ProviderHttpError('Server error', 503, true);
      }
      return `served-by-${sel.provider}`;
    });

    assert.equal(result, 'served-by-openrouter');
    assert.equal(selected.provider, 'openrouter');
  });

  it('opens circuit breaker after 3 consecutive failures and recovers after cooldown', () => {
    let fakeNow = 1_000_000;
    const km = new KeyManager({
      pools: { gemini: ['g-key-1'] },
      providerOrder: ['gemini'],
      baseBackoffMs: 10_000,
      circuitFailureThreshold: 3,
      nowFn: () => fakeNow,
    });

    km.reportFailure('gemini', 'gemini#0', 500, 'fail 1');
    assert.equal(km.getPoolHealth()[0].state, 'RATE_LIMITED');

    // Advance past first 10s cooldown and fail again
    fakeNow += 10_000;
    assert.equal(km.acquireKey('gemini')?.id, 'gemini#0');
    km.reportFailure('gemini', 'gemini#0', 500, 'fail 2');
    assert.equal(km.getPoolHealth()[0].state, 'RATE_LIMITED');

    // Advance past second 20s cooldown and fail 3rd time -> CIRCUIT_OPEN
    fakeNow += 20_000;
    assert.equal(km.acquireKey('gemini')?.id, 'gemini#0');
    km.reportFailure('gemini', 'gemini#0', 500, 'fail 3');
    assert.equal(km.getPoolHealth()[0].state, 'CIRCUIT_OPEN');
    assert.equal(km.acquireKey('gemini'), null);

    // Advance past 40s exponential backoff -> recovers to HEALTHY
    fakeNow += 40_000;
    const recovered = km.acquireKey('gemini');
    assert.equal(recovered?.id, 'gemini#0');
    assert.equal(km.getPoolHealth()[0].state, 'HEALTHY');
  });

  it('never exposes raw API keys in health snapshots', () => {
    const secretKey = 'super-secret-live-key-xyz';
    const km = new KeyManager({
      pools: { cloudflare: [secretKey] },
      providerOrder: ['cloudflare'],
    });

    const serialized = JSON.stringify(km.getPoolHealth());
    assert.equal(serialized.includes(secretKey), false);
  });
});

describe('AiService Resilient Fallbacks', () => {
  it('returns top 3 relevant stations from matchMentors even if external AI is unavailable', async () => {
    demoStore.reset();
    const res = await aiService.matchMentors(
      'demo-aria',
      'I want to learn React hooks and TypeScript'
    );
    assert.equal(res.recommendations.length, 3);
    assert.ok(res.recommendations[0].offer.id.length > 0);
    assert.ok(res.recommendations[0].reasoning.length > 0);
  });

  it('parses naturalSearch queries and returns matching offers cleanly', async () => {
    demoStore.reset();
    const res = await aiService.naturalSearch(
      'demo-aria',
      'Weekend-এ কম Credit-এ Guitar শেখার Offer দেখাও'
    );
    assert.ok(Array.isArray(res.offers));
    assert.ok(res.offers.length >= 1);
  });

  it('generates structured offer drafts from rough notes', async () => {
    demoStore.reset();
    const res = await aiService.generateOfferDraft(
      'demo-aria',
      'teach react hooks 60 mins intermediate'
    );
    assert.ok(res.draft.title.length >= 3);
    assert.ok(res.draft.suggestedCreditCost >= 1 && res.draft.suggestedCreditCost <= 5);
    assert.ok(
      res.draft.suggestedDurationMinutes === 30 ||
        res.draft.suggestedDurationMinutes === 60
    );
  });
});
