import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Lock, Shield, Wallet as WalletIcon } from 'lucide-react';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { apiRequest } from '../../lib/api.ts';
import { useAuthStore } from '../../stores/useAuthStore.ts';
import type { CreditLedgerEntry, Wallet } from '../../types/domain.ts';

export function WalletPage() {
  const { user } = useAuthStore();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['wallet', user?.id],
    enabled: Boolean(user?.id),
    queryFn: () =>
      apiRequest<{ wallet: Wallet; ledger: CreditLedgerEntry[] }>('/api/wallet/me'),
  });

  if (!user) {
    return (
      <HolographicCard accent="cyan">
        <p className="text-sm text-slate-300">
          Sign in to inspect your Credit Vault and immutable ledger history.
        </p>
      </HolographicCard>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs tracking-widest text-[#00F0FF] uppercase">
          Credit Vault &amp; Escrow
        </span>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          WALLET &amp; IMMUTABLE LEDGER
        </h1>
      </div>

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-xl border border-slate-800 bg-[#0F1420]/60" />
      ) : isError ? (
        <HolographicCard accent="orange">
          <p className="text-sm text-[#FF5E00]">
            {error instanceof Error ? error.message : 'Failed to load wallet'}
          </p>
        </HolographicCard>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <HolographicCard accent="cyan">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400 uppercase">
                  Available Credits
                </span>
                <WalletIcon className="h-5 w-5 text-[#00F0FF]" />
              </div>
              <div className="mt-3 font-mono text-4xl font-bold text-[#00F0FF]">
                {data?.wallet.available_credits ?? 0}
                <span className="ml-2 text-base font-normal text-slate-400">CR</span>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Ready to book learning pods in the SkillSwap Arena.
              </p>
            </HolographicCard>

            <HolographicCard accent="orange">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400 uppercase">
                  Locked in Escrow
                </span>
                <Lock className="h-5 w-5 text-[#FF5E00]" />
              </div>
              <div className="mt-3 font-mono text-4xl font-bold text-[#FF5E00]">
                {data?.wallet.escrow_credits ?? 0}
                <span className="ml-2 text-base font-normal text-slate-400">CR</span>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Protected until your booked sessions are completed or refunded.
              </p>
            </HolographicCard>
          </div>

          <HolographicCard accent="neutral">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#00F0FF]" />
                <h2 className="font-display text-sm font-bold text-white uppercase">
                  Append-Only Credit Ledger
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {data?.ledger.length ?? 0} ENTRIES
              </span>
            </div>

            {!data?.ledger.length ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No credit transactions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400 uppercase">
                      <th className="pb-2.5 pr-4">Type</th>
                      <th className="pb-2.5 pr-4">Amount</th>
                      <th className="pb-2.5 pr-4">Description</th>
                      <th className="pb-2.5 pr-4">Ref Hash</th>
                      <th className="pb-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.ledger.map((entry) => {
                      const positive = entry.amount >= 0;
                      return (
                        <tr key={entry.id} className="hover:bg-slate-800/30">
                          <td className="py-3 pr-4 font-mono text-[11px] text-slate-200">
                            {entry.transaction_type}
                          </td>
                          <td
                            className={`py-3 pr-4 font-mono font-bold ${
                              positive ? 'text-[#00F0FF]' : 'text-[#FF5E00]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              {positive ? (
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              )}
                              {positive ? `+${entry.amount}` : entry.amount} CR
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-slate-300">
                            {entry.description ?? '—'}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                            {entry.reference_id ? entry.reference_id.slice(0, 8) : '—'}
                          </td>
                          <td className="py-3 font-mono text-[11px] text-slate-400">
                            {new Date(entry.created_at).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </HolographicCard>
        </>
      )}
    </div>
  );
}
