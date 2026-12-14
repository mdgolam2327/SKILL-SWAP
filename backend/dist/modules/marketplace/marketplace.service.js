import { getSupabaseAdmin } from "../../database/supabase.js";
export class MarketplaceService {
    async listActiveOffers(filters) {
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
                query = query.or(`title.ilike.%${sanitized}%,description.ilike.%${sanitized}%`);
            }
        }
        const { data, error } = await query;
        if (error) {
            throw new Error(`Failed to list skill offers: ${error.message}`);
        }
        return (data ?? []);
    }
}
export const marketplaceService = new MarketplaceService();
