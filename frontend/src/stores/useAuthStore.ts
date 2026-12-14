import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const DEFAULT_DEMO_MEMBER_ID = 'demo-aria';

interface DemoSessionState {
  activeMemberId: string;
  user: { id: string };
  setActiveMemberId: (id: string) => void;
}

export const useAuthStore = create<DemoSessionState>()(
  persist(
    (set) => ({
      activeMemberId: DEFAULT_DEMO_MEMBER_ID,
      user: { id: DEFAULT_DEMO_MEMBER_ID },
      setActiveMemberId: (id: string) =>
        set({ activeMemberId: id, user: { id } }),
    }),
    {
      name: 'skillswap-demo-member',
      partialize: (state) => ({ activeMemberId: state.activeMemberId }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.user = { id: state.activeMemberId || DEFAULT_DEMO_MEMBER_ID };
        }
      },
    }
  )
);
