import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { audioEngine } from '../audio/AudioEngine.ts';

export interface AudioPersistedState {
  isEnabled: boolean;
  masterVolume: number;
  ambientVolume: number;
  uiVolume: number;
  effectsVolume: number;
  isMuted: boolean;
}

export interface AudioStore extends AudioPersistedState {
  enableAudio: () => Promise<boolean>;
  disableAudio: () => void;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  setMasterVolume: (volume: number) => void;
  setAmbientVolume: (volume: number) => void;
  setUiVolume: (volume: number) => void;
  setEffectsVolume: (volume: number) => void;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

const syncEngine = (state: AudioPersistedState) => {
  audioEngine.syncState({
    isEnabled: state.isEnabled,
    isMuted: state.isMuted,
    volumes: {
      masterVolume: state.masterVolume,
      ambientVolume: state.ambientVolume,
      uiVolume: state.uiVolume,
      effectsVolume: state.effectsVolume,
    },
  });
};

export const useAudioStore = create<AudioStore>()(
  persist(
    (set, get) => ({
      isEnabled: false,
      masterVolume: 0.75,
      ambientVolume: 0.25,
      uiVolume: 0.6,
      effectsVolume: 0.75,
      isMuted: false,

      enableAudio: async () => {
        const current = get();
        syncEngine({ ...current, isEnabled: true, isMuted: false });
        const started = await audioEngine.enable();
        set({ isEnabled: started, isMuted: false });
        return started;
      },

      disableAudio: () => {
        audioEngine.disable();
        set({ isEnabled: false });
      },

      setMuted: (muted: boolean) => {
        set((state) => {
          const next = { ...state, isMuted: muted };
          syncEngine(next);
          return { isMuted: muted };
        });
        if (!muted) {
          void audioEngine.unlock().then(() => {
            audioEngine.play('buttonClick');
          });
        }
      },

      toggleMute: () => {
        const nextMuted = !get().isMuted;
        get().setMuted(nextMuted);
      },

      setMasterVolume: (volume: number) => {
        const masterVolume = clamp01(volume);
        set((state) => {
          const next = { ...state, masterVolume };
          syncEngine(next);
          return { masterVolume };
        });
      },

      setAmbientVolume: (volume: number) => {
        const ambientVolume = clamp01(volume);
        set((state) => {
          const next = { ...state, ambientVolume };
          syncEngine(next);
          return { ambientVolume };
        });
      },

      setUiVolume: (volume: number) => {
        const uiVolume = clamp01(volume);
        set((state) => {
          const next = { ...state, uiVolume };
          syncEngine(next);
          return { uiVolume };
        });
      },

      setEffectsVolume: (volume: number) => {
        const effectsVolume = clamp01(volume);
        set((state) => {
          const next = { ...state, effectsVolume };
          syncEngine(next);
          return { effectsVolume };
        });
      },
    }),
    {
      name: 'skillswap-audio-settings',
      partialize: (state) => ({
        isEnabled: state.isEnabled,
        masterVolume: state.masterVolume,
        ambientVolume: state.ambientVolume,
        uiVolume: state.uiVolume,
        effectsVolume: state.effectsVolume,
        isMuted: state.isMuted,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          syncEngine(state);
        }
      },
    }
  )
);
