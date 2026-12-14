import { useState, type FormEvent } from 'react';
import { Lock, Mail, Sparkles, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router';
import { HolographicCard } from '../../components/effects/HolographicCard.tsx';
import { useSound } from '../../hooks/useSound.ts';
import { isSupabaseConfigured, supabase } from '../../lib/supabase.ts';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const navigate = useNavigate();
  const { play } = useSound();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!isSupabaseConfigured || !supabase) {
      play('bookingFailed');
      setError(
        'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) are not configured.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        play('bookingSuccess');
        navigate('/');
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username: username.trim() || email.split('@')[0] },
          },
        });
        if (signUpError) throw signUpError;
        play('bookingSuccess');
        setInfo(
          'Identity registered! Check your email for verification or sign in to enter the Arena.'
        );
      }
    } catch (err) {
      play('bookingFailed');
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <HolographicCard accent="cyan">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#00F0FF]/40 bg-[#00F0FF]/10 text-[#00F0FF] glow-cyan">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-white">
            {mode === 'login' ? 'ARENA ACCESS' : 'NEW OPERATOR'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            TEACH. LEARN. LEVEL UP. — Authenticate with your SkillSwap ID
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-[#07090E] p-1">
          {(['login', 'signup'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                play('buttonClick');
                setMode(tab);
                setError(null);
                setInfo(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold uppercase transition ${
                mode === tab
                  ? 'bg-[#00F0FF]/20 text-[#00F0FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab === 'login' ? 'Sign In' : 'Sign Up'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                Operator Callsign
              </span>
              <div className="relative">
                <UserPlus className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nova_mentor"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
                />
              </div>
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Email Address
            </span>
            <div className="relative">
              <Mail className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@skillswap.io"
                className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Password
            </span>
            <div className="relative">
              <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-700/80 bg-[#07090E] py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-[#00F0FF]"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-lg border border-[#FF5E00]/50 bg-[#FF5E00]/10 p-3 text-xs text-[#FF5E00]">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/10 p-3 text-xs text-[#00F0FF]">
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg border border-[#00F0FF]/50 bg-[#00F0FF]/20 py-2.5 font-display text-xs font-bold tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 disabled:opacity-50"
          >
            {loading
              ? 'Synchronizing...'
              : mode === 'login'
                ? 'Initialize Session'
                : 'Register Identity'}
          </button>
        </form>
      </HolographicCard>
    </div>
  );
}
