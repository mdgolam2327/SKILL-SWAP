import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Bot,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useSound } from '../../hooks/useSound.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';
import type {
  DemoMemberSummary,
  Notification,
  Profile,
  Wallet as WalletType,
} from '../../types/domain.ts';
import { AudioControlDeck } from '../effects/AudioControlDeck.tsx';

export function HudNavbar() {
  const { activeMemberId, setActiveMemberId } = useAuthStore();
  const { play } = useSound();
  const notifRef = useRef<HTMLDivElement | null>(null);
  const notifOpen = useOverlayStore((s) => s.activeOverlay === 'notifications');
  const toggleOverlay = useOverlayStore((s) => s.toggleOverlay);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!notifOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        closeOverlay('notifications');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlay('notifications');
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen, closeOverlay]);

  const { data: membersData } = useQuery({
    queryKey: ['demo-members'],
    queryFn: () =>
      apiRequest<{ members: DemoMemberSummary[] }>('/api/demo/members'),
  });

  const { data: profileData } = useQuery({
    queryKey: ['profile', activeMemberId],
    queryFn: () =>
      apiRequest<{ profile: Profile }>(`/api/demo/profile/${activeMemberId}`),
  });

  const { data: walletData } = useQuery({
    queryKey: ['wallet', activeMemberId],
    queryFn: () => apiRequest<{ wallet: WalletType }>('/api/wallet/me'),
  });

  const { data: notifData } = useQuery({
    queryKey: ['notifications', activeMemberId],
    queryFn: () =>
      apiRequest<{ notifications: Notification[] }>('/api/demo/notifications'),
  });

  const resetMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; members: DemoMemberSummary[] }>(
        '/api/demo/reset',
        {
          method: 'POST',
        }
      ),
    onSuccess: async (res) => {
      play('refund');
      queryClient.setQueryData(['demo-members'], { members: res.members });
      await queryClient.invalidateQueries();
      await queryClient.refetchQueries({ type: 'active' });
    },
    onError: () => {
      play('bookingFailed');
    },
  });

  const members = membersData?.members ?? [];
  const profile = profileData?.profile;
  const level = profile?.level ?? 1;
  const xpPoints = profile?.xp_points ?? 0;
  const xpInLevel = xpPoints % 100;
  const notifications = notifData?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <header className="sticky top-0 z-40 border-b border-[#00F0FF]/20 bg-[#07090E]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF] glow-cyan">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold tracking-widest text-white sm:text-base">
                SKILLSWAP
              </span>
              <span className="rounded border border-[#FF5E00]/50 bg-[#FF5E00]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF5E00]">
                ROLL NO: 2601010051
              </span>
            </div>
            <div className="font-mono text-[10px] tracking-[0.2em] text-[#00F0FF]">
              TEACH. LEARN. LEVEL UP.
            </div>
          </div>
        </div>

        {/* Live Telemetry HUD */}
        <div className="hidden items-center gap-4 rounded-xl border border-slate-800 bg-[#0F1420]/90 px-4 py-1.5 xl:flex">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#00F0FF]" />
            <span className="font-mono text-xs text-slate-400">LVL</span>
            <span className="font-mono text-sm font-bold text-[#00F0FF]">
              {level}
            </span>
            <div className="ml-1 h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-[#00F0FF] to-[#FF5E00] transition-all duration-300"
                style={{ width: `${xpInLevel}%` }}
              />
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {xpPoints} XP
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          <div className="flex items-center gap-3 font-mono text-xs">
            <div>
              <span className="text-slate-400">AVAIL </span>
              <span className="font-bold text-[#00F0FF]">
                {walletData?.wallet.available_credits ?? '—'} CR
              </span>
            </div>
            <div>
              <span className="text-slate-400">ESCROW </span>
              <span className="font-bold text-[#FF5E00]">
                {walletData?.wallet.escrow_credits ?? '—'} CR
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Demo Member Switcher Dropdown */}
          <div className="flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/35 bg-[#0F1420] px-2.5 py-1">
            <Users className="h-3.5 w-3.5 text-[#00F0FF]" />
            <select
              id="demo-member-switcher"
              name="demoMemberId"
              aria-label="Demo Member Switcher"
              value={activeMemberId}
              onMouseDown={() => closeOverlay()}
              onFocus={() => closeOverlay()}
              onChange={(e) => {
                play('navWhoosh');
                closeOverlay();
                setActiveMemberId(e.target.value);
              }}
              className="bg-transparent text-xs font-medium text-white outline-none"
            >
              {members.length === 0 ? (
                <option value={activeMemberId} className="bg-[#0F1420]">
                  Aria Vance (10 CR)
                </option>
              ) : (
                members.map((m) => (
                  <option
                    key={m.profile.id}
                    value={m.profile.id}
                    className="bg-[#0F1420] text-white"
                  >
                    {m.profile.full_name} ({m.wallet.available_credits} CR)
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Reset Demo Data Button */}
          <button
            type="button"
            disabled={resetMutation.isPending}
            onClick={() => {
              play('buttonClick');
              closeOverlay();
              resetMutation.mutate();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#FF5E00]/45 bg-[#FF5E00]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FF5E00] transition hover:bg-[#FF5E00]/20 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {resetMutation.isPending ? 'Resetting...' : 'Reset Demo Data'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              play('buttonClick');
              toggleOverlay('ai-mentor');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-2.5 py-1.5 text-xs font-semibold text-[#00F0FF] transition hover:bg-[#00F0FF]/20"
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI Mentor</span>
          </button>

          <AudioControlDeck />

          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                play('buttonClick');
                toggleOverlay('notifications');
              }}
              aria-label="Notifications"
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0F1420] text-slate-300 transition hover:border-[#00F0FF]/50 hover:text-[#00F0FF]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF5E00] px-1 font-mono text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute top-11 right-0 z-50 w-80 rounded-xl border border-[#00F0FF]/30 bg-[#0F1420]/95 p-3 shadow-2xl backdrop-blur-xl">
                <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-display text-xs font-semibold text-[#00F0FF] uppercase">
                    Arena Feed
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {notifications.length} EVENTS
                  </span>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    No recent transmissions.
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto">
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-lg border border-slate-800 bg-[#07090E]/70 p-2.5"
                      >
                        <div className="text-xs font-semibold text-white">
                          {n.title}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {n.message}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
