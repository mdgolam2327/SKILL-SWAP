import { demoStore } from '../../database/demoStore.ts';
import { ForbiddenError, NotFoundError } from '../../utils/errors.ts';
import type { OfferTimeSlot, SkillLevel, SkillOffer } from '../../utils/types.ts';

export interface CreateOfferInput {
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  creditCost: number;
  durationMinutes: 30 | 60;
  availabilityTags?: string[];
  slotStartTimes?: string[];
  isActive?: boolean;
}

export interface UpdateOfferInput {
  title?: string;
  description?: string;
  category?: string;
  level?: SkillLevel;
  creditCost?: number;
  durationMinutes?: 30 | 60;
  availabilityTags?: string[];
  isActive?: boolean;
}

export class MentorService {
  async listMentorOffers(mentorId: string): Promise<SkillOffer[]> {
    return demoStore
      .listOffersWithSlots()
      .filter((o) => o.mentor_id === mentorId)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }

  async createOffer(
    mentorId: string,
    input: CreateOfferInput
  ): Promise<SkillOffer> {
    const mentor = demoStore.profiles.get(mentorId);
    const offerId = demoStore.nextId('offer');
    const now = Date.now();

    const startTimestamps =
      input.slotStartTimes && input.slotStartTimes.length > 0
        ? input.slotStartTimes.map((iso) => new Date(iso).getTime())
        : [
            now + 6 * 60 * 60 * 1000,
            now + 30 * 60 * 60 * 1000,
            now + 78 * 60 * 60 * 1000,
          ];

    const offerSlots: OfferTimeSlot[] = startTimestamps.map((startMs, idx) => {
      const slot: OfferTimeSlot = {
        id: `${offerId}-slot-${idx + 1}`,
        offer_id: offerId,
        start_time: new Date(startMs).toISOString(),
        end_time: new Date(
          startMs + input.durationMinutes * 60 * 1000
        ).toISOString(),
        is_booked: false,
      };
      demoStore.slots.set(slot.id, slot);
      return slot;
    });

    const offer: SkillOffer = {
      id: offerId,
      mentor_id: mentorId,
      mentor_name: mentor?.full_name ?? mentor?.username ?? 'Mentor',
      mentor_username: mentor?.username ?? 'mentor',
      title: input.title,
      description: input.description,
      category: input.category,
      level: input.level,
      credit_cost: input.creditCost,
      duration_minutes: input.durationMinutes,
      availability_tags: input.availabilityTags ?? [],
      average_rating: 0,
      rating_count: 0,
      is_active: input.isActive ?? true,
      time_slots: offerSlots,
      created_at: new Date(now).toISOString(),
    };

    demoStore.offers.set(offerId, offer);
    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: mentorId,
      action: 'OFFER_CREATED',
      entity_type: 'skill_offer',
      entity_id: offerId,
      metadata: {
        title: input.title,
        credit_cost: input.creditCost,
        duration_minutes: input.durationMinutes,
        level: input.level,
      },
      created_at: new Date(now).toISOString(),
    });

    demoStore.persist();
    return demoStore.getOfferWithSlots(offerId)!;
  }

  async updateOffer(
    offerId: string,
    mentorId: string,
    input: UpdateOfferInput
  ): Promise<SkillOffer> {
    const existing = demoStore.offers.get(offerId);
    if (!existing) {
      throw new NotFoundError('Skill offer not found');
    }
    if (existing.mentor_id !== mentorId) {
      throw new ForbiddenError(
        'Only the mentor who owns this offer can update it'
      );
    }

    if (input.title !== undefined) existing.title = input.title;
    if (input.description !== undefined) existing.description = input.description;
    if (input.category !== undefined) existing.category = input.category;
    if (input.level !== undefined) existing.level = input.level;
    if (input.creditCost !== undefined) existing.credit_cost = input.creditCost;
    if (input.durationMinutes !== undefined)
      existing.duration_minutes = input.durationMinutes;
    if (input.availabilityTags !== undefined)
      existing.availability_tags = input.availabilityTags;
    if (input.isActive !== undefined) existing.is_active = input.isActive;

    demoStore.auditLogs.push({
      id: demoStore.nextId('aud'),
      actor_id: mentorId,
      action: 'OFFER_UPDATED',
      entity_type: 'skill_offer',
      entity_id: offerId,
      metadata: { ...input },
      created_at: new Date().toISOString(),
    });

    demoStore.persist();
    return demoStore.getOfferWithSlots(offerId)!;
  }
}

export const mentorService = new MentorService();
