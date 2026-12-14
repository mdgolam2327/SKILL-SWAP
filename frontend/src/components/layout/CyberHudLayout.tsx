import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Bot,
  CalendarClock,
  Compass,
  Cpu,
  LayoutDashboard,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useSound } from '../../hooks/useSound.ts';
import {
  AiMentorAssistant,
  useAiAssistantDrawer,
} from '../../features/ai-assistant/AiMentorAssistant.tsx';
import { apiRequest } from '../../lib/api.ts';
import { supabase } from '../../lib/supabase.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { Notification, Profile, Wallet as WalletType } from '../../types/domain.ts';
import { ArenaCanvas } from '../effects/ArenaCanvas.tsx';
import { AudioControlDeck } from '../effects/AudioControlDeck.tsx';

const NAV_ITEMS = [
  { to: '/', label: 'Skill Stations', icon: Compass },
  { to: '/sessions', label: 'Sessions', icon: CalendarClock },
  { to: '/wallet', label: 'Credit Vault', icon: Wallet },
  { to: '/mentor-desk', label: 'Mentor Desk', icon: Cpu },
  { to: '/profile', label: 'Arena Profile', icon: UserCircle2 },
];

export function CyberHudLayout() {
  const { user, signOut } = useAuthStore();
  const { play } = useSound();
  const openAiDrawer = useAiAssistantDrawer((s) => s.open);
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: profile } = useQuery({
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

  const { data: walletData } = useQuery({
    queryKey: ['wallet', user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => apiRequest<{ wallet: WalletType }>('/api/wallet/me'),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    enabled: Boolean(user?.id && supabase),
    queryFn: async () => {
      const { data } = await supabase!
        .from('notifications')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(8);
      return (data ?? []) as Notification[];
    },
  });

  const level = profile?.level ?? 1;
  const xpPoints = profile?.xp_points ?? 0;
  const xpInLevel = xpPoints % 100;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="relative min-h-screen bg-[#07090E] text-slate-100">
      <ArenaCanvas />

      {/* Top Cyber HUD Bar */}
      <header className="sticky top-0 z-40 border-b border-[#00F0FF]/20 bg-[#07090E]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF] glow-cyan">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display text-sm font-bold tracking-widest text-white sm:text-base">
                SKILLSWAP
              </div>
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#00F0FF]">
                TEACH. LEARN. LEVEL UP.
              </div>
            </div>
          </div>

          {/* Live Telemetry HUD */}
          {user && (
            <div className="hidden items-center gap-4 rounded-xl border border-slate-800 bg-[#0F1420]/90 px-4 py-1.5 lg:flex">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#00F0FF]" />
                <span className="font-mono text-xs text-slate-400">LVL</span>
                <span className="font-mono text-sm font-bold text-[#00F0FF]">
                  {level}
                </span>
                <div className="ml-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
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
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                play('buttonClick');
                openAiDrawer();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-2.5 py-1.5 text-xs font-semibold text-[#00F0FF] transition hover:bg-[#00F0FF]/20"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Mentor</span>
            </button>

            <AudioControlDeck />

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    play('buttonClick');
                    setNotifOpen((prev) => !prev);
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
            )}

            {user ? (
              <button
                type="button"
                onClick={() => {
                  play('buttonClick');
                  void signOut();
                  navigate('/auth');
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0F1420] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#FF5E00]/60 hover:text-[#FF5E00]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  play('navWhoosh');
                  navigate('/auth');
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/15 px-3 py-1.5 text-xs font-semibold text-[#00F0FF] transition hover:bg-[#00F0FF]/25"
              >
                <LogIn className="h-3.5 w-3.5" />
                Enter Arena
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Grid: Side Navigation + Content Viewport */}
      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 md:grid-cols-[220px_1fr]">
        <aside className="md:sticky md:top-20 md:self-start">
          <nav className="flex gap-2 overflow-x-auto rounded-xl border border-slate-800/80 bg-[#0F1420]/75 p-2 backdrop-blur-md md:flex-col">
            <div className="hidden items-center gap-2 px-3 py-2 text-[10px] font-semibold tracking-widest text-slate-400 uppercase md:flex">
              <LayoutDashboard className="h-3.5 w-3.5 text-[#00F0FF]" />
              HUD Modules
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => play('navWhoosh')}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-all ${
                      isActive
                        ? 'border border-[#00F0FF]/40 bg-[#00F0FF]/15 text-[#00F0FF] shadow-[0_0_16px_-6px_rgba(0,240,255,0.5)]'
                        : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0">
          <Outlet />
        </main>
      </div>

      <AiMentorAssistant />
    </div>
  );
}
