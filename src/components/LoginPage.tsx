import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import {
  fetchCustomerAuthStatus,
  fetchOAuthUrl,
  loginCustomer,
  registerCustomer,
} from '../services/storeApi';
import type { CustomerUser } from '../types/store';

interface LoginPageProps {
  reasonMessage?: string | null;
  providers: { google: boolean; facebook: boolean };
  onBackToStore: () => void;
  onAuthenticated: (user: CustomerUser) => void;
}

type AuthMode = 'login' | 'register';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07c0 6.02 4.39 11.02 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.09 24 18.09 24 12.07z" />
    </svg>
  );
}

export function LoginPage({
  reasonMessage,
  providers,
  onBackToStore,
  onAuthenticated,
}: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'facebook' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const clearPopupTimer = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; provider?: string; message?: string }
        | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        clearPopupTimer();
        setOauthLoading(null);
        setError(null);
        try {
          const status = await fetchCustomerAuthStatus();
          if (status.authenticated && status.user) {
            onAuthenticated(status.user);
          } else {
            setError('Sign-in succeeded, but your session could not be loaded. Please refresh.');
          }
        } catch {
          setError('Could not load your account right after sign-in. Please refresh.');
        }
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        clearPopupTimer();
        setOauthLoading(null);
        setError(data.message || 'Social sign-in could not be completed.');
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      clearPopupTimer();
    };
  }, [onAuthenticated]);

  const handleOAuthClick = async (provider: 'google' | 'facebook') => {
    setError(null);
    setOauthLoading(provider);
    try {
      const authUrl = await fetchOAuthUrl(provider);
      const width = 540;
      const height = 680;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        authUrl,
        `keno_oauth_${provider}`,
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`
      );
      if (!popup) {
        setOauthLoading(null);
        setError('Your browser blocked the sign-in popup. Please allow popups and try again.');
        return;
      }
      popupRef.current = popup;
      clearPopupTimer();
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          clearPopupTimer();
          setOauthLoading(null);
        }
      }, 500);
    } catch (err) {
      setOauthLoading(null);
      setError(
        err instanceof Error
          ? err.message
          : `Could not start ${provider === 'google' ? 'Google' : 'Facebook'} sign-in.`
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await registerCustomer({ name: name.trim(), email: trimmedEmail, password })
          : await loginCustomer({ email: trimmedEmail, password });
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#fff5fa] via-[#fdfdff] to-[#e8f2ff] px-3.5 py-6 text-[#18181b] sm:px-4 sm:py-10">
      {/* Soft brand atmosphere halos */}
      <div
        className="pointer-events-none absolute -left-28 top-10 h-[360px] w-[360px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(244,114,182,0.26) 0%, rgba(255,255,255,0) 74%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-28 bottom-10 h-[380px] w-[380px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(59,130,246,0.24) 0%, rgba(255,255,255,0) 74%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[440px] rounded-3xl border border-white/90 bg-white/80 p-5 shadow-[0_28px_70px_-24px_rgba(37,99,235,0.22),inset_0_1.5px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]">
              <img
                src={KENO_LOGO_URL}
                alt="KenoStores"
                className="h-8 w-8 object-contain mix-blend-multiply"
              />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-[#18181b]">
              Keno<span className="text-[#ec4899]">.</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onBackToStore}
            className="group glass-btn glass-btn-blue-liquid inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold uppercase tracking-[0.12em]"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5" />
            <span>Store</span>
          </button>
        </div>

        <div className="mb-5">
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#18181b]">
            {mode === 'login' ? 'Sign in to continue' : 'Create your account'}
          </h1>
          <p className="mt-1 text-sm text-[#52525b]">
            {reasonMessage ||
              'Sign in to add items to your cart, place orders, and track delivery status.'}
          </p>
        </div>

        {/* Social OAuth buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleOAuthClick('google')}
            disabled={oauthLoading !== null || submitting}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#18181b] shadow-sm transition-all hover:border-[#94a3b8] hover:bg-[#f8fafc] active:scale-[0.99] disabled:opacity-60"
          >
            <GoogleIcon />
            <span>
              {oauthLoading === 'google' ? 'Opening Google...' : 'Continue with Google'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleOAuthClick('facebook')}
            disabled={oauthLoading !== null || submitting}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-[#1877F2] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#166fe5] active:scale-[0.99] disabled:opacity-60"
          >
            <FacebookIcon />
            <span>
              {oauthLoading === 'facebook'
                ? 'Opening Facebook...'
                : 'Continue with Facebook'}
            </span>
          </button>

          {(!providers.google || !providers.facebook) && (
            <p className="text-center text-[11px] text-[#64748b]">
              {!providers.google && !providers.facebook
                ? 'Email sign-in is active now. Google & Facebook activate once OAuth keys are added.'
                : !providers.google
                ? 'Google sign-in requires GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET.'
                : 'Facebook sign-in requires FACEBOOK_APP_ID & FACEBOOK_APP_SECRET.'}
            </p>
          )}
        </div>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-[#e2e8f0]" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#94a3b8]">
            or with email
          </span>
          <span className="h-px flex-1 bg-[#e2e8f0]" />
        </div>

        {/* Mode toggle */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#eff6ff] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-bold transition-all ${
              mode === 'login'
                ? 'bg-white text-[#1d4ed8] shadow-sm'
                : 'text-[#475569] hover:text-[#1d4ed8]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-bold transition-all ${
              mode === 'register'
                ? 'bg-white text-[#1d4ed8] shadow-sm'
                : 'text-[#475569] hover:text-[#1d4ed8]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="login-name"
                className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
                <input
                  id="login-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white pl-10 pr-4 text-sm text-[#18181b] placeholder-[#94a3b8] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white pl-10 pr-4 text-sm text-[#18181b] placeholder-[#94a3b8] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white pl-10 pr-11 text-sm text-[#18181b] placeholder-[#94a3b8] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748b] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || oauthLoading !== null}
            className="glass-btn glass-btn-blue-liquid-active flex h-12 w-full items-center justify-center rounded-2xl text-xs font-bold uppercase tracking-[0.14em] disabled:opacity-60"
          >
            {submitting
              ? mode === 'register'
                ? 'Creating Account...'
                : 'Signing In...'
              : mode === 'register'
              ? 'Create Account & Continue'
              : 'Sign In & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
