import { aiConfig } from '../../config/aiConfig.ts';
import { demoStore } from '../../database/demoStore.ts';
import {
  keyManager,
  KeyManager,
  ProviderHttpError,
  type SelectedKey,
} from './KeyManager.ts';

export interface AiCompletionRequest {
  actorId: string;
  action: string;
  systemPrompt: string;
  userPrompt: string;
}

export interface AiCompletionResult<T> {
  data: T;
  provider: string;
  keyId: string;
  totalTokens?: number;
}

interface ProviderRawResponse {
  text: string;
  totalTokens?: number;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const unfenced = trimmed.startsWith('```')
    ? trimmed
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim()
    : trimmed;

  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return unfenced.slice(firstBrace, lastBrace + 1);
  }
  return unfenced;
}

async function callProvider(
  selection: SelectedKey,
  systemPrompt: string,
  userPrompt: string
): Promise<ProviderRawResponse> {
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
      throw new ProviderHttpError(
        `Gemini error (${res.status}): ${body.slice(0, 200)}`,
        res.status,
        true
      );
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };

    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return {
      text,
      totalTokens: json.usageMetadata?.totalTokenCount,
    };
  }

  if (!cfg.endpoint) {
    throw new ProviderHttpError(
      `${selection.provider} endpoint is not configured`,
      500,
      true
    );
  }

  // OpenAI-compatible chat completions (Groq, OpenRouter, NVIDIA NIM, Cloudflare AI, GPT-OSS)
  const payload: Record<string, unknown> = {
    model: cfg.model,
    temperature: 0.25,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  if (selection.provider === 'groq' || selection.provider === 'openrouter') {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetch(cfg.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${selection.key}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ProviderHttpError(
      `${selection.provider} error (${res.status}): ${body.slice(0, 200)}`,
      res.status,
      true
    );
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };

  const text = json.choices?.[0]?.message?.content ?? '';
  return {
    text,
    totalTokens: json.usage?.total_tokens,
  };
}

export class AiGateway {
  private readonly manager: KeyManager;

  constructor(manager: KeyManager = keyManager) {
    this.manager = manager;
  }

  public async generateJson<T>(
    request: AiCompletionRequest
  ): Promise<AiCompletionResult<T>> {
    const startedAt = Date.now();

    const { result, selected } = await this.manager.executeWithFailover(
      async (selection) => {
        const raw = await callProvider(
          selection,
          request.systemPrompt,
          request.userPrompt
        );
        try {
          const parsed = JSON.parse(extractJsonText(raw.text)) as T;
          return { parsed, totalTokens: raw.totalTokens };
        } catch (parseErr) {
          throw new ProviderHttpError(
            `${selection.provider} returned invalid JSON: ${
              parseErr instanceof Error ? parseErr.message : 'parse error'
            }`,
            502,
            true
          );
        }
      }
    );

    const latencyMs = Date.now() - startedAt;

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: request.actorId,
      action: request.action,
      entity_type: 'ai_gateway',
      entity_id: null,
      metadata: {
        provider: selected.provider,
        key_id: selected.id,
        total_tokens: result.totalTokens ?? null,
        latency_ms: latencyMs,
      },
      created_at: new Date().toISOString(),
    });

    return {
      data: result.parsed,
      provider: selected.provider,
      keyId: selected.id,
      totalTokens: result.totalTokens,
    };
  }
}

export const aiGateway = new AiGateway();
