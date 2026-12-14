import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { KeyManager, ProviderHttpError } from "../modules/ai/KeyManager.js";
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
        const attemptedKeys = [];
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
                openai: ['o-key-1'],
            },
            providerOrder: ['gemini', 'openai'],
        });
        const { result, selected } = await km.executeWithFailover(async (sel) => {
            if (sel.provider === 'gemini') {
                throw new ProviderHttpError('Server error', 503, true);
            }
            return `served-by-${sel.provider}`;
        });
        assert.equal(result, 'served-by-openai');
        assert.equal(selected.provider, 'openai');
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
            pools: { groq: [secretKey] },
            providerOrder: ['groq'],
        });
        const serialized = JSON.stringify(km.getPoolHealth());
        assert.equal(serialized.includes(secretKey), false);
    });
});
