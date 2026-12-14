import { useCallback } from 'react';
import { audioEngine } from '../audio/AudioEngine.ts';
import type { SoundName } from '../audio/soundMap.ts';
import { useAudioStore } from '../stores/useAudioStore.ts';

export function useSound() {
  const isEnabled = useAudioStore((s) => s.isEnabled);
  const isMuted = useAudioStore((s) => s.isMuted);
  const enableAudio = useAudioStore((s) => s.enableAudio);
  const toggleMute = useAudioStore((s) => s.toggleMute);

  const play = useCallback(
    (name: SoundName) => {
      if (!isEnabled || isMuted) return;
      try {
        audioEngine.play(name);
      } catch {
        // Safely no-op if audio is unsupported or blocked
      }
    },
    [isEnabled, isMuted]
  );

  return {
    play,
    enableSound: enableAudio,
    toggleMute,
    isEnabled,
    isMuted,
    isSupported: audioEngine.isSupported(),
  };
}
