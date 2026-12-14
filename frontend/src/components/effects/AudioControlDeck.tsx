import { useEffect, useRef } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useSound } from '../../hooks/useSound.ts';
import { useAudioStore } from '../../stores/useAudioStore.ts';
import { useOverlayStore } from '../../stores/useOverlayStore.ts';

export function AudioControlDeck() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { play } = useSound();
  const open = useOverlayStore((s) => s.activeOverlay === 'audio-mixer');
  const toggleOverlay = useOverlayStore((s) => s.toggleOverlay);
  const closeOverlay = useOverlayStore((s) => s.closeOverlay);

  const {
    isEnabled,
    isMuted,
    masterVolume,
    uiVolume,
    effectsVolume,
    enableAudio,
    toggleMute,
    setMasterVolume,
    setUiVolume,
    setEffectsVolume,
  } = useAudioStore();

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        closeOverlay('audio-mixer');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlay('audio-mixer');
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeOverlay]);

  const channels = [
    { label: 'Master', value: masterVolume, onChange: setMasterVolume },
    { label: 'UI', value: uiVolume, onChange: setUiVolume },
    { label: 'Effects', value: effectsVolume, onChange: setEffectsVolume },
  ];

  return (
    <div ref={containerRef} className="relative flex items-center gap-2">
      {!isEnabled ? (
        <button
          type="button"
          onClick={() => {
            closeOverlay();
            void enableAudio();
          }}
          className="flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-3 py-1.5 text-xs font-semibold tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/20"
        >
          <Volume2 className="h-3.5 w-3.5" />
          Enable Sound
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              closeOverlay();
              toggleMute();
            }}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0F1420] text-slate-300 transition hover:border-[#00F0FF]/50 hover:text-[#00F0FF]"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-[#FF5E00]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#00F0FF]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              play('buttonClick');
              toggleOverlay('audio-mixer');
            }}
            aria-label="Audio channel mixer"
            className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0F1420] px-2.5 text-xs text-slate-300 transition hover:border-[#00F0FF]/50 hover:text-[#00F0FF]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Mixer</span>
          </button>
        </>
      )}

      {open && isEnabled && (
        <div className="absolute top-11 right-0 z-50 w-64 rounded-xl border border-[#00F0FF]/30 bg-[#0F1420]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-display text-xs font-semibold tracking-wider text-[#00F0FF] uppercase">
              Audio Channels
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {isMuted ? 'MUTED' : 'LIVE'}
            </span>
          </div>

          <div className="space-y-3">
            {channels.map((ch) => (
              <label key={ch.label} className="block">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">{ch.label}</span>
                  <span className="font-mono text-[#00F0FF]">
                    {Math.round(ch.value * 100)}%
                  </span>
                </div>
                <input
                  id={`audio-channel-${ch.label.toLowerCase()}`}
                  name={`audioChannel${ch.label}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ch.value}
                  onChange={(e) => ch.onChange(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-[#00F0FF]"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
