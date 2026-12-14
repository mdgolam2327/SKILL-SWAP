import { getSupabaseAdmin } from "../../database/supabase.js";
import { aiGateway } from "./aiGateway.js";
export class AiService {
    async matchMentors(actorId, goal) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
            .from('skill_offers')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(40);
        if (error) {
            throw new Error(`Failed to load skill offers: ${error.message}`);
        }
        const offers = (data ?? []);
        if (offers.length === 0) {
            return { recommendations: [], provider: 'none' };
        }
        const offerById = new Map(offers.map((o) => [o.id, o]));
        const compactOffers = offers.map((o) => ({
            id: o.id,
            title: o.title,
            description: o.description.slice(0, 240),
            category: o.category,
            credit_cost: o.credit_cost,
            duration_minutes: o.duration_minutes,
            availability_tags: o.availability_tags,
        }));
        const completion = await aiGateway.generateJson({
            actorId,
            action: 'AI_MENTOR_MATCH',
            systemPrompt: 'You are the SkillSwap Learning Arena Matchmaker. Given a learner goal and a list of active skill offers, return JSON {"matches":[{"offerId":"...","reasoning":"..."}]} with up to 3 best matching offer IDs from the provided list and concise personalized reasoning.',
            userPrompt: JSON.stringify({
                learnerGoal: goal,
                activeOffers: compactOffers,
            }),
        });
        const recommendations = [];
        for (const m of completion.data.matches ?? []) {
            const offer = offerById.get(m.offerId);
            if (offer) {
                recommendations.push({
                    offer,
                    reasoning: m.reasoning,
                });
            }
            if (recommendations.length >= 3)
                break;
        }
        return { recommendations, provider: completion.provider };
    }
    async generateOfferDraft(actorId, notes) {
        const completion = await aiGateway.generateJson({
            actorId,
            action: 'AI_GENERATE_OFFER',
            systemPrompt: 'You are the SkillSwap Mentor Desk Assistant. Turn rough mentor notes into a polished Skill Station offer. Return strict JSON: {"title":string,"description":string,"category":string,"suggestedCreditCost":integer,"suggestedDurationMinutes":integer,"availabilityTags":string[]}. Keep description structured as a clear mini-syllabus.',
            userPrompt: `Mentor notes: ${notes}`,
        });
        return { draft: completion.data, provider: completion.provider };
    }
    async naturalSearch(actorId, query) {
        const completion = await aiGateway.generateJson({
            actorId,
            action: 'AI_NATURAL_SEARCH',
            systemPrompt: 'You translate multilingual natural-language skill marketplace queries (including English, Bengali, or mixed queries) into structured search filters. Return strict JSON: {"category":string|null,"maxCredits":integer|null,"availabilityTags":string[],"keywords":string[]}. If a field is not implied, use null or [].',
            userPrompt: `User search query: ${query}`,
        });
        const filters = {
            category: completion.data.category ?? null,
            maxCredits: typeof completion.data.maxCredits === 'number' &&
                completion.data.maxCredits > 0
                ? Math.floor(completion.data.maxCredits)
                : null,
            availabilityTags: Array.isArray(completion.data.availabilityTags)
                ? completion.data.availabilityTags
                : [],
            keywords: Array.isArray(completion.data.keywords)
                ? completion.data.keywords
                : [],
        };
        const supabase = getSupabaseAdmin();
        let dbQuery = supabase
            .from('skill_offers')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(30);
        if (filters.category) {
            dbQuery = dbQuery.ilike('category', `%${filters.category}%`);
        }
        if (filters.maxCredits !== null) {
            dbQuery = dbQuery.lte('credit_cost', filters.maxCredits);
        }
        if (filters.availabilityTags.length > 0) {
            dbQuery = dbQuery.overlaps('availability_tags', filters.availabilityTags);
        }
        const { data, error } = await dbQuery;
        if (error) {
            throw new Error(`Failed to execute natural search: ${error.message}`);
        }
        let offers = (data ?? []);
        // Apply keyword filtering in-memory across title/description/category
        if (filters.keywords.length > 0) {
            const lowered = filters.keywords.map((k) => k.toLowerCase());
            const keywordMatched = offers.filter((offer) => {
                const haystack = `${offer.title} ${offer.description} ${offer.category}`.toLowerCase();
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
