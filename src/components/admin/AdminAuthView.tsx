import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface AdminAuthViewProps {
  onAuthenticated: (token: string, email: string) => void;
  onBackToStore: () => void;
}

type AuthScreen = 'login' | 'bootstrap' | 'recovery-saved' | 'forgot' | 'reset';

export function AdminAuthView({
  onAuthenticated,
  onBackToStore,
}: AdminAuthViewProps) {
  const [screen, setScreen] = useState<AuthScreen>('login');
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [supabaseMissingServiceRole, setSupabaseMissingServiceRole] = useState(false);
  const [schemaPending, setSchemaPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [resetToken, setResetToken] = useState('');

  const [pendingToken, setPendingToken] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth/status')
      .then(async (r) => {
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        return r.json();
      })
      .then((data) => {
        if (!active) return;
        setEnvConfigured(Boolean(data.envConfigured));
        setEphemeral(Boolean(data.ephemeral));
        setSchemaPending(Boolean(data.schemaPending));
        setSupabaseMissingServiceRole(
          Boolean(data.supabaseConfigured) && !Boolean(data.supabaseServiceRoleConfigured)
        );
        if (data.needsBootstrap) {
          setScreen('bootstrap');
        } else {
          setScreen('login');
        }
      })
      .catch(() => {
        if (active) {
          setScreen('login');
          setError('Unable to reach the admin authentication API. Please verify your server deployment.');
        }
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not initialize admin account.');
        return;
      }
      setPendingToken(data.token);
      setPendingEmail(data.email);
      setIssuedRecoveryKey(data.recoveryKey);
      setScreen('recovery-saved');
    } catch {
      setError('Network error during admin setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError(`Server returned an unexpected response (${res.status}).`);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials.');
        return;
      }
      onAuthenticated(data.token, data.email);
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, recovery_key: recoveryKeyInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed.');
        return;
      }
      setResetToken(data.resetToken);
      setPassword('');
      setConfirmPassword('');
      setScreen('reset');
    } catch {
      setError('Network error while verifying recovery key.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          reset_token: resetToken,
          new_password: password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Password reset failed.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setRecoveryKeyInput('');
      setResetToken('');
      setNotice('Password updated securely. Sign in with your new password.');
      setScreen('login');
    } catch {
      setError('Network error while resetting password.');
    } finally {
      setLoading(false);
    }
  };

  const copyRecoveryKey = async () => {
    try {
      await navigator.clipboard.writeText(issuedRecoveryKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2500);
    } catch {
      // ignore clipboard fallback
    }
  };

  if (checkingStatus) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center p-6">
        <Loader2 className="w-7 h-7 animate-spin text-[#008A2E]" />
      </main>
    );
  }

  return (
    <main className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-[#EAF7E8]/35">
      <div className="w-full max-w-md bg-white border border-[#003B24]/15 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#003B24]/70 hover:text-[#008A2E] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to GENIE BAZAR</span>
          </button>
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                if (window.location.pathname === '/' && !window.location.search && !window.location.hash) {
                  window.location.reload();
                } else {
                  window.location.assign('/');
                }
              }
            }}
            aria-label="GENIE BAZAR home"
            className="shrink-0 cursor-pointer"
          >
            <img
              src="/brand/genie-bazar-logo.png"
              alt="GENIE BAZAR"
              className="h-9 w-auto max-w-[155px] object-contain shrink-0"
            />
          </a>
        </div>

        {screen === 'bootstrap' ? (
          <form onSubmit={handleBootstrap} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Initial Admin Setup
              </h1>
            </div>
            <p className="text-xs text-[#003B24]/75 leading-relaxed">
              No administrator account is saved on this server yet. Create your owner login below (enter the same password in both fields) to open the Admin Dashboard.
            </p>

            {schemaPending ? (
              <div className="p-3 rounded-lg bg-[#FFD43B]/20 border border-[#FFD43B] text-xs text-[#003B24] leading-relaxed">
                <strong>Final Supabase Step:</strong> Your Supabase keys are connected. Run <code className="font-mono-num">supabase/schema.sql</code> in your Supabase Dashboard → SQL Editor to activate permanent PostgreSQL storage.
              </div>
            ) : ephemeral ? (
              <div className="p-3 rounded-lg bg-[#FFD43B]/20 border border-[#FFD43B] text-xs text-[#003B24] leading-relaxed">
                <strong>Permanent Database Not Connected Yet:</strong> Connect Supabase by adding <code className="font-mono-num">SUPABASE_URL</code>, <code className="font-mono-num">SUPABASE_ANON_KEY</code>, and <code className="font-mono-num">SUPABASE_SERVICE_ROLE_KEY</code> in your server/Vercel Environment Variables and running <code className="font-mono-num">supabase/schema.sql</code>.
              </div>
            ) : null}

            {error ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@geniebazar.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#003B24]/55 hover:text-[#003B24] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter the same password"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              {loading ? 'Creating Admin Account...' : 'Initialize Admin Account'}
            </button>
          </form>
        ) : null}

        {screen === 'recovery-saved' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Save Your Master Recovery Key
              </h1>
            </div>
            <p className="text-xs text-[#003B24]/80 leading-relaxed">
              Store this one-time recovery key in a safe place. It is required to reset your Admin password via the native Forgot Password workflow without external email services.
            </p>
            <div className="p-4 rounded-xl bg-[#EAF7E8] border border-[#008A2E]/30 font-mono-num text-center text-base font-bold tracking-wider text-[#003B24]">
              {issuedRecoveryKey}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={copyRecoveryKey}
                className="flex-1 h-10 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey ? <Check className="w-4 h-4 text-[#008A2E]" /> : <Copy className="w-4 h-4" />}
                <span>{copiedKey ? 'Copied' : 'Copy Key'}</span>
              </button>
              <button
                type="button"
                onClick={() => onAuthenticated(pendingToken, pendingEmail)}
                className="flex-1 h-10 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
              >
                Open Dashboard
              </button>
            </div>
          </div>
        ) : null}

        {screen === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Admin Sign In
              </h1>
            </div>
            <p className="text-xs text-[#003B24]/75">
              Sign in with your designated GENIE BAZAR administrator email and password. Public admin sign-up is permanently locked.
            </p>

            {supabaseMissingServiceRole ? (
              <div className="p-3 rounded-lg bg-[#FFD43B]/20 border border-[#FFD43B] text-xs text-[#003B24] leading-relaxed">
                <strong>Server Key Missing:</strong> <code className="font-mono-num">SUPABASE_URL</code> is connected, but <code className="font-mono-num">SUPABASE_SERVICE_ROLE_KEY</code> is missing in server/Vercel Environment Variables. Add it on the server to enable admin authentication and database writes.
              </div>
            ) : schemaPending ? (
              <div className="p-3 rounded-lg bg-[#FFD43B]/20 border border-[#FFD43B] text-xs text-[#003B24] leading-relaxed">
                <strong>Final Supabase Step:</strong> Supabase keys are connected. Sign in below and run <code className="font-mono-num">supabase/schema.sql</code> in Supabase Dashboard → SQL Editor to activate live database persistence.
              </div>
            ) : null}

            {notice ? (
              <div className="p-3 rounded-lg bg-[#EAF7E8] border border-[#008A2E]/30 text-xs text-[#003B24]">
                {notice}
              </div>
            ) : null}

            {error ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Email Address
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@geniebazar.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Password
              </label>
              <input
                id="admin-login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              {loading ? 'Signing In...' : 'Sign In to Dashboard'}
            </button>

            {!envConfigured ? (
              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setScreen('forgot');
                  }}
                  className="text-xs font-medium text-[#008A2E] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
            ) : null}
          </form>
        ) : null}

        {screen === 'forgot' ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Forgot Password
            </h1>
            <p className="text-xs text-[#003B24]/75">
              Verify your administrator email and Master Recovery Key to authorize a password reset.
            </p>

            {error ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Master Recovery Key
              </label>
              <input
                type="text"
                required
                value={recoveryKeyInput}
                onChange={(e) => setRecoveryKeyInput(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 font-mono-num text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setScreen('login');
                }}
                className="px-4 h-11 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] cursor-pointer"
              >
                {loading ? 'Verifying...' : 'Verify Recovery Key'}
              </button>
            </div>
          </form>
        ) : null}

        {screen === 'reset' ? (
          <form onSubmit={handleReset} className="space-y-4">
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Set New Password
            </h1>
            <p className="text-xs text-[#003B24]/75">
              Choose a strong new password for {email}. All active sessions will be rotated.
            </p>

            {error ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] cursor-pointer"
            >
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}
