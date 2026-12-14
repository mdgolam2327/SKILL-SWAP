import 'dotenv/config';
function parseKeyList(raw) {
    if (!raw)
        return [];
    return raw
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k.length > 0);
}
function parseProviderOrder(raw) {
    const defaultOrder = ['gemini', 'openai', 'groq'];
    if (!raw)
        return defaultOrder;
    const valid = new Set(defaultOrder);
    const parsed = raw
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter((p) => valid.has(p));
    return parsed.length > 0 ? parsed : defaultOrder;
}
export const aiConfig = {
    providerOrder: parseProviderOrder(process.env.AI_PROVIDER_ORDER),
    maxRequestsPerHourPerUser: Number(process.env.AI_MAX_REQUESTS_PER_HOUR ?? 20),
    providers: {
        gemini: {
            provider: 'gemini',
            keys: parseKeyList(process.env.GEMINI_API_KEYS),
            model: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
        },
        openai: {
            provider: 'openai',
            keys: parseKeyList(process.env.OPENAI_API_KEYS),
            model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
            endpoint: 'https://api.openai.com/v1/chat/completions',
        },
        groq: {
            provider: 'groq',
            keys: parseKeyList(process.env.GROQ_API_KEYS),
            model: process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile',
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        },
    },
};
