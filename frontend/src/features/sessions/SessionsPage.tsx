import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { supabase } from '../../lib/supabase.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { Booking } from '../../types/domain.ts';

export function SessionsPage() {
  const { user } = useAuthStore();
  const { play } = useSound();
  const queryClient = useQueryClient();

  const [feedback, setFeedback] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['bookings', user?.id],
    enabled: Boolean(user?.id && supabase),
    queryFn: async () => {
      const { data, error } = await supabase!
        .from('bookings')
        .select('*')
        .order('scheduled_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as Booking[];
    },
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['wallet'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/bookings/${id}/confirm`, { method: 'PATCH' }),
    onSuccess: () => {
      play('bookingSuccess');
      setFeedback('Booking confirmed! Learner has been notified.');
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback(err instanceof Error ? err.message : 'Confirm failed');
    },
  });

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
      setFeedback(
        `Session completed! Credits released & +${res.release.mentorXpAwarded} / +${res.release.learnerXpAwarded} XP awarded.`
      );
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback(err instanceof Error ? err.message : 'Completion failed');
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
      setFeedback(
        `Session cancelled — ${res.refund.refundPercentage}% refund (${res.refund.refundAmount} CR) processed.`
      );
      invalidateAll();
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback(err instanceof Error ? err.message : 'Cancellation failed');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { bookingId: string; rating: number; comment?: string }) =>
      apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      play('bookingSuccess');
      setFeedback('Review submitted! Thank you for strengthening the Arena.');
      setReviewTarget(null);
      setComment('');
      setRating(5);
      void queryClient.invalidateQueries({ queryKey: ['reviews'] });
    },
    onError: (err) => {
      play('bookingFailed');
      setFeedback(err instanceof Error ? err.message : 'Review failed');
    },
  });

  if (!user) {
    return (
      <HolographicCard accent="cyan">
        <p className="text-sm text-slate-300">
          Sign in to manage your mentoring requests and learning sessions.
        </p>
      </HolographicCard>
    );
  }

  const incoming = bookings.filter((b) => b.mentor_id === user.id);
  const outgoing = bookings.filter((b) => b.learner_id === user.id);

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
        <div className="flex items-center justify-between rounded-xl border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-4 py-3 text-xs text-[#00F0FF]">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Incoming Mentor Requests */}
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
                No incoming learner bookings yet.
              </p>
            ) : (
              <div className="space-y-3">
                {incoming.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#FF5E00]">
                        {b.credits_locked} CR
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        {b.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-slate-400">
                      <CalendarClock className="h-3.5 w-3.5 text-[#00F0FF]" />
                      {new Date(b.scheduled_at).toLocaleString()}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {b.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            confirmMutation.mutate(b.id);
                          }}
                          className="flex items-center gap-1 rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/15 px-2.5 py-1 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/25"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm
                        </button>
                      )}
                      {b.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            completeMutation.mutate(b.id);
                          }}
                          className="flex items-center gap-1 rounded-md border border-[#FF5E00]/50 bg-[#FF5E00]/20 px-2.5 py-1 text-xs font-medium text-[#FF5E00] hover:bg-[#FF5E00]/30"
                        >
                          <Award className="h-3.5 w-3.5" />
                          Complete &amp; Claim
                        </button>
                      )}
                      {(b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            cancelMutation.mutate(b.id);
                          }}
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-[#FF5E00] hover:text-[#FF5E00]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HolographicCard>

          {/* Outgoing Learner Sessions */}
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
                No booked learning sessions yet.
              </p>
            ) : (
              <div className="space-y-3">
                {outgoing.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#00F0FF]">
                        {b.credits_locked} CR LOCKED
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        {b.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-slate-400">
                      <CalendarClock className="h-3.5 w-3.5 text-[#00F0FF]" />
                      {new Date(b.scheduled_at).toLocaleString()}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            cancelMutation.mutate(b.id);
                          }}
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-[#FF5E00] hover:text-[#FF5E00]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel &amp; Refund
                        </button>
                      )}
                      {b.status === 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => {
                            play('buttonClick');
                            setReviewTarget(b);
                          }}
                          className="flex items-center gap-1 rounded-md border border-[#00F0FF]/40 bg-[#00F0FF]/15 px-2.5 py-1 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/25"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Leave Review
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HolographicCard>
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <HolographicCard accent="cyan" className="w-full max-w-md">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white uppercase">
                Submit Session Review
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <span className="mb-1.5 block text-xs text-slate-300">Rating</span>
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
                <span className="mb-1.5 block text-xs text-slate-300">Comment</span>
                <textarea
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
                {reviewMutation.isPending ? 'Transmitting...' : 'Submit Review'}
              </button>
            </form>
          </HolographicCard>
        </div>
      )}
    </div>
  );
}
