import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Bot,
  CalendarClock,
  Clock,
  Coins,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';
import type { Booking, OfferTimeSlot, SkillOffer } from '../../types/domain.ts';
import { useAiAssistantDrawer } from '../ai-assistant/AiMentorAssistant.tsx';
import {
  SmartSearchBar,
  type OfferSortOption,
} from '../ai-assistant/SmartSearchBar.tsx';

const CATEGORIES = [
  'All',
  'Full-Stack',
  'AI & ML',
  'System Design',
  'UI/UX',
  'DevOps',
  'Audio & 3D',
  'Music & Creative',
];

function getOpenSlots(offer: SkillOffer): OfferTimeSlot[] {
  const nowMs = Date.now();
  return (offer.time_slots ?? []).filter(
    (s) => !s.is_booked && new Date(s.start_time).getTime() > nowMs
  );
}

export function MarketplacePage() {
  const [category, setCategory] = useState('All');
  const [level, setLevel] = useState('All');
  const [sort, setSort] = useState<OfferSortOption>('newest');
  const [search, setSearch] = useState('');
  const [aiFilteredOffers, setAiFilteredOffers] = useState<SkillOffer[] | null>(
    null
  );
  const [selectedOffer, setSelectedOffer] = useState<SkillOffer | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [bookingFeedback, setBookingFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const activeMemberId = useAuthStore((s) => s.activeMemberId);
  const activeOverlay = useOverlayStore((s) => s.activeOverlay);
  const openOverlay = useOverlayStore((s) => s.openOverlay);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);
  const { play } = useSound();
  const openAiDrawer = useAiAssistantDrawer().open;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (selectedOffer && activeOverlay !== 'booking-modal') {
      setSelectedOffer(null);
    }
  }, [activeOverlay, selectedOffer]);

  useEffect(() => {
    if (!selectedOffer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        play('buttonClick');
        setSelectedOffer(null);
        closeOverlay('booking-modal');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOffer, closeOverlay, play]);

  const queryParams = new URLSearchParams();
  if (category !== 'All') queryParams.set('category', category);
  if (level !== 'All') queryParams.set('level', level);
  if (sort !== 'newest') queryParams.set('sort', sort);
  if (search.trim()) queryParams.set('q', search.trim());

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['offers', category, level, sort, search],
    queryFn: () =>
      apiRequest<{ offers: SkillOffer[] }>(
        `/api/offers${queryParams.toString() ? `?${queryParams.toString()}` : ''}`
      ),
  });

  const bookMutation = useMutation({
    mutationFn: (payload: { offerId: string; slotId: string }) =>
      apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      play('bookingSuccess');
      play('creditDeducted');
      setBookingFeedback({
        type: 'success',
        message: `Booked! ID: ${res.booking.id} · ${res.booking.credits_locked} CR deducted.`,
      });
      setSelectedOffer(null);
      setSelectedSlotId('');
      closeOverlay('booking-modal');
      void queryClient.invalidateQueries({ queryKey: ['offers'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['demo-members'] });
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
    if (!selectedOffer || !selectedSlotId) return;
    play('buttonClick');
    bookMutation.mutate({ offerId: selectedOffer.id, slotId: selectedSlotId });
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
            Browse mentor pods, pick a concrete time slot, and exchange credits in the Arena.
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

      <SmartSearchBar
        categories={CATEGORIES}
        category={category}
        onCategoryChange={setCategory}
        level={level}
        onLevelChange={setLevel}
        sort={sort}
        onSortChange={setSort}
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

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60"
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
          {offers.map((offer, idx) => {
            const openSlots = getOpenSlots(offer);
            const isFullyBooked = openSlots.length === 0;
            const isOwnOffer = activeMemberId === offer.mentor_id;

            return (
              <motion.div
                key={offer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.03 }}
              >
                <HolographicCard
                  accent={isFullyBooked ? 'neutral' : 'cyan'}
                  interactive={!isFullyBooked}
                  className="flex h-full flex-col justify-between"
                >
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md border border-[#00F0FF]/30 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#00F0FF]">
                          {offer.category}
                        </span>
                        <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                          {offer.level}
                        </span>
                      </div>

                      <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#FF5E00]">
                        <Coins className="h-3.5 w-3.5" />
                        {offer.credit_cost} CR
                      </span>
                    </div>

                    <h2 className="font-display text-base font-bold text-white">
                      {offer.title}
                    </h2>

                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                      <span className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-[#00F0FF]" />
                        {offer.mentor_name ?? offer.mentor_username ?? 'Mentor'}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[#00F0FF]">
                        <Star className="h-3.5 w-3.5 fill-[#00F0FF]" />
                        {offer.rating_count > 0
                          ? `${offer.average_rating.toFixed(1)} (${offer.rating_count})`
                          : 'New'}
                      </span>
                    </div>

                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-400">
                      {offer.description}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-800/80 pt-3">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="h-3.5 w-3.5 text-[#00F0FF]" />
                        {offer.duration_minutes} min
                      </span>

                      {isFullyBooked ? (
                        <span className="rounded border border-[#FF5E00]/50 bg-[#FF5E00]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FF5E00]">
                          Fully Booked
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-[#00F0FF]">
                          {openSlots.length} open{' '}
                          {openSlots.length === 1 ? 'slot' : 'slots'}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isFullyBooked || isOwnOffer}
                      onClick={() => {
                        play('buttonClick');
                        setBookingFeedback(null);
                        setSelectedOffer(offer);
                        setSelectedSlotId(openSlots[0]?.id ?? '');
                        openOverlay('booking-modal');
                      }}
                      className="w-full rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/15 py-2 font-display text-xs font-semibold tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/25 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800/60 disabled:text-slate-400"
                    >
                      {isFullyBooked
                        ? 'Fully Booked'
                        : isOwnOffer
                          ? 'Your Station'
                          : 'Select Time Slot'}
                    </button>
                  </div>
                </HolographicCard>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Concrete Time Slot Booking Modal */}
      {selectedOffer && (
        <div
          onClick={() => {
            play('buttonClick');
            setSelectedOffer(null);
            closeOverlay('booking-modal');
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <HolographicCard
            accent="cyan"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                CHOOSE TIME SLOT
              </h3>
              <button
                type="button"
                onClick={() => {
                  play('buttonClick');
                  setSelectedOffer(null);
                  closeOverlay('booking-modal');
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm font-medium text-[#00F0FF]">
              {selectedOffer.title}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-400">
              Cost: {selectedOffer.credit_cost} CR · Duration:{' '}
              {selectedOffer.duration_minutes} min · {selectedOffer.level}
            </p>

            <form onSubmit={handleConfirmBooking} className="mt-4 space-y-4">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-300">
                  Available Time Slots (Next 7 Days)
                </span>
                {getOpenSlots(selectedOffer).map((slot) => (
                  <label
                    key={slot.id}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border p-2.5 text-xs transition ${
                      selectedSlotId === slot.id
                        ? 'border-[#00F0FF] bg-[#00F0FF]/15 text-white'
                        : 'border-slate-700 bg-[#07090E] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-mono">
                      <CalendarClock className="h-3.5 w-3.5 text-[#00F0FF]" />
                      {new Date(slot.start_time).toLocaleString()}
                    </span>
                    <input
                      id={`booking-slot-${slot.id}`}
                      type="radio"
                      name="slotId"
                      value={slot.id}
                      checked={selectedSlotId === slot.id}
                      onChange={() => {
                        play('buttonClick');
                        setSelectedSlotId(slot.id);
                      }}
                      className="accent-[#00F0FF]"
                    />
                  </label>
                ))}
              </div>

              {bookingFeedback?.type === 'error' && (
                <div className="rounded-lg border border-[#FF5E00]/40 bg-[#FF5E00]/10 p-2.5 text-xs text-[#FF5E00]">
                  {bookingFeedback.message}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    play('buttonClick');
                    setSelectedOffer(null);
                    closeOverlay('booking-modal');
                  }}
                  className="flex-1 rounded-lg border border-slate-700 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedSlotId || bookMutation.isPending}
                  className="flex-1 rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-2 font-display text-xs font-bold text-[#00F0FF] uppercase hover:bg-[#00F0FF]/30 disabled:opacity-50"
                >
                  {bookMutation.isPending
                    ? 'Booking...'
                    : `Book (${selectedOffer.credit_cost} CR)`}
                </button>
              </div>
            </form>
          </HolographicCard>
        </div>
      )}
    </div>
  );
}
