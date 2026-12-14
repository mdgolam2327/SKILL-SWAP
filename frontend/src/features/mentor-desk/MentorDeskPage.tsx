import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Plus, Power, Sparkles } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { SkillLevel, SkillOffer } from '../../types/domain.ts';

const CATEGORIES = [
  'Full-Stack',
  'AI & ML',
  'System Design',
  'UI/UX',
  'DevOps',
  'Audio & 3D',
  'Music & Creative',
];

export function MentorDeskPage() {
  const activeMemberId = useAuthStore((s) => s.activeMemberId);
  const { play } = useSound();
  const queryClient = useQueryClient();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Full-Stack');
  const [level, setLevel] = useState<SkillLevel>('Beginner');
  const [creditCost, setCreditCost] = useState(3);
  const [durationMinutes, setDurationMinutes] = useState<30 | 60>(30);
  const [tagsText, setTagsText] = useState('Weekend, Evening');
  const [aiNotes, setAiNotes] = useState('');
  const [aiShimmer, setAiShimmer] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['my-offers', activeMemberId],
    queryFn: () => apiRequest<{ offers: SkillOffer[] }>('/api/offers/mine'),
  });

  const myOffers = data?.offers ?? [];

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('Full-Stack');
    setLevel('Beginner');
    setCreditCost(3);
    setDurationMinutes(30);
    setTagsText('Weekend, Evening');
  };

  const invalidateOffers = () => {
    void queryClient.invalidateQueries({ queryKey: ['my-offers'] });
    void queryClient.invalidateQueries({ queryKey: ['offers'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      description: string;
      category: string;
      level: SkillLevel;
      creditCost: number;
      durationMinutes: 30 | 60;
      availabilityTags: string[];
    }) =>
      apiRequest('/api/offers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      play('bookingSuccess');
      setStatusMessage(
        'Skill Station deployed with 3 upcoming time slots over the next 7 days!'
      );
      resetForm();
      invalidateOffers();
    },
    onError: (err) => {
      play('bookingFailed');
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to create offer'
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Record<string, unknown>;
    }) =>
      apiRequest(`/api/offers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      play('bookingSuccess');
      setStatusMessage('Skill Station updated.');
      resetForm();
      invalidateOffers();
    },
    onError: (err) => {
      play('bookingFailed');
      setStatusMessage(err instanceof Error ? err.message : 'Update failed');
    },
  });

  const generateMutation = useMutation({
    mutationFn: (notes: string) =>
      apiRequest<{
        draft: {
          title: string;
          description: string;
          category: string;
          level: SkillLevel;
          suggestedCreditCost: number;
          suggestedDurationMinutes: 30 | 60;
          availabilityTags: string[];
        };
      }>('/api/ai/generate-offer', {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }),
    onSuccess: ({ draft }) => {
      play('notification');
      setTitle(draft.title);
      setDescription(draft.description);
      if (CATEGORIES.includes(draft.category)) {
        setCategory(draft.category);
      }
      setLevel(draft.level);
      setCreditCost(Math.min(5, Math.max(1, draft.suggestedCreditCost)));
      setDurationMinutes(draft.suggestedDurationMinutes === 60 ? 60 : 30);
      if (draft.availabilityTags?.length) {
        setTagsText(draft.availabilityTags.join(', '));
      }
      setAiShimmer(true);
      setStatusMessage('AI generated your Skill Station draft!');
      setTimeout(() => setAiShimmer(false), 1200);
    },
    onError: (err) => {
      play('bookingFailed');
      setStatusMessage(
        err instanceof Error ? err.message : 'AI generation failed'
      );
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    play('buttonClick');
    const availabilityTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingId) {
      updateMutation.mutate({
        id: editingId,
        payload: {
          title,
          description,
          category,
          level,
          creditCost: Number(creditCost),
          durationMinutes,
          availabilityTags,
        },
      });
    } else {
      createMutation.mutate({
        title,
        description,
        category,
        level,
        creditCost: Number(creditCost),
        durationMinutes,
        availabilityTags,
      });
    }
  };

  const startEdit = (offer: SkillOffer) => {
    play('buttonClick');
    setEditingId(offer.id);
    setTitle(offer.title);
    setDescription(offer.description);
    setCategory(offer.category);
    setLevel(offer.level);
    setCreditCost(offer.credit_cost);
    setDurationMinutes(offer.duration_minutes);
    setTagsText(offer.availability_tags.join(', '));
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs tracking-widest text-[#FF5E00] uppercase">
          Teaching &amp; Energy Hub
        </span>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          MENTOR DESK
        </h1>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#FF5E00]/40 bg-[#FF5E00]/10 px-4 py-3 text-xs text-[#FF5E00]">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_1fr]">
        <HolographicCard
          accent="orange"
          className={
            aiShimmer
              ? 'ring-2 ring-[#00F0FF]/70 shadow-[0_0_32px_rgba(0,240,255,0.35)] transition-all'
              : ''
          }
        >
          <h2 className="mb-4 flex items-center gap-2 font-display text-sm font-bold text-white uppercase">
            <Plus className="h-4 w-4 text-[#FF5E00]" />
            {editingId ? 'Edit Skill Station' : 'Deploy New Skill Station'}
          </h2>

          {/* AI Offer Description Writer */}
          <div className="mb-4 rounded-lg border border-[#00F0FF]/30 bg-[#07090E]/80 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#00F0FF] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                AI Offer Writer
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="mentor-ai-notes"
                name="mentorAiNotes"
                type="text"
                value={aiNotes}
                onChange={(e) => setAiNotes(e.target.value)}
                placeholder='Rough notes: e.g. "teach react hooks 60 mins intermediate"'
                className="flex-1 rounded-lg border border-slate-700 bg-[#0F1420] px-3 py-1.5 text-xs text-white outline-none focus:border-[#00F0FF]"
              />
              <button
                type="button"
                disabled={aiNotes.trim().length < 5 || generateMutation.isPending}
                onClick={() => {
                  play('buttonClick');
                  generateMutation.mutate(aiNotes.trim());
                }}
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#00F0FF]/45 bg-[#00F0FF]/15 px-3 py-1.5 font-display text-[11px] font-bold text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/25 disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generateMutation.isPending
                  ? 'Generating...'
                  : 'Generate with AI'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-300">
                Station Title
              </span>
              <input
                id="offer-title"
                name="offerTitle"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="React 19 Architecture & Hooks Lab"
                className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-3 py-2 text-sm text-white outline-none focus:border-[#FF5E00]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-300">
                Description
              </span>
              <textarea
                id="offer-description"
                name="offerDescription"
                rows={3}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What will learners master in this session?"
                className="w-full rounded-lg border border-slate-700 bg-[#07090E] p-2.5 text-sm text-white outline-none focus:border-[#FF5E00]"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-300">
                  Category
                </span>
                <select
                  id="offer-category"
                  name="offerCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-2.5 py-2 text-sm text-white outline-none focus:border-[#FF5E00]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-300">Level</span>
                <select
                  id="offer-level"
                  name="offerLevel"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as SkillLevel)}
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-2.5 py-2 text-sm text-white outline-none focus:border-[#FF5E00]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-300">
                  Credit Cost (1–5 CR)
                </span>
                <input
                  id="offer-credit-cost"
                  name="offerCreditCost"
                  type="number"
                  min={1}
                  max={5}
                  required
                  value={creditCost}
                  onChange={(e) => setCreditCost(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-sm text-white outline-none focus:border-[#FF5E00]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-300">
                  Duration (30 or 60 min)
                </span>
                <select
                  id="offer-duration"
                  name="offerDuration"
                  value={durationMinutes}
                  onChange={(e) =>
                    setDurationMinutes(Number(e.target.value) === 60 ? 60 : 30)
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-2.5 py-2 font-mono text-sm text-white outline-none focus:border-[#FF5E00]"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-300">
                Availability Tags (comma-separated)
              </span>
              <input
                id="offer-availability-tags"
                name="offerAvailabilityTags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#07090E] px-3 py-2 text-sm text-white outline-none focus:border-[#FF5E00]"
              />
            </label>

            <div className="flex gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    play('buttonClick');
                    resetForm();
                  }}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                className="flex-1 rounded-lg border border-[#FF5E00]/50 bg-[#FF5E00]/20 py-2.5 font-display text-xs font-bold text-[#FF5E00] uppercase hover:bg-[#FF5E00]/30 disabled:opacity-50"
              >
                {editingId ? 'Save Station Changes' : 'Deploy Station'}
              </button>
            </div>
          </form>
        </HolographicCard>

        <HolographicCard accent="neutral">
          <h2 className="mb-4 font-display text-sm font-bold text-white uppercase">
            Your Deployed Stations ({myOffers.length})
          </h2>

          {isLoading ? (
            <div className="h-32 animate-pulse rounded-lg bg-slate-800/50" />
          ) : myOffers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              This demo member has not deployed any Skill Stations yet.
            </p>
          ) : (
            <div className="space-y-3">
              {myOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-semibold text-white">
                        {offer.title}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {offer.category} · {offer.level} · {offer.credit_cost} CR ·{' '}
                        {offer.duration_minutes}m
                      </div>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                        offer.is_active
                          ? 'bg-[#00F0FF]/15 text-[#00F0FF]'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {offer.is_active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(offer)}
                      className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-[#00F0FF] hover:text-[#00F0FF]"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        play('buttonClick');
                        updateMutation.mutate({
                          id: offer.id,
                          payload: { isActive: !offer.is_active },
                        });
                      }}
                      className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-[#FF5E00] hover:text-[#FF5E00]"
                    >
                      <Power className="h-3 w-3" />
                      {offer.is_active ? 'Pause' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </HolographicCard>
      </div>
    </div>
  );
}
