import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Bot, Clock, Coins, Sparkles, X } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { Booking, SkillOffer } from '../../types/domain.ts';
import { useAiAssistantDrawer } from '../ai-assistant/AiMentorAssistant.tsx';
import { SmartSearchBar } from '../ai-assistant/SmartSearchBar.tsx';

const CATEGORIES = [
  'All',
  'Full-Stack',
  'AI & ML',
  'System Design',
  'UI/UX',
  'DevOps',
  'Audio & 3D',
];

export function MarketplacePage() {
  const [category, setCategory] = useState('All');
  const [maxCredits, setMaxCredits] = useState('');
  const [search, setSearch] = useState('');
  const [aiFilteredOffers, setAiFilteredOffers] = useState<SkillOffer[] | null>(
    null
  );
  const [selectedOffer, setSelectedOffer] = useState<SkillOffer | null>(null);
  const [scheduledAt, setScheduledAt] = useState('');
  const [bookingFeedback, setBookingFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { user } = useAuthStore();
  const { play } = useSound();
  const openAiDrawer = useAiAssistantDrawer((s) => s.open);
  const queryClient = useQueryClient();

  const queryParams = new URLSearchParams();
  if (category !== 'All') queryParams.set('category', category);
  if (maxCredits) queryParams.set('maxCredits', maxCredits);
  if (search.trim()) queryParams.set('q', search.trim());

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['offers', category, maxCredits, search],
    queryFn: () =>
      apiRequest<{ offers: SkillOffer[] }>(
        `/api/offers${queryParams.toString() ? `?${queryParams.toString()}` : ''}`
      ),
  });

  const bookMutation = useMutation({
    mutationFn: (payload: { offerId: string; scheduledAt: string }) =>
      apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      play('bookingSuccess');
      play('creditDeducted');
      setBookingFeedback({
        type: 'success',
        message: 'Session booked and credits locked in escrow!',
      });
      setSelectedOffer(null);
      setScheduledAt('');
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      play('bookingFailed');
      setBookingFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Booking failed',
      });
    },
  });

  const handleConfirmBooking = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !scheduledAt) return;
    play('buttonClick');
    const isoDate = new Date(scheduledAt).toISOString();
    bookMutation.mutate({ offerId: selectedOffer.id, scheduledAt: isoDate });
  };

  const offers = aiFilteredOffers ?? data?.offers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="font-mono text-xs tracking-widest text-[#00F0FF] uppercase">
            Holographic Skill Stations
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            LEARNING ARENA MARKETPLACE
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Select a mentor pod to lock credits in escrow and schedule your live learning session.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            play('buttonClick');
            openAiDrawer();
          }}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-[#00F0FF]/45 bg-[#00F0FF]/15 px-4 py-2.5 font-display text-xs font-bold text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/25 glow-cyan"
        >
          <Bot className="h-4 w-4" />
          Ask AI Matchmaker
        </button>
      </div>

      {/* Filters & AI Smart Search */}
      <SmartSearchBar
        categories={CATEGORIES}
        category={category}
        onCategoryChange={setCategory}
        maxCredits={maxCredits}
        onMaxCreditsChange={setMaxCredits}
        search={search}
        onSearchChange={setSearch}
        onAiResults={(aiOffers) => setAiFilteredOffers(aiOffers)}
      />

      {bookingFeedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
            bookingFeedback.type === 'success'
              ? 'border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF]'
              : 'border-[#FF5E00]/40 bg-[#FF5E00]/10 text-[#FF5E00]'
          }`}
        >
          <span>{bookingFeedback.message}</span>
          <button
            type="button"
            onClick={() => setBookingFeedback(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Skill Stations Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60"
            />
          ))}
        </div>
      ) : isError ? (
        <HolographicCard accent="orange">
          <p className="text-sm text-[#FF5E00]">
            Unable to load skill stations:{' '}
            {error instanceof Error ? error.message : 'Backend unreachable'}
          </p>
        </HolographicCard>
      ) : offers.length === 0 ? (
        <HolographicCard accent="cyan">
          <div className="py-8 text-center">
            <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#00F0FF]/60" />
            <p className="text-sm text-slate-300">
              No active Holographic Skill Stations match your current filters.
            </p>
          </div>
        </HolographicCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer, idx) => (
            <motion.div
              key={offer.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04 }}
            >
              <HolographicCard accent="cyan" interactive className="flex h-full flex-col justify-between">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-md border border-[#00F0FF]/30 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#00F0FF]">
                      {offer.category}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#FF5E00]">
                      <Coins className="h-3.5 w-3.5" />
                      {offer.credit_cost} CR
                    </span>
                  </div>

                  <h2 className="font-display text-base font-bold text-white">
                    {offer.title}
                  </h2>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-400">
                    {offer.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-slate-800/80 pt-3">
                  <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="h-3.5 w-3.5 text-[#00F0FF]" />
                      {offer.duration_minutes} min
                    </span>
                    <span className="truncate font-mono text-[11px]">
                      {offer.availability_tags.slice(0, 2).join(' · ') || 'Flexible'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!user || user.id === offer.mentor_id}
                    onClick={() => {
                      play('buttonClick');
                      setBookingFeedback(null);
                      setSelectedOffer(offer);
                    }}
                    className="w-full rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/15 py-2 font-display text-xs font-semibold tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {!user
                      ? 'Sign In to Book'
                      : user.id === offer.mentor_id
                        ? 'Your Station'
                        : 'Reserve Learning Pod'}
                  </button>
                </div>
              </HolographicCard>
            </motion.div>
          ))}
        </div>
      )}

      {/* Booking Modal */}
      {selectedOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <HolographicCard accent="cyan" className="w-full max-w-md">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                LOCK ESCROW &amp; SCHEDULE
              </h3>
              <button
                type="button"
                onClick={() => {
                  play('buttonClick');
                  setSelectedOffer(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm font-medium text-[#00F0FF]">{selectedOffer.title}</p>
            <p className="mt-1 font-mono text-xs text-slate-400">
              Cost: {selectedOffer.credit_cost} CR · Duration:{' '}
              {selectedOffer.duration_minutes} min
            </p>

            <form onSubmit={handleConfirmBooking} className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  Session Date &amp; Time
                </span>
                <input
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-sm text-white outline-none focus:border-[#00F0FF]"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    play('buttonClick');
                    setSelectedOffer(null);
                  }}
                  className="flex-1 rounded-lg border border-slate-700 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookMutation.isPending}
                  className="flex-1 rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-2 font-display text-xs font-bold text-[#00F0FF] uppercase hover:bg-[#00F0FF]/30 disabled:opacity-50"
                >
                  {bookMutation.isPending ? 'Locking...' : 'Confirm & Lock'}
                </button>
              </div>
            </form>
          </HolographicCard>
        </div>
      )}
    </div>
  );
}
