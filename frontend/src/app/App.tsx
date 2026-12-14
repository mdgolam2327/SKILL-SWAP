import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { CyberHudLayout } from '../components/layout/CyberHudLayout.tsx';
import { AuthPage } from '../features/auth/AuthPage.tsx';
import { MarketplacePage } from '../features/marketplace/MarketplacePage.tsx';
import { MentorDeskPage } from '../features/mentor-desk/MentorDeskPage.tsx';
import { ProfilePage } from '../features/profiles/ProfilePage.tsx';
import { SessionsPage } from '../features/sessions/SessionsPage.tsx';
import { WalletPage } from '../features/wallet/WalletPage.tsx';
import { useAuthStore } from '../stores/useAuthStore.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export function App() {
  const initAuth = useAuthStore((s) => s.init);

  useEffect(() => {
    const unsubscribe = initAuth();
    return unsubscribe;
  }, [initAuth]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<CyberHudLayout />}>
            <Route path="/" element={<MarketplacePage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/sessions" element={<SessionsPage />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="/mentor-desk" element={<MentorDeskPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
