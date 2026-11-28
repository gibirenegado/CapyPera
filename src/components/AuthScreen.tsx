import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ExternalLink, Github, Lock, Mail, RefreshCw, UserCheck } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { CapybaraCoinLogo } from './CapybaraCoinLogo';

export const AuthScreen: React.FC = () => {
  const {
    authMode,
    firebaseUser,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerification,
    refreshVerification,
    enterGuestMode,
    logout,
  } = useFinance();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resentNotice, setResentNotice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password, displayName);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (authMode === 'needs_verification' && firebaseUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--capy-bg)] text-[var(--capy-text)]">
        <div className="w-full max-w-md rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-6 sm:p-8 space-y-5 shadow-sm text-center">
          <div className="flex flex-col items-center gap-2">
            <CapybaraCoinLogo size="md" />
            <h1 className="text-xl font-bold tracking-tight">Verify your email</h1>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Check <strong className="text-[var(--capy-text)]">{firebaseUser.email}</strong> for your link.
            </p>
          </div>

          {resentNotice && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Verification email sent again.</span>
            </div>
          )}

          {authError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2.5">
              {authError}
            </p>
          )}

          <div className="space-y-2.5 text-left">
            <button
              type="button"
              onClick={async () => {
                await refreshVerification();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--capy-accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <RefreshCw className="w-4 h-4" />
              I’ve verified my email
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await resendVerification();
                if (ok) setResentNotice(true);
              }}
              className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium hover:bg-[var(--capy-surface-muted)] transition-colors"
            >
              Resend Verification Link
            </button>
            <button
              type="button"
              onClick={enterGuestMode}
              className="w-full min-h-[44px] rounded-xl text-sm font-medium text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]"
            >
              Continue in Local Preview
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full py-2 text-xs text-[var(--capy-text-muted)] hover:underline"
            >
              Switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[var(--capy-bg)] text-[var(--capy-text)]">
      <div className="w-full max-w-md rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-6 sm:p-8 space-y-5 shadow-sm">
        {/* Centered Cute Animated Capybara Coin Logo & Brand */}
        <div className="flex flex-col items-center text-center space-y-1.5">
          <CapybaraCoinLogo size="lg" />
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight pt-1">CapyPera</h1>
          <p className="text-xs sm:text-sm font-medium text-[var(--capy-accent)]">
            Chill lang, basta may pera.
          </p>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={signInWithGoogle}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] hover:bg-[var(--capy-surface-muted)] text-sm font-semibold transition-colors"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center gap-3 text-xs text-[var(--capy-text-muted)]">
          <div className="flex-1 h-px bg-[var(--capy-border)]" />
          <span>or</span>
          <div className="flex-1 h-px bg-[var(--capy-border)]" />
        </div>

        {/* Sign In / Create Account Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              clearAuthError();
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'signin'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              clearAuthError();
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'signup'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              aria-label="Display Name"
              className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
            />
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-[var(--capy-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              aria-label="Email Address"
              className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-[var(--capy-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 6 characters)"
              aria-label="Password"
              className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
            />
          </div>

          {authError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            <span>{submitting ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-2 border-t border-[var(--capy-border)] flex flex-col gap-2">
          <button
            type="button"
            onClick={enterGuestMode}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--capy-surface-muted)] hover:opacity-90 text-xs sm:text-sm font-medium text-[var(--capy-text)] transition-opacity"
          >
            <UserCheck className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Try Demo Workspace</span>
          </button>
          <a
            href="https://github.com/gibirenegado/CapyPera"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:bg-[var(--capy-surface-muted)] text-xs font-medium text-[var(--capy-text-muted)] hover:text-[var(--capy-text)] transition-colors"
          >
            <Github className="w-4 h-4" />
            <span>GitHub Repository</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-70" />
          </a>
        </div>
      </div>
    </div>
  );
};
