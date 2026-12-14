import { useQuery } from '@tanstack/react-query';
import { Award, ShieldCheck, Star, Zap } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { supabase } from '../../lib/supabase.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { Profile, Review } from '../../types/domain.ts';

export function ProfilePage() {
  const { user } = useAuthStore();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', user?.id],
    enabled: Boolean(user?.id && supabase),
    queryFn: async () => {
      const { data } = await supabase!
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .maybeSingle();
      return data as Profile | null;
    },
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', user?.id],
    enabled: Boolean(user?.id && supabase),
    queryFn: async () => {
      const { data } = await supabase!
        .from('reviews')
        .select('*')
        .eq('reviewee_id', user!.id)
        .order('created_at', { ascending: false });
      return (data ?? []) as Review[];
    },
  });

  if (!user) {
    return (
      <HolographicCard accent="cyan">
        <p className="text-sm text-slate-300">
          Sign in to view your Holographic Arena Badge, XP progression, and reviews.
        </p>
      </HolographicCard>
    );
  }

  const xp = profile?.xp_points ?? 0;
  const level = profile?.level ?? 1;
  const xpProgress = xp % 100;

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs tracking-widest text-[#00F0FF] uppercase">
          Operator Identity
        </span>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          ARENA PROFILE
        </h1>
      </div>

      {isLoading ? (
        <div className="h-44 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
          {/* Holographic Badge */}
          <HolographicCard accent="cyan">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF] glow-cyan">
                <ShieldCheck className="h-8 w-8" />
              </div>
              <div>
                <div className="font-display text-lg font-bold text-white">
                  {profile?.full_name || profile?.username || user.email}
                </div>
                <div className="font-mono text-xs text-[#00F0FF]">
                  @{profile?.username ?? 'operator'} · LEVEL {level}
                </div>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-400">
              {profile?.bio || 'Peer-to-peer learner & mentor in the SkillSwap Arena.'}
            </p>

            {/* XP Progress */}
            <div className="mt-5 rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 font-mono text-[#00F0FF]">
                  <Zap className="h-3.5 w-3.5" />
                  XP PROGRESSION
                </span>
                <span className="font-mono text-slate-300">
                  {xp} XP ({xpProgress}/100 to LVL {level + 1})
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-[#00F0FF] to-[#FF5E00] transition-all duration-300"
                  style={{ width: `${xpProgress}%` }}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 font-mono text-[11px] text-[#FF5E00] uppercase">
                  Teaching
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(profile?.skills_teaching ?? []).length === 0 ? (
                    <span className="text-xs text-slate-500">None listed</span>
                  ) : (
                    profile!.skills_teaching.map((skill) => (
                      <span
                        key={skill}
                        className="rounded border border-[#FF5E00]/30 bg-[#FF5E00]/10 px-2 py-0.5 text-[11px] text-[#FF5E00]"
                      >
                        {skill}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-mono text-[11px] text-[#00F0FF] uppercase">
                  Learning
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(profile?.skills_learning ?? []).length === 0 ? (
                    <span className="text-xs text-slate-500">None listed</span>
                  ) : (
                    profile!.skills_learning.map((skill) => (
                      <span
                        key={skill}
                        className="rounded border border-[#00F0FF]/30 bg-[#00F0FF]/10 px-2 py-0.5 text-[11px] text-[#00F0FF]"
                      >
                        {skill}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </HolographicCard>

          {/* Completed Session Reviews */}
          <HolographicCard accent="neutral">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#FF5E00]" />
                <h2 className="font-display text-sm font-bold text-white uppercase">
                  Completed Session Reviews
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {reviews.length} REVIEWS
              </span>
            </div>

            {reviews.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No reviews received yet. Complete sessions to earn ratings and XP!
              </p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-slate-800 bg-[#07090E]/80 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#00F0FF]">
                        <Star className="h-3.5 w-3.5 fill-[#00F0FF]" />
                        {rev.rating} / 5
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(rev.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </HolographicCard>
        </div>
      )}
    </div>
  );
}
