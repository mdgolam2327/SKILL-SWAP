import 'dotenv/config';

export type AIProvider =
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'nvidia_nim'
  | 'cloudflare'
  | 'gpt_oss';

export const ACTIVE_AI_PROVIDERS: readonly AIProvider[] = [
  'gemini',
  'groq',
  'openrouter',
  'nvidia_nim',
  'cloudflare',
  'gpt_oss',
] as const;

export interface ProviderConfig {
  provider: AIProvider;
  keys: string[];
  model: string;
  endpoint: string;
  accountId?: string;
}

function parseKeyList(...candidates: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  for (const raw of candidates) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (trimmed.length > 0) {
        seen.add(trimmed);
      }
    }
  }
  return Array.from(seen);
}

function parseProviderOrder(raw: string | undefined): AIProvider[] {
  const defaultOrder: AIProvider[] = [...ACTIVE_AI_PROVIDERS];
  if (!raw) return defaultOrder;

  const valid = new Set<AIProvider>(ACTIVE_AI_PROVIDERS);
  const parsed = raw
    .split(',')
    .map((p) => p.trim().toLowerCase() as AIProvider)
    .filter((p) => valid.has(p));

  return parsed.length > 0 ? parsed : defaultOrder;
}

const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
const gptOssBaseUrl = (
  process.env.GPT_OSS_BASE_URL?.trim() || 'https://openrouter.ai/api/v1'
).replace(/\/+$/, '');

export const aiConfig = {
  providerOrder: parseProviderOrder(process.env.AI_PROVIDER_ORDER),
  maxRequestsPerHourPerUser: Number(process.env.AI_MAX_REQUESTS_PER_HOUR ?? 20),
  providers: {
    gemini: {
      provider: 'gemini' as const,
      keys: parseKeyList(
        process.env.GEMINI_API_KEYS,
        process.env.GEMINI_API_KEY
      ),
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    },
    groq: {
      provider: 'groq' as const,
      keys: parseKeyList(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY),
      model: process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    },
    openrouter: {
      provider: 'openrouter' as const,
      keys: parseKeyList(
        process.env.OPENROUTER_API_KEYS,
        process.env.OPENROUTER_API_KEY
      ),
      model: process.env.OPENROUTER_MODEL?.trim() || 'openai/gpt-oss-120b',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    },
    nvidia_nim: {
      provider: 'nvidia_nim' as const,
      keys: parseKeyList(
        process.env.NVIDIA_NIM_API_KEYS,
        process.env.NVIDIA_API_KEY,
        process.env.NVIDIA_NIM_API_KEY
      ),
      model:
        process.env.NVIDIA_NIM_MODEL?.trim() || 'meta/llama-3.1-70b-instruct',
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    },
    cloudflare: {
      provider: 'cloudflare' as const,
      accountId: cloudflareAccountId,
      keys: parseKeyList(
        process.env.CLOUDFLARE_API_KEYS,
        process.env.CLOUDFLARE_API_KEY
      ),
      model:
        process.env.CLOUDFLARE_MODEL?.trim() ||
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      endpoint: cloudflareAccountId
        ? `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`
        : '',
    },
    gpt_oss: {
      provider: 'gpt_oss' as const,
      keys: parseKeyList(
        process.env.GPT_OSS_API_KEYS,
        process.env.GPT_OSS_API_KEY
      ),
      model: process.env.GPT_OSS_MODEL?.trim() || 'gpt-oss-120b',
      endpoint: `${gptOssBaseUrl}/chat/completions`,
    },
  } satisfies Record<AIProvider, ProviderConfig>,
};
