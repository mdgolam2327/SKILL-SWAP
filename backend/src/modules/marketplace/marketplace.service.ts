import { demoStore } from '../../database/demoStore.ts';
import type { SkillLevel, SkillOffer } from '../../utils/types.ts';

export type OfferSortOption =
  | 'newest'
  | 'credit_asc'
  | 'credit_desc'
  | 'rating_desc';

export interface OfferFilters {
  category?: string;
  level?: SkillLevel;
  maxCredits?: number;
  search?: string;
  sort?: OfferSortOption;
}

export class MarketplaceService {
  async listActiveOffers(filters: OfferFilters): Promise<SkillOffer[]> {
    let offers = demoStore
      .listOffersWithSlots()
      .filter((offer) => offer.is_active);

    if (filters.category) {
      const cat = filters.category.toLowerCase();
      offers = offers.filter((o) => o.category.toLowerCase() === cat);
    }

    if (filters.level) {
      offers = offers.filter((o) => o.level === filters.level);
    }

    if (filters.maxCredits !== undefined) {
      offers = offers.filter((o) => o.credit_cost <= filters.maxCredits!);
    }

    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      if (q.length > 0) {
        offers = offers.filter((o) => {
          const titleMatch = o.title.toLowerCase().includes(q);
          const descMatch = o.description.toLowerCase().includes(q);
          const mentorMatch =
            (o.mentor_name ?? '').toLowerCase().includes(q) ||
            (o.mentor_username ?? '').toLowerCase().includes(q);
          return titleMatch || descMatch || mentorMatch;
        });
      }
    }

    switch (filters.sort) {
      case 'credit_asc':
        offers.sort((a, b) => a.credit_cost - b.credit_cost);
        break;
      case 'credit_desc':
        offers.sort((a, b) => b.credit_cost - a.credit_cost);
        break;
      case 'rating_desc':
        offers.sort((a, b) => b.average_rating - a.average_rating);
        break;
      case 'newest':
      default:
        offers.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
    }

    return offers;
  }
}

export const marketplaceService = new MarketplaceService();
