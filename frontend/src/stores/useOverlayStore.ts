import { create } from 'zustand';

export type OverlayId =
  | 'ai-mentor'
  | 'notifications'
  | 'audio-mixer'
  | 'booking-modal'
  | 'review-modal';

interface OverlayState {
  activeOverlay: OverlayId | null;
  openOverlay: (id: OverlayId) => void;
  toggleOverlay: (id: OverlayId) => void;
  closeOverlay: (id?: OverlayId) => void;
}

/**
 * Coordinates all drawers, popovers, and modals so only one overlay
 * can be open at any given time.
 */
export const useOverlayStore = create<OverlayState>((set) => ({
  activeOverlay: null,
  openOverlay: (id) => set({ activeOverlay: id }),
  toggleOverlay: (id) =>
    set((state) => ({
      activeOverlay: state.activeOverlay === id ? null : id,
    })),
  closeOverlay: (id) =>
    set((state) => {
      if (!id || state.activeOverlay === id) {
        return { activeOverlay: null };
      }
      return state;
    }),
}));
