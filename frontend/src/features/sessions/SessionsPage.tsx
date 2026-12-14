import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CalendarClock, Lock, Star, X } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';
import type { Booking } from '../../types/domain.ts';
import { BookingRefundButton } from '../bookings/BookingRefundButton.tsx';

export function SessionsPage() {
  const activeMemberId = useAuthStore((s) => s.activeMemberId);
  const activeOverlay = useOverlayStore((s) => s.activeOverlay);
  const openOverlay = useOverlayStore((s) => s.openOverlay);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);
  const { play } = useSound();
  const queryClient = useQueryClient();

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (reviewTarget && activeOverlay !== 'review-modal') {
      setReviewTarget(null);
    }
  }, [activeOverlay, reviewTarget]);

  useEffect(() => {
    if (!reviewTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        play('buttonClick');
        setReviewTarget(null);
        closeOverlay('review-modal');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [reviewTarget, closeOverlay, play]);

  const { data, isLoading } = useQuery({
    queryKey: ['bookings', activeMemberId],
    queryFn: () => apiRequest<{ bookings: Booking[] }>('/api/bookings/me'),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['offers'] });
    void queryClient.invalidateQueries({ queryKey: ['wallet'] });
    void queryClient.invalidateQueries({ queryKey: ['demo-members'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const completeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{
        booking: Booking;
        release: { learnerXpAwarded: number; mentorXpAwarded: number };
      }>(`/api/bookings/${id}/complete`, { method: 'PATCH' }),
    onSuccess: (res) => {
      play('sessionCompleted');
      play('creditEarned');
      play('levelUp');
      setFeedback({
        type: 'success',
        text: `Session completed! ${res.booking.credits_locked} CR transferred to mentor & +${res.release.mentorXpAwarded} / +${res.release.learnerXpAwarded} XP awarded.`,
      });
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Completion failed',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{
        booking: Booking;
        refund: { refundPercentage: number; refundAmount: number };
      }>(`/api/bookings/${id}/cancel`, { method: 'PATCH' }),
    onSuccess: (res) => {
      play('refund');
      setFeedback({
        type: 'success',
        text: `Session cancelled — ${res.refund.refundPercentage}% refund (${res.refund.refundAmount} CR) returned and slot reopened.`,
      });
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cancellation failed',
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: {
      bookingId: string;
      rating: number;
      comment?: string;
    }) =>
      apiRequest<{ averageRating: number }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      play('bookingSuccess');
      setFeedback({
        type: 'success',
        text: `Rating submitted! Offer average rating updated to ${res.averageRating.toFixed(1)}★.`,
      });
      setReviewTarget(null);
      setComment('');
      setRating(5);
      closeOverlay('review-modal');
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Review failed',
      });
    },
  });

  const bookings = data?.bookings ?? [];
  const incoming = bookings.filter((b) => b.mentor_id === activeMemberId);
  const outgoing = bookings.filter((b) => b.learner_id === activeMemberId);

  const handleReviewSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    play('buttonClick');
    reviewMutation.mutate({
      bookingId: reviewTarget.id,
      rating,
      comment: comment.trim() || undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs tracking-widest text-[#00F0FF] uppercase">
          Bookings &amp; Live Pods
        </span>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          SESSIONS COMMAND
        </h1>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF]'
              : 'border-[#FF5E00]/40 bg-[#FF5E00]/10 text-[#FF5E00]'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Teaching Queue (Mentor) */}
          <HolographicCard accent="orange">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#FF5E00] uppercase">
                Teaching Queue (Mentor)
              </h2>
              <span className="font-mono text-xs text-slate-400">
                {incoming.length}
              </span>
            </div>

            {incoming.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No incoming learner bookings for this member yet.
              </p>
            ) : (
              <div className="space-y-3">
                {incoming.map((b) => {
                  const hasEnded =
                    Date.now() >= new Date(b.end_at).getTime();
                  return (
                    <div
                      key={b.id}
                      className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-white">
                          {b.offer_title ?? b.offer_id}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                          {b.status}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-400">
                        <span>ID: {b.id}</span>
                        <span className="font-bold text-[#FF5E00]">
                          {b.credits_locked} CR
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5 text-[#00F0FF]" />
                        {new Date(b.scheduled_at).toLocaleString()}
                      </div>

                      {b.status === 'Booked' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              play('buttonClick');
                              completeMutation.mutate(b.id);
                            }}
                            title={
                              hasEnded
                                ? 'Mark session Completed and transfer credits'
                                : 'Unlocks after scheduled end time passes'
                            }
                            className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                              hasEnded
                                ? 'border-[#FF5E00]/50 bg-[#FF5E00]/20 text-[#FF5E00] hover:bg-[#FF5E00]/30'
                                : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-[#FF5E00]/40'
                            }`}
                          >
                            {hasEnded ? (
                              <Award className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            Complete &amp; Claim
                          </button>

                          <BookingRefundButton
                            booking={b}
                            disabled={cancelMutation.isPending}
                            onCancel={(id) => cancelMutation.mutate(id)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </HolographicCard>

          {/* Learning Pods (Learner) */}
          <HolographicCard accent="cyan">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#00F0FF] uppercase">
                Learning Pods (Learner)
              </h2>
              <span className="font-mono text-xs text-slate-400">
                {outgoing.length}
              </span>
            </div>

            {outgoing.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No booked learning sessions for this member yet.
              </p>
            ) : (
              <div className="space-y-3">
                {outgoing.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-white">
                        {b.offer_title ?? b.offer_id}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        {b.status}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>ID: {b.id}</span>
                      <span className="font-bold text-[#00F0FF]">
                        {b.credits_locked} CR
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-slate-400">
                      <CalendarClock className="h-3.5 w-3.5 text-[#00F0FF]" />
                      {new Date(b.scheduled_at).toLocaleString()}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {b.status === 'Booked' && (
                        <BookingRefundButton
                          booking={b}
                          disabled={cancelMutation.isPending}
                          onCancel={(id) => cancelMutation.mutate(id)}
                        />
                      )}
                      {b.status === 'Completed' && !b.has_review && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            setReviewTarget(b);
                            openOverlay('review-modal');
                          }}
                          className="flex items-center gap-1 rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/15 px-2.5 py-1 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/25"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Rate Session (1–5★)
                        </button>
                      )}
                      {b.status === 'Completed' && b.has_review && (
                        <span className="font-mono text-[11px] text-[#00F0FF]">
                          ★ Rating Submitted
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HolographicCard>
        </div>
      )}

      {/* Rating Modal */}
      {reviewTarget && (
        <div
          onClick={() => {
            play('buttonClick');
            setReviewTarget(null);
            closeOverlay('review-modal');
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <HolographicCard
            accent="cyan"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white uppercase">
                Rate Completed Session
              </h3>
              <button
                type="button"
                onClick={() => {
                  setReviewTarget(null);
                  closeOverlay('review-modal');
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <span className="mb-1.5 block text-xs text-slate-300">
                  Rating (1–5)
                </span>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        play('buttonClick');
                        setRating(star);
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs ${
                        rating >= star
                          ? 'border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF]'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      {star}★
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs text-slate-300">
                  Comment (optional)
                </span>
                <textarea
                  id="session-review-comment"
                  name="reviewComment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how this mentoring session helped you level up..."
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] p-2.5 text-sm text-white outline-none focus:border-[#00F0FF]"
                />
              </label>

              <button
                type="submit"
                disabled={reviewMutation.isPending}
                className="w-full rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-2 font-display text-xs font-bold text-[#00F0FF] uppercase hover:bg-[#00F0FF]/30 disabled:opacity-50"
              >
                {reviewMutation.isPending ? 'Transmitting...' : 'Submit Rating'}
              </button>
            </form>
          </HolographicCard>
        </div>
      )}
    </div>
  );
}
