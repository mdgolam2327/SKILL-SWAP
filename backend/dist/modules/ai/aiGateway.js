import { aiConfig } from "../../config/aiConfig.js";
import { getSupabaseAdmin } from "../../database/supabase.js";
import { keyManager, ProviderHttpError, } from "./KeyManager.js";
function extractJsonText(raw) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('```')) {
        return trimmed
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/, '')
            .trim();
    }
    return trimmed;
}
async function callProvider(selection, systemPrompt, userPrompt) {
    const cfg = aiConfig.providers[selection.provider];
    if (selection.provider === 'gemini') {
        const url = `${cfg.endpoint}/${cfg.model}:generateContent`;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': selection.key,
            },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
                generationConfig: {
                    temperature: 0.25,
                    responseMimeType: 'application/json',
                },
            }),
        });
        if (!res.ok) {
            const body = await res.text().catch(() => '');
            throw new ProviderHttpError(`Gemini error (${res.status}): ${body.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500 || res.status === 402);
        }
        const json = (await res.json());
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        return {
            text,
            totalTokens: json.usageMetadata?.totalTokenCount,
        };
    }
    // OpenAI-compatible endpoint (OpenAI & Groq)
    const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${selection.key}`,
        },
        body: JSON.stringify({
            model: cfg.model,
            temperature: 0.25,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
        }),
    });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new ProviderHttpError(`${selection.provider} error (${res.status}): ${body.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500 || res.status === 402);
    }
    const json = (await res.json());
    const text = json.choices?.[0]?.message?.content ?? '';
    return {
        text,
        totalTokens: json.usage?.total_tokens,
    };
}
export class AiGateway {
    manager;
    constructor(manager = keyManager) {
        this.manager = manager;
    }
    async generateJson(request) {
        const startedAt = Date.now();
        const { result, selected } = await this.manager.executeWithFailover((selection) => callProvider(selection, request.systemPrompt, request.userPrompt));
        const parsed = JSON.parse(extractJsonText(result.text));
        const latencyMs = Date.now() - startedAt;
        // Record usage telemetry in audit_logs (never store keys or raw secrets)
        try {
            const supabase = getSupabaseAdmin();
            await supabase.from('audit_logs').insert({
                actor_id: request.actorId,
                action: request.action,
                entity_type: 'ai_gateway',
                metadata: {
                    provider: selected.provider,
                    key_id: selected.id,
                    total_tokens: result.totalTokens ?? null,
                    latency_ms: latencyMs,
                },
            });
        }
        catch {
            // Do not fail AI response if audit telemetry write fails
        }
        return {
            data: parsed,
            provider: selected.provider,
            keyId: selected.id,
            totalTokens: result.totalTokens,
        };
    }
}
export const aiGateway = new AiGateway();
