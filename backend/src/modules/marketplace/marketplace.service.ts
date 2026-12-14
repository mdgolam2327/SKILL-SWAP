import { getSupabaseAdmin } from '../../database/supabase.ts';
import type { SkillOffer } from '../../utils/types.ts';

export interface OfferFilters {
  category?: string;
  maxCredits?: number;
  search?: string;
}

export class MarketplaceService {
  async listActiveOffers(filters: OfferFilters): Promise<SkillOffer[]> {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('skill_offers')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (filters.category) {
      query = query.eq('category', filters.category);
    }

    if (filters.maxCredits !== undefined) {
      query = query.lte('credit_cost', filters.maxCredits);
    }

    if (filters.search) {
      const sanitized = filters.search.replace(/[%_,()]/g, '').trim();
      if (sanitized.length > 0) {
        query = query.or(
          `title.ilike.%${sanitized}%,description.ilike.%${sanitized}%`
        );
      }
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to list skill offers: ${error.message}`);
    }
    return (data ?? []) as SkillOffer[];
  }
}

export const marketplaceService = new MarketplaceService();
