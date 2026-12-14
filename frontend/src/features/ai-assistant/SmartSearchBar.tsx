import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowUpDown, Filter, Layers, Search, Sparkles, X } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import type { SkillLevel, SkillOffer } from '../../types/domain.ts';

export type OfferSortOption =
  | 'newest'
  | 'credit_asc'
  | 'credit_desc'
  | 'rating_desc';

export interface NaturalSearchFilters {
  category: string | null;
  level: SkillLevel | null;
  maxCredits: number | null;
  availabilityTags: string[];
  keywords: string[];
}

interface SmartSearchBarProps {
  categories: string[];
  category: string;
  onCategoryChange: (val: string) => void;
  level: string;
  onLevelChange: (val: string) => void;
  sort: OfferSortOption;
  onSortChange: (val: OfferSortOption) => void;
  search: string;
  onSearchChange: (val: string) => void;
  onAiResults: (
    offers: SkillOffer[] | null,
    filters: NaturalSearchFilters | null
  ) => void;
}

export function SmartSearchBar({
  categories,
  category,
  onCategoryChange,
  level,
  onLevelChange,
  sort,
  onSortChange,
  search,
  onSearchChange,
  onAiResults,
}: SmartSearchBarProps) {
  const [aiMode, setAiMode] = useState(false);
  const [aiQuery, setAiQuery] = useState('');
  const [activeFilters, setActiveFilters] =
    useState<NaturalSearchFilters | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const { play } = useSound();

  const smartSearchMutation = useMutation({
    mutationFn: (query: string) =>
      apiRequest<{ filters: NaturalSearchFilters; offers: SkillOffer[] }>(
        '/api/ai/natural-search',
        {
          method: 'POST',
          body: JSON.stringify({ query }),
        }
      ),
    onSuccess: (res) => {
      play('notification');
      setAiError(null);
      setActiveFilters(res.filters);
      onAiResults(res.offers, res.filters);
    },
    onError: (err) => {
      play('bookingFailed');
      setAiError(err instanceof Error ? err.message : 'AI Smart Search failed');
    },
  });

  const handleSmartSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    play('buttonClick');
    smartSearchMutation.mutate(aiQuery.trim());
  };

  const clearAiMode = () => {
    play('buttonClick');
    setActiveFilters(null);
    setAiError(null);
    onAiResults(null, null);
  };

  return (
    <HolographicCard accent={aiMode ? 'cyan' : 'neutral'} className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-slate-400 uppercase">
          {aiMode
            ? 'Natural Language Search (EN / বাংলা)'
            : 'Search, Filter & Sort Skill Stations'}
        </span>

        <button
          type="button"
          onClick={() => {
            play('buttonClick');
            const next = !aiMode;
            setAiMode(next);
            if (!next) {
              setActiveFilters(null);
              setAiError(null);
              onAiResults(null, null);
            }
          }}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition ${
            aiMode
              ? 'border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF]'
              : 'border-slate-700 bg-[#07090E] text-slate-300 hover:border-[#00F0FF]/50 hover:text-[#00F0FF]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          AI Smart Search: {aiMode ? 'ON' : 'OFF'}
        </button>
      </div>

      {!aiMode ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <input
              id="marketplace-search"
              name="marketplaceSearch"
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search title or mentor..."
              className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
            />
          </div>

          <div className="relative">
            <Filter className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <select
              id="marketplace-category-filter"
              name="marketplaceCategory"
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                play('buttonClick');
                onCategoryChange(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Layers className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <select
              id="marketplace-level-filter"
              name="marketplaceLevel"
              aria-label="Filter by level"
              value={level}
              onChange={(e) => {
                play('buttonClick');
                onLevelChange(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
            >
              <option value="All">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          <div className="relative">
            <ArrowUpDown className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <select
              id="marketplace-sort"
              name="marketplaceSort"
              aria-label="Sort offers"
              value={sort}
              onChange={(e) => {
                play('buttonClick');
                onSortChange(e.target.value as OfferSortOption);
              }}
              className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="credit_asc">Credits: Low to High</option>
              <option value="credit_desc">Credits: High to Low</option>
              <option value="rating_desc">Rating: Highest First</option>
            </select>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <form
            onSubmit={handleSmartSubmit}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Sparkles className="absolute top-2.5 left-3 h-4 w-4 text-[#00F0FF]" />
              <input
                id="ai-smart-search-query"
                name="aiSmartSearchQuery"
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder='e.g. "Beginner guitar under 3 credits on weekend" or "Weekend-এ কম Credit-এ Guitar শেখার Offer দেখাও"'
                className="w-full rounded-lg border border-[#00F0FF]/40 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
              />
            </div>
            <button
              type="submit"
              disabled={smartSearchMutation.isPending}
              className="rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 px-4 py-2 font-display text-xs font-bold text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 disabled:opacity-50"
            >
              {smartSearchMutation.isPending ? 'Translating...' : 'Smart Search'}
            </button>
          </form>

          {aiError && <p className="text-xs text-[#FF5E00]">{aiError}</p>}

          {activeFilters && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] text-slate-400 uppercase">
                Extracted Filters:
              </span>
              {activeFilters.category && (
                <span className="rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[11px] text-[#00F0FF]">
                  Category: {activeFilters.category}
                </span>
              )}
              {activeFilters.level && (
                <span className="rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[11px] text-[#00F0FF]">
                  Level: {activeFilters.level}
                </span>
              )}
              {activeFilters.maxCredits !== null && (
                <span className="rounded-md border border-[#FF5E00]/40 bg-[#FF5E00]/10 px-2 py-0.5 font-mono text-[11px] text-[#FF5E00]">
                  Max Credits: {activeFilters.maxCredits}
                </span>
              )}
              {activeFilters.availabilityTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[11px] text-[#00F0FF]"
                >
                  Tag: {tag}
                </span>
              ))}
              {activeFilters.keywords.map((kw) => (
                <span
                  key={kw}
                  className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-200"
                >
                  Keyword: {kw}
                </span>
              ))}
              <button
                type="button"
                onClick={clearAiMode}
                className="ml-auto flex items-center gap-1 text-xs text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          )}
        </div>
      )}
    </HolographicCard>
  );
}
