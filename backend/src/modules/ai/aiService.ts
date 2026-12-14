import { demoStore } from '../../database/demoStore.ts';
import type { SkillLevel, SkillOffer } from '../../utils/types.ts';
import { aiGateway } from './aiGateway.ts';

export interface MentorMatchRecommendation {
  offer: SkillOffer;
  reasoning: string;
}

export interface GeneratedOfferDraft {
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  suggestedCreditCost: number;
  suggestedDurationMinutes: 30 | 60;
  availabilityTags: string[];
}

export interface NaturalSearchFilters {
  category: string | null;
  level: SkillLevel | null;
  maxCredits: number | null;
  availabilityTags: string[];
  keywords: string[];
}

function clampCredits(val: unknown): number {
  const n = typeof val === 'number' ? Math.round(val) : 3;
  return Math.min(5, Math.max(1, n));
}

function snapDuration(val: unknown): 30 | 60 {
  return typeof val === 'number' && val >= 45 ? 60 : 30;
}

function normalizeLevel(val: unknown): SkillLevel {
  if (val === 'Intermediate' || val === 'Advanced') return val;
  return 'Beginner';
}

export class AiService {
  async matchMentors(
    actorId: string,
    goal: string
  ): Promise<{ recommendations: MentorMatchRecommendation[]; provider: string }> {
    const offers = demoStore
      .listOffersWithSlots()
      .filter((o) => o.is_active)
      .slice(0, 40);

    if (offers.length === 0) {
      return { recommendations: [], provider: 'none' };
    }

    const offerById = new Map(offers.map((o) => [o.id, o]));
    const compactOffers = offers.map((o) => ({
      id: o.id,
      title: o.title,
      mentor: o.mentor_name,
      description: o.description.slice(0, 240),
      category: o.category,
      level: o.level,
      credit_cost: o.credit_cost,
      duration_minutes: o.duration_minutes,
      availability_tags: o.availability_tags,
      average_rating: o.average_rating,
    }));

    const completion = await aiGateway.generateJson<{
      matches: Array<{ offerId: string; reasoning: string }>;
    }>({
      actorId,
      action: 'AI_MENTOR_MATCH',
      systemPrompt:
        'You are the SkillSwap Learning Arena Matchmaker. Given a learner goal and a list of active skill offers, return JSON {"matches":[{"offerId":"...","reasoning":"..."}]} with up to 3 best matching offer IDs from the provided list and concise personalized reasoning.',
      userPrompt: JSON.stringify({
        learnerGoal: goal,
        activeOffers: compactOffers,
      }),
    });

    const recommendations: MentorMatchRecommendation[] = [];
    for (const m of completion.data.matches ?? []) {
      const offer = offerById.get(m.offerId);
      if (offer) {
        recommendations.push({
          offer,
          reasoning: m.reasoning,
        });
      }
      if (recommendations.length >= 3) break;
    }

    return { recommendations, provider: completion.provider };
  }

  async generateOfferDraft(
    actorId: string,
    notes: string
  ): Promise<{ draft: GeneratedOfferDraft; provider: string }> {
    const completion = await aiGateway.generateJson<GeneratedOfferDraft>({
      actorId,
      action: 'AI_GENERATE_OFFER',
      systemPrompt:
        'You are the SkillSwap Mentor Desk Assistant. Turn rough mentor notes into a polished Skill Station offer. Return strict JSON: {"title":string,"description":string,"category":string,"level":"Beginner"|"Intermediate"|"Advanced","suggestedCreditCost":1..5,"suggestedDurationMinutes":30|60,"availabilityTags":string[]}.',
      userPrompt: `Mentor notes: ${notes}`,
    });

    const raw = completion.data;
    return {
      draft: {
        title: raw.title,
        description: raw.description,
        category: raw.category,
        level: normalizeLevel(raw.level),
        suggestedCreditCost: clampCredits(raw.suggestedCreditCost),
        suggestedDurationMinutes: snapDuration(raw.suggestedDurationMinutes),
        availabilityTags: Array.isArray(raw.availabilityTags)
          ? raw.availabilityTags
          : [],
      },
      provider: completion.provider,
    };
  }

  async naturalSearch(
    actorId: string,
    query: string
  ): Promise<{
    filters: NaturalSearchFilters;
    offers: SkillOffer[];
    provider: string;
  }> {
    const completion = await aiGateway.generateJson<NaturalSearchFilters>({
      actorId,
      action: 'AI_NATURAL_SEARCH',
      systemPrompt:
        'You translate multilingual natural-language skill marketplace queries (including English, Bengali, or mixed queries) into structured search filters. Return strict JSON: {"category":string|null,"level":"Beginner"|"Intermediate"|"Advanced"|null,"maxCredits":integer|null,"availabilityTags":string[],"keywords":string[]}. If a field is not implied, use null or [].',
      userPrompt: `User search query: ${query}`,
    });

    const rawLevel = completion.data.level;
    const filters: NaturalSearchFilters = {
      category: completion.data.category ?? null,
      level:
        rawLevel === 'Beginner' ||
        rawLevel === 'Intermediate' ||
        rawLevel === 'Advanced'
          ? rawLevel
          : null,
      maxCredits:
        typeof completion.data.maxCredits === 'number' &&
        completion.data.maxCredits > 0
          ? Math.min(5, Math.floor(completion.data.maxCredits))
          : null,
      availabilityTags: Array.isArray(completion.data.availabilityTags)
        ? completion.data.availabilityTags
        : [],
      keywords: Array.isArray(completion.data.keywords)
        ? completion.data.keywords
        : [],
    };

    let offers = demoStore.listOffersWithSlots().filter((o) => o.is_active);

    if (filters.category) {
      const cat = filters.category.toLowerCase();
      offers = offers.filter((o) => o.category.toLowerCase().includes(cat));
    }

    if (filters.level) {
      offers = offers.filter((o) => o.level === filters.level);
    }

    if (filters.maxCredits !== null) {
      offers = offers.filter((o) => o.credit_cost <= filters.maxCredits!);
    }

    if (filters.availabilityTags.length > 0) {
      const wanted = filters.availabilityTags.map((t) => t.toLowerCase());
      const tagMatched = offers.filter((o) =>
        o.availability_tags.some((t) => wanted.includes(t.toLowerCase()))
      );
      if (tagMatched.length > 0) {
        offers = tagMatched;
      }
    }

    if (filters.keywords.length > 0) {
      const lowered = filters.keywords.map((k) => k.toLowerCase());
      const keywordMatched = offers.filter((o) => {
        const haystack =
          `${o.title} ${o.description} ${o.category} ${o.mentor_name ?? ''}`.toLowerCase();
        return lowered.some((kw) => haystack.includes(kw));
      });
      if (keywordMatched.length > 0) {
        offers = keywordMatched;
      }
    }

    return {
      filters,
      offers,
      provider: completion.provider,
    };
  }
}

export const aiService = new AiService();
