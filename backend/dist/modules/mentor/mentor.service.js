import { getSupabaseAdmin } from "../../database/supabase.js";
import { ForbiddenError, NotFoundError } from "../../utils/errors.js";
export class MentorService {
    async createOffer(mentorId, input) {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
            .from('skill_offers')
            .insert({
            mentor_id: mentorId,
            title: input.title,
            description: input.description,
            category: input.category,
            credit_cost: input.creditCost,
            duration_minutes: input.durationMinutes,
            availability_tags: input.availabilityTags ?? [],
            is_active: input.isActive ?? true,
        })
            .select('*')
            .single();
        if (error || !data) {
            throw new Error(`Failed to create skill offer: ${error?.message}`);
        }
        await supabase.from('audit_logs').insert({
            actor_id: mentorId,
            action: 'OFFER_CREATED',
            entity_type: 'skill_offer',
            entity_id: data.id,
            metadata: { title: input.title, credit_cost: input.creditCost },
        });
        return data;
    }
    async updateOffer(offerId, mentorId, input) {
        const supabase = getSupabaseAdmin();
        const { data: existing, error: fetchError } = await supabase
            .from('skill_offers')
            .select('*')
            .eq('id', offerId)
            .maybeSingle();
        if (fetchError) {
            throw new Error(`Failed to fetch skill offer: ${fetchError.message}`);
        }
        if (!existing) {
            throw new NotFoundError('Skill offer not found');
        }
        if (existing.mentor_id !== mentorId) {
            throw new ForbiddenError('Only the mentor who owns this offer can update it');
        }
        const updatePayload = {};
        if (input.title !== undefined)
            updatePayload.title = input.title;
        if (input.description !== undefined)
            updatePayload.description = input.description;
        if (input.category !== undefined)
            updatePayload.category = input.category;
        if (input.creditCost !== undefined)
            updatePayload.credit_cost = input.creditCost;
        if (input.durationMinutes !== undefined)
            updatePayload.duration_minutes = input.durationMinutes;
        if (input.availabilityTags !== undefined)
            updatePayload.availability_tags = input.availabilityTags;
        if (input.isActive !== undefined)
            updatePayload.is_active = input.isActive;
        const { data, error } = await supabase
            .from('skill_offers')
            .update(updatePayload)
            .eq('id', offerId)
            .select('*')
            .single();
        if (error || !data) {
            throw new Error(`Failed to update skill offer: ${error?.message}`);
        }
        await supabase.from('audit_logs').insert({
            actor_id: mentorId,
            action: 'OFFER_UPDATED',
            entity_type: 'skill_offer',
            entity_id: offerId,
            metadata: updatePayload,
        });
        return data;
    }
}
export const mentorService = new MentorService();
