import 'dotenv/config';

export type AIProvider =
  | 'gemini'
  | 'openrouter'
  | 'cloudflare'
  | 'nvidia_nim'
  | 'gpt_oss';

export const ACTIVE_AI_PROVIDERS: readonly AIProvider[] = [
  'gemini',
  'openrouter',
  'cloudflare',
  'nvidia_nim',
  'gpt_oss',
] as const;

export interface ProviderConfig {
  provider: AIProvider;
  keys: string[];
  model: string;
  endpoint: string;
  accountId?: string;
}

function parseKeyList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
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
      keys: parseKeyList(process.env.GEMINI_API_KEYS),
      model: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    },
    openrouter: {
      provider: 'openrouter' as const,
      keys: parseKeyList(process.env.OPENROUTER_API_KEYS),
      model: process.env.OPENROUTER_MODEL ?? 'openai/gpt-oss-120b',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    },
    cloudflare: {
      provider: 'cloudflare' as const,
      accountId: cloudflareAccountId,
      keys: parseKeyList(process.env.CLOUDFLARE_API_KEYS),
      model:
        process.env.CLOUDFLARE_MODEL ??
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      endpoint: cloudflareAccountId
        ? `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`
        : '',
    },
    nvidia_nim: {
      provider: 'nvidia_nim' as const,
      keys: parseKeyList(process.env.NVIDIA_NIM_API_KEYS),
      model: process.env.NVIDIA_NIM_MODEL ?? 'nemotron-3.5-rerank-1b',
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    },
    gpt_oss: {
      provider: 'gpt_oss' as const,
      keys: parseKeyList(process.env.GPT_OSS_API_KEYS),
      model: process.env.GPT_OSS_MODEL ?? 'gpt-oss-120b',
      endpoint: `${gptOssBaseUrl}/chat/completions`,
    },
  } satisfies Record<AIProvider, ProviderConfig>,
};
