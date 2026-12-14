import { useEffect } from 'react';
import {
  CalendarClock,
  Compass,
  Cpu,
  LayoutDashboard,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { audioEngine } from '../../audio/AudioEngine.ts';
import { AiMentorAssistant } from '../../features/ai-assistant/AiMentorAssistant.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { useAudioStore } from '../../stores/useAudioStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';
import { ArenaCanvas } from '../effects/ArenaCanvas.tsx';
import { HudNavbar } from './HudNavbar.tsx';

const NAV_ITEMS = [
  { to: '/', label: 'Skill Stations', icon: Compass },
  { to: '/sessions', label: 'Sessions', icon: CalendarClock },
  { to: '/wallet', label: 'Credit Vault', icon: Wallet },
  { to: '/mentor-desk', label: 'Mentor Desk', icon: Cpu },
  { to: '/profile', label: 'Arena Profile', icon: UserCircle2 },
];

export function CyberHudLayout() {
  const { play } = useSound();
  const { pathname } = useLocation();
  const isEnabled = useAudioStore((s) => s.isEnabled);
  const isMuted = useAudioStore((s) => s.isMuted);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);

  useEffect(() => {
    closeOverlay();
  }, [pathname, closeOverlay]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      if (!isEnabled || isMuted) return;
      const target = e.target as HTMLElement | null;
      const button = target?.closest('button');
      if (button && !button.hasAttribute('disabled')) {
        audioEngine.play('buttonClick');
      } else {
        void audioEngine.unlock();
      }
    };

    document.addEventListener('click', handleGlobalClick, true);
    return () => document.removeEventListener('click', handleGlobalClick, true);
  }, [isEnabled, isMuted]);

  return (
    <div className="relative min-h-screen bg-[#07090E] text-slate-100">
      <ArenaCanvas />
      <HudNavbar />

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
                  onClick={() => {
                    closeOverlay();
                    play('navWhoosh');
                  }}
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
