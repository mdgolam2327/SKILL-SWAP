import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, Clock, Coins, Send, Sparkles, X } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';
import type { Booking, SkillOffer } from '../../types/domain.ts';

export function useAiAssistantDrawer() {
  const isOpen = useOverlayStore((s) => s.activeOverlay === 'ai-mentor');
  const openOverlay = useOverlayStore((s) => s.openOverlay);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);
  return {
    isOpen,
    open: () => openOverlay('ai-mentor'),
    close: () => closeOverlay('ai-mentor'),
  };
}

interface MentorMatchItem {
  offer: SkillOffer;
  reasoning: string;
}

export function AiMentorAssistant() {
  const { isOpen, close } = useAiAssistantDrawer();
  const activeMemberId = useAuthStore((s) => s.activeMemberId);
  const { play } = useSound();
  const queryClient = useQueryClient();

  const [goal, setGoal] = useState('');
  const [matches, setMatches] = useState<MentorMatchItem[]>([]);
  const [bookingOfferId, setBookingOfferId] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const matchMutation = useMutation({
    mutationFn: (learnerGoal: string) =>
      apiRequest<{ recommendations: MentorMatchItem[]; provider: string }>(
        '/api/ai/mentor-match',
        {
          method: 'POST',
          body: JSON.stringify({ goal: learnerGoal }),
        }
      ),
    onSuccess: (res) => {
      play('notification');
      setMatches(res.recommendations);
      if (res.recommendations.length === 0) {
        setStatusMsg({
          type: 'error',
          text: 'No matching active Skill Stations found for that goal yet.',
        });
      } else {
        setStatusMsg(null);
      }
    },
    onError: (err) => {
      play('bookingFailed');
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI Matchmaker unavailable',
      });
    },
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
      setBookingOfferId(null);
      setSelectedSlotId('');
      setStatusMsg({
        type: 'success',
        text: `Booked! ID: ${res.booking.id} · ${res.booking.credits_locked} CR deducted.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['offers'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['demo-members'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      play('bookingFailed');
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Booking failed',
      });
    },
  });

  useEffect(() => {
    if (!isOpen) {
      const timer = window.setTimeout(() => {
        setBookingOfferId(null);
      }, 300);
      return () => window.clearTimeout(timer);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        play('buttonClick');
        close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, close, play]);

  const handleAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!goal.trim()) return;
    play('buttonClick');
    setStatusMsg(null);
    matchMutation.mutate(goal.trim());
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ease-out ${
        isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div
        aria-hidden="true"
        onClick={() => {
          play('buttonClick');
          close();
        }}
        className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Mentor Matchmaker"
        className={`relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#00F0FF]/30 bg-[#07090E]/95 p-5 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
        }`}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                AI MENTOR MATCHMAKER
              </h2>
              <p className="font-mono text-[10px] text-[#00F0FF]">
                EN / বাংলা MULTILINGUAL GUIDANCE
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              play('buttonClick');
              close();
            }}
            aria-label="Close AI Mentor Assistant"
            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-[#00F0FF]/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAsk} className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs text-slate-300">
              Describe what you want to learn (English or বাংলা)
            </span>
            <textarea
              id="ai-mentor-goal"
              name="aiMentorGoal"
              rows={3}
              required
              minLength={3}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder='e.g. "I want to learn React hooks" or "আমি TypeScript এবং System Design শিখতে চাই"'
              className="w-full rounded-lg border border-slate-700 bg-[#0F1420] p-3 text-sm text-white outline-none focus:border-[#00F0FF]"
            />
          </label>

          <button
            type="submit"
            disabled={matchMutation.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-2.5 font-display text-xs font-bold tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {matchMutation.isPending
              ? 'Scanning Skill Stations...'
              : 'Find Top 3 Mentors'}
          </button>
        </form>

        {statusMsg && (
          <div
            className={`mt-4 rounded-lg border px-3 py-2.5 text-xs ${
              statusMsg.type === 'success'
                ? 'border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF]'
                : 'border-[#FF5E00]/40 bg-[#FF5E00]/10 text-[#FF5E00]'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="mt-5 flex-1 space-y-3 overflow-y-auto pr-1">
          {matches.map((item) => {
            const openSlots = (item.offer.time_slots ?? []).filter(
              (s) =>
                !s.is_booked && new Date(s.start_time).getTime() > Date.now()
            );
            const isFullyBooked = openSlots.length === 0;
            const isOwnOffer = activeMemberId === item.offer.mentor_id;

            return (
              <HolographicCard key={item.offer.id} accent="cyan" className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border border-[#00F0FF]/30 bg-[#00F0FF]/10 px-2 py-0.5 font-mono text-[10px] text-[#00F0FF]">
                    {item.offer.category} · {item.offer.level}
                  </span>
                  <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#FF5E00]">
                    <Coins className="h-3.5 w-3.5" />
                    {item.offer.credit_cost} CR
                  </span>
                </div>

                <h3 className="mt-2 font-display text-sm font-bold text-white">
                  {item.offer.title}
                </h3>

                <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-slate-300">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00F0FF]" />
                  <span>{item.reasoning}</span>
                </p>

                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="h-3 w-3 text-[#00F0FF]" />
                    {item.offer.duration_minutes} min
                  </span>

                  {bookingOfferId !== item.offer.id && (
                    <button
                      type="button"
                      disabled={isFullyBooked || isOwnOffer}
                      onClick={() => {
                        play('buttonClick');
                        setBookingOfferId(item.offer.id);
                        setSelectedSlotId(openSlots[0]?.id ?? '');
                      }}
                      className="rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/15 px-3 py-1 font-display text-[11px] font-semibold text-[#00F0FF] uppercase hover:bg-[#00F0FF]/25 disabled:opacity-40"
                    >
                      {isFullyBooked
                        ? 'Fully Booked'
                        : isOwnOffer
                          ? 'Your Station'
                          : 'Book Now'}
                    </button>
                  )}
                </div>

                {bookingOfferId === item.offer.id && (
                  <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                    <select
                      id={`ai-match-slot-${item.offer.id}`}
                      name="aiMatchSlotId"
                      aria-label="Select time slot"
                      value={selectedSlotId}
                      onChange={(e) => setSelectedSlotId(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-[#00F0FF]"
                    >
                      {openSlots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {new Date(slot.start_time).toLocaleString()}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          play('buttonClick');
                          setBookingOfferId(null);
                        }}
                        className="flex-1 rounded border border-slate-700 py-1 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!selectedSlotId || bookMutation.isPending}
                        onClick={() => {
                          play('buttonClick');
                          bookMutation.mutate({
                            offerId: item.offer.id,
                            slotId: selectedSlotId,
                          });
                        }}
                        className="flex-1 rounded border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-1 font-display text-xs font-bold text-[#00F0FF] uppercase disabled:opacity-50"
                      >
                        {bookMutation.isPending ? 'Booking...' : 'Confirm Slot'}
                      </button>
                    </div>
                  </div>
                )}
              </HolographicCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
