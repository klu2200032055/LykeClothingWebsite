import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { LykheLogo } from '../components/brand/LykheLogos';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode') as AuthMode) || 'login';
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { signIn, signUp, requestPasswordReset, updatePassword, isConfigured } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useDocumentTitle(
    mode === 'register'
      ? 'Create Account'
      : mode === 'forgot'
        ? 'Forgot Password'
        : mode === 'reset'
          ? 'Reset Password'
          : 'Client Sign In'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const res = await signIn(email, password);
        if (res.error) setError(res.error);
        else {
          showToast('Welcome back to LYKHÉ.');
          navigate('/account');
        }
      } else if (mode === 'register') {
        const res = await signUp(email, password, fullName);
        if (res.error) setError(res.error);
        else setMessage(res.message || 'Registration successful.');
      } else if (mode === 'forgot') {
        const res = await requestPasswordReset(email);
        if (res.error) setError(res.error);
        else setMessage(res.message || 'Reset email sent.');
      } else if (mode === 'reset') {
        const res = await updatePassword(password);
        if (res.error) setError(res.error);
        else {
          showToast('Password updated.');
          navigate('/account');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[82vh] bg-ivory py-16 lg:py-24">
      <div className="container-editorial max-w-md">
        <div className="border border-sand bg-porcelain p-8 sm:p-10 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <LykheLogo variant="stacked" size="sm" />
            <p className="eyebrow pt-1">Client Portal</p>
            <h1 className="font-serif text-4xl font-light text-obsidian">
              {mode === 'login' && 'Sign In'}
              {mode === 'register' && 'Create Account'}
              {mode === 'forgot' && 'Reset Access'}
              {mode === 'reset' && 'New Password'}
            </h1>
          </div>

          {!isConfigured && (
            <div className="flex gap-2.5 border border-sand bg-sand-pale/80 p-3.5 text-xs leading-relaxed text-espresso">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>Supabase Auth Not Configured.</strong> Set <code className="bg-ivory px-1">VITE_SUPABASE_URL</code> and <code className="bg-ivory px-1">VITE_SUPABASE_ANON_KEY</code> in <code className="bg-ivory px-1">.env</code> to activate live sign-in, registration, and password resets.
              </div>
            </div>
          )}

          {error && (
            <p className="border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">{error}</p>
          )}
          {message && (
            <p className="border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">{message}</p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-boxed"
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-boxed"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-boxed"
                />
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full mt-2">
              {busy
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : mode === 'forgot'
                      ? 'Send Reset Link'
                      : 'Update Password'}
            </button>
          </form>

          <div className="space-y-2 border-t border-sand-light pt-5 text-center text-xs text-stone">
            {mode === 'login' && (
              <>
                <button onClick={() => setMode('forgot')} className="hover:text-obsidian underline">
                  Forgot password?
                </button>
                <p>
                  New to LYKHÉ?{' '}
                  <button onClick={() => setMode('register')} className="text-obsidian underline">
                    Create an account
                  </button>
                </p>
              </>
            )}
            {(mode === 'register' || mode === 'forgot') && (
              <p>
                Already registered?{' '}
                <button onClick={() => setMode('login')} className="text-obsidian underline">
                  Return to Sign In
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
