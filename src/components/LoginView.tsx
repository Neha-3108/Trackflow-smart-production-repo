import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Factory, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch, setAuthToken } from '../api.ts';
import type { AuthUser } from '../types.ts';

interface LoginViewProps {
  needsSetup: boolean;
  onAuthenticated: (user: AuthUser) => void;
  onContinueDemo: () => Promise<void>;
}

export function LoginView({ needsSetup, onAuthenticated, onContinueDemo }: LoginViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [includeDemoData, setIncludeDemoData] = useState(true);
  const [createDemoManagers, setCreateDemoManagers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (needsSetup) {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            password,
            includeDemoData,
            createDemoManagers,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGuestAccess() {
    setError(null);
    setDemoLoading(true);
    try {
      await onContinueDemo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter Demo Mode.');
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto tf-enter">
        <div className="flex items-center gap-3 mb-7">
          <div className="w-11 h-11 rounded-xl bg-[#34483F] text-[#F7F5EF] flex items-center justify-center shadow-md shadow-[#34483F]/20 shrink-0">
            <Factory className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#34483F]">TrackFlow</h1>
            <p className="text-sm text-[#34483F]/75">Intelligent Production Forecasting</p>
          </div>
        </div>

        <div className="bg-white border border-[#B8CDBB]/70 rounded-2xl p-6 sm:p-8 shadow-[0_16px_40px_-16px_rgba(52,72,63,0.18)]">
          <button
            type="button"
            disabled={demoLoading}
            onClick={handleGuestAccess}
            className="tf-btn w-full mb-6 flex items-center justify-center gap-2 py-3 px-4 bg-[#34483F] hover:bg-[#25352E] text-[#F7F5EF] text-sm font-semibold rounded-xl shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-[#B8CDBB]" />
            <span>{demoLoading ? 'Opening Demo Workspace...' : 'Continue as Guest / Demo Access'}</span>
          </button>

          <div className="relative flex items-center justify-center mb-6">
            <div className="border-t border-[#B8CDBB]/50 w-full" />
            <span className="bg-white px-3 text-xs font-medium text-[#34483F]/60 whitespace-nowrap">
              or sign in with role credentials
            </span>
            <div className="border-t border-[#B8CDBB]/50 w-full" />
          </div>

          <div className="mb-5">
            <h2 className="text-lg font-semibold text-[#34483F]">
              {needsSetup ? 'Initialize Administrator Account' : 'Sign In to Workspace'}
            </h2>
            <p className="text-sm text-[#34483F]/75 mt-1">
              {needsSetup
                ? 'Optional: create an Admin account for role-restricted user management.'
                : 'Enter assigned credentials. Access is scoped by role and branch.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <div>
                <label className="block text-sm font-medium text-[#34483F] mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Neha Marathe"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EF]/50 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#34483F] mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EF]/50 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#34483F] mb-1.5">
                {needsSetup ? 'Create Password (min 6 characters)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EF]/50 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
                />
                <Lock className="w-4 h-4 text-[#34483F]/50 absolute right-3.5 top-3" />
              </div>
            </div>

            {needsSetup && (
              <div className="pt-2 space-y-2.5 border-t border-[#E8F0E8]">
                <label className="flex items-start gap-2.5 text-sm text-[#34483F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDemoData}
                    onChange={(e) => setIncludeDemoData(e.target.checked)}
                    className="mt-0.5 rounded border-[#B8CDBB] text-[#34483F] focus:ring-[#34483F]"
                  />
                  <span>
                    Load realistic demonstration dataset (5 branches, 6 products, 90 days of sales &amp; production history)
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-sm text-[#34483F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createDemoManagers}
                    onChange={(e) => setCreateDemoManagers(e.target.checked)}
                    className="mt-0.5 rounded border-[#B8CDBB] text-[#34483F] focus:ring-[#34483F]"
                  />
                  <span>
                    Also create Production Manager &amp; Branch Manager test accounts using this same password
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="tf-btn w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#E8F0E8] hover:bg-[#DFECF3] border border-[#B8CDBB] disabled:opacity-50 text-[#34483F] text-sm font-semibold rounded-xl cursor-pointer"
            >
              <span>{loading ? 'Processing...' : needsSetup ? 'Initialize TrackFlow' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E8F0E8] flex items-center justify-between gap-3 text-xs text-[#34483F]/75">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#34483F] shrink-0" />
              <span>Passwords salted &amp; hashed via scrypt.</span>
            </div>
            <button
              type="button"
              onClick={handleGuestAccess}
              className="inline-flex items-center gap-1 font-semibold text-[#34483F] hover:underline cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
