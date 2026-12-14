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

const STOP_WORDS = new Set([
  'i',
  'want',
  'to',
  'learn',
  'need',
  'help',
  'with',
  'a',
  'an',
  'the',
  'for',
  'on',
  'in',
  'of',
  'and',
  'or',
  'under',
  'credits',
  'credit',
  'offer',
  'offers',
  'session',
  'sessions',
  'show',
  'me',
  'find',
  'teach',
  'আমি',
  'শিখতে',
  'চাই',
  'দেখাও',
  'এর',
  'এ',
]);

function tokenizeQuery(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function fallbackMatchMentors(
  offers: SkillOffer[],
  goal: string
): MentorMatchRecommendation[] {
  const tokens = tokenizeQuery(goal);
  const scored = offers.map((offer) => {
    const title = offer.title.toLowerCase();
    const desc = offer.description.toLowerCase();
    const cat = offer.category.toLowerCase();
    const tags = offer.availability_tags.join(' ').toLowerCase();
    const mentor = (offer.mentor_name ?? '').toLowerCase();

    let score = 0;
    const matchedTerms: string[] = [];

    for (const token of tokens) {
      if (title.includes(token)) {
        score += 5;
        matchedTerms.push(token);
      } else if (cat.includes(token) || tags.includes(token)) {
        score += 3;
        matchedTerms.push(token);
      } else if (desc.includes(token) || mentor.includes(token)) {
        score += 2;
        matchedTerms.push(token);
      }
    }

    // Prefer offers with open slots and higher ratings
    const openSlots = (offer.time_slots ?? []).filter(
      (s) => !s.is_booked && new Date(s.start_time).getTime() > Date.now()
    ).length;
    if (openSlots > 0) score += 1;
    score += offer.average_rating * 0.4;

    const reasoning =
      matchedTerms.length > 0
        ? `Matched your goal on ${Array.from(new Set(matchedTerms)).slice(0, 3).join(', ')} (${offer.level}, ${offer.credit_cost} CR, ${offer.duration_minutes} min).`
        : `Top ${offer.category} station (${offer.level}, ${offer.credit_cost} CR, ${offer.duration_minutes} min) with ${openSlots} open slot${openSlots === 1 ? '' : 's'}.`;

    return { offer, score, reasoning };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map(({ offer, reasoning }) => ({
    offer,
    reasoning,
  }));
}

function fallbackNaturalFilters(query: string): NaturalSearchFilters {
  const lowered = query.toLowerCase();

  let category: string | null = null;
  if (/react|typescript|python|full[- ]?stack/.test(lowered)) {
    category = 'Full-Stack';
  } else if (/ai|ml|prompt|agent|llm/.test(lowered)) {
    category = 'AI & ML';
  } else if (/system|postgres|index|rate|circuit/.test(lowered)) {
    category = 'System Design';
  } else if (/ui|ux|figma|framer|design/.test(lowered)) {
    category = 'UI/UX';
  } else if (/docker|ci\/cd|devops|kubernetes/.test(lowered)) {
    category = 'DevOps';
  } else if (/audio|canvas|3d|synth/.test(lowered)) {
    category = 'Audio & 3D';
  } else if (/guitar|music|chord/.test(lowered)) {
    category = 'Music & Creative';
  }

  let level: SkillLevel | null = null;
  if (/beginner|basic|intro|শুরু/.test(lowered)) level = 'Beginner';
  else if (/intermediate/.test(lowered)) level = 'Intermediate';
  else if (/advanced|expert/.test(lowered)) level = 'Advanced';

  let maxCredits: number | null = null;
  const creditMatch = lowered.match(/(\d)\s*(?:cr|credit|credits)/);
  if (creditMatch) {
    maxCredits = Math.min(5, Math.max(1, Number(creditMatch[1])));
  } else if (/cheap|low|কম/.test(lowered)) {
    maxCredits = 3;
  }

  const availabilityTags: string[] = [];
  if (/weekend/.test(lowered)) availabilityTags.push('Weekend');
  if (/weekday/.test(lowered)) availabilityTags.push('Weekdays');
  if (/morning/.test(lowered)) availabilityTags.push('Morning');
  if (/evening/.test(lowered)) availabilityTags.push('Evening');

  const keywords = tokenizeQuery(query).filter(
    (t) =>
      ![
        'weekend',
        'weekdays',
        'morning',
        'evening',
        'beginner',
        'intermediate',
        'advanced',
        'cheap',
        'কম',
      ].includes(t)
  );

  return { category, level, maxCredits, availabilityTags, keywords };
}

function fallbackGenerateDraft(notes: string): GeneratedOfferDraft {
  const trimmed = notes.trim();
  const lowered = trimmed.toLowerCase();

  const duration: 30 | 60 = /60|hour|1h/.test(lowered) ? 60 : 30;
  const level: SkillLevel = /advanced/.test(lowered)
    ? 'Advanced'
    : /intermediate/.test(lowered)
      ? 'Intermediate'
      : 'Beginner';

  let category = 'Full-Stack';
  if (/ai|ml|prompt|llm/.test(lowered)) category = 'AI & ML';
  else if (/system|postgres|architecture/.test(lowered))
    category = 'System Design';
  else if (/ui|ux|figma|design/.test(lowered)) category = 'UI/UX';
  else if (/docker|devops|ci/.test(lowered)) category = 'DevOps';
  else if (/audio|canvas|3d/.test(lowered)) category = 'Audio & 3D';
  else if (/guitar|music/.test(lowered)) category = 'Music & Creative';

  const titleTopic = trimmed
    .replace(/\b(teach|learn|30|60|mins?|minutes?|beginner|intermediate|advanced)\b/gi, '')
    .trim();
  const cleanTitle =
    titleTopic.length >= 3
      ? `${titleTopic.charAt(0).toUpperCase()}${titleTopic.slice(1)} Lab`
      : 'Focused Peer Mentoring Session';

  return {
    title: cleanTitle.slice(0, 80),
    description: `Structured ${duration}-minute ${level.toLowerCase()} session covering: ${trimmed}. Includes live guided walkthrough, hands-on Q&A, and actionable next steps.`,
    category,
    level,
    suggestedCreditCost: duration === 60 ? 3 : 2,
    suggestedDurationMinutes: duration,
    availabilityTags: /weekend/.test(lowered)
      ? ['Weekend', 'Evening']
      : ['Weekdays', 'Evening'],
  };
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

    try {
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

      if (recommendations.length > 0) {
        return { recommendations, provider: completion.provider };
      }
    } catch (err) {
      console.warn(
        'AI mentor-match falling back to local relevance ranking:',
        err instanceof Error ? err.message : err
      );
    }

    return {
      recommendations: fallbackMatchMentors(offers, goal),
      provider: 'local-fallback',
    };
  }

  async generateOfferDraft(
    actorId: string,
    notes: string
  ): Promise<{ draft: GeneratedOfferDraft; provider: string }> {
    try {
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
    } catch (err) {
      console.warn(
        'AI generate-offer falling back to local draft builder:',
        err instanceof Error ? err.message : err
      );
      return {
        draft: fallbackGenerateDraft(notes),
        provider: 'local-fallback',
      };
    }
  }

  async naturalSearch(
    actorId: string,
    query: string
  ): Promise<{
    filters: NaturalSearchFilters;
    offers: SkillOffer[];
    provider: string;
  }> {
    let filters: NaturalSearchFilters;
    let provider = 'local-fallback';

    try {
      const completion = await aiGateway.generateJson<NaturalSearchFilters>({
        actorId,
        action: 'AI_NATURAL_SEARCH',
        systemPrompt:
          'You translate multilingual natural-language skill marketplace queries (including English, Bengali, or mixed queries) into structured search filters. Return strict JSON: {"category":string|null,"level":"Beginner"|"Intermediate"|"Advanced"|null,"maxCredits":integer|null,"availabilityTags":string[],"keywords":string[]}. If a field is not implied, use null or [].',
        userPrompt: `User search query: ${query}`,
      });

      const rawLevel = completion.data.level;
      filters = {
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
      provider = completion.provider;
    } catch (err) {
      console.warn(
        'AI natural-search falling back to local filter parser:',
        err instanceof Error ? err.message : err
      );
      filters = fallbackNaturalFilters(query);
    }

    let offers = demoStore.listOffersWithSlots().filter((o) => o.is_active);

    if (filters.maxCredits !== null) {
      offers = offers.filter((o) => o.credit_cost <= filters.maxCredits!);
    }

    if (filters.level) {
      offers = offers.filter((o) => o.level === filters.level);
    }

    if (filters.category) {
      const cat = filters.category.toLowerCase();
      const catMatched = offers.filter(
        (o) =>
          o.category.toLowerCase().includes(cat) ||
          cat.includes(o.category.toLowerCase())
      );
      if (catMatched.length > 0) {
        offers = catMatched;
      }
    }

    if (filters.availabilityTags.length > 0) {
      const wanted = filters.availabilityTags.map((t) => t.toLowerCase());
      const tagMatched = offers.filter((o) =>
        o.availability_tags.some((t) =>
          wanted.some((w) => t.toLowerCase().includes(w) || w.includes(t.toLowerCase()))
        )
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
      provider,
    };
  }
}

export const aiService = new AiService();
