import {
  ArrowLeft,
  BellOff,
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  Package,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDateTime, formatPrice } from '../lib/format.ts';
import type {
  HydratedWishlistItem,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  PublicSettings,
  RegisteredCustomer,
} from '../types.ts';
import { RewardsAndReferralsPanel } from './RewardsAndReferralsPanel.tsx';
import { WishlistView } from './WishlistView.tsx';

type AuthMode = 'login' | 'signup' | 'verify-pending' | 'forgot' | 'reset';
type AccountTab = 'profile' | 'orders' | 'wishlist' | 'rewards' | 'newsletter';

interface CustomerAuthAndAccountViewProps {
  customer: RegisteredCustomer | null;
  subscriber: NewsletterSubscriber | null;
  settings: PublicSettings;
  wishlistItems?: HydratedWishlistItem[];
  onOpenProduct?: (product: Product) => void;
  onOrderNow?: (product: Product) => void;
  onRemoveWishlist?: (productId: number) => void;
  initialMode?: 'login' | 'signup';
  onAuthSuccess: (customer: RegisteredCustomer, subscriber: NewsletterSubscriber | null) => void;
  onProfileUpdated: (customer: RegisteredCustomer, subscriber: NewsletterSubscriber | null) => void;
  onLogout: () => void;
  onBackToStore: () => void;
  onTrackOrder: (orderCode: string, phone: string) => void;
}

function getInitialAuthParams(): {
  verifyToken: string;
  resetToken: string;
  tokenHash: string;
  type: string;
  code: string;
  accessToken: string;
} {
  if (typeof window === 'undefined') {
    return { verifyToken: '', resetToken: '', tokenHash: '', type: '', code: '', accessToken: '' };
  }
  const search = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hash = new URLSearchParams(hashRaw);
  return {
    verifyToken: search.get('verify_token') || '',
    resetToken: search.get('reset_token') || '',
    tokenHash: search.get('token_hash') || hash.get('token_hash') || '',
    type: search.get('type') || hash.get('type') || '',
    code: search.get('code') || '',
    accessToken: hash.get('access_token') || '',
  };
}

export function CustomerAuthAndAccountView({
  customer,
  subscriber,
  settings,
  wishlistItems = [],
  onOpenProduct,
  onOrderNow,
  onRemoveWishlist,
  initialMode = 'login',
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
  onBackToStore,
  onTrackOrder,
}: CustomerAuthAndAccountViewProps) {
  const [authParams] = useState(getInitialAuthParams);

  const [mode, setMode] = useState<AuthMode>(() => {
    if (
      authParams.resetToken ||
      authParams.type === 'recovery'
    ) {
      return 'reset';
    }
    return initialMode;
  });

  const [accountTab, setAccountTab] = useState<AccountTab>('profile');
  const [showPassword, setShowPassword] = useState(false);

  // Auth form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState('');

  // Reset fields
  const [resetToken, setResetToken] = useState(authParams.resetToken);
  const [recoveryTokenHash] = useState(authParams.type === 'recovery' ? authParams.tokenHash : '');
  const [recoveryAccessToken] = useState(authParams.type === 'recovery' ? authParams.accessToken : '');

  // Status feedback
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<'google' | 'facebook' | null>(null);
  const [oauthProviders, setOauthProviders] = useState<{
    google: { configured: boolean };
    facebook: { configured: boolean };
  }>({
    google: { configured: false },
    facebook: { configured: false },
  });
  const [verifyingLink, setVerifyingLink] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsResendEmail, setNeedsResendEmail] = useState('');

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const messageHandlerRef = useRef<((e: MessageEvent) => void) | null>(null);

  // Logged-in profile state
  const [profileName, setProfileName] = useState(customer?.full_name || '');
  const [profilePhone, setProfilePhone] = useState(customer?.phone || '');
  const [profileAddress, setProfileAddress] = useState(customer?.delivery_address || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Logged-in orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [updatingNewsletter, setUpdatingNewsletter] = useState(false);

  const stopOAuthPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (messageHandlerRef.current) {
      window.removeEventListener('message', messageHandlerRef.current);
      messageHandlerRef.current = null;
    }
    popupRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopOAuthPolling();
    };
  }, [stopOAuthPolling]);

  useEffect(() => {
    if (customer) return;
    let active = true;
    fetch('/api/customer/oauth/providers', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setOauthProviders({
          google: { configured: Boolean(data?.google?.configured) },
          facebook: { configured: Boolean(data?.facebook?.configured) },
        });
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, [customer]);

  useEffect(() => {
    if (customer) {
      setProfileName(customer.full_name);
      setProfilePhone(customer.phone);
      setProfileAddress(customer.delivery_address);
    }
  }, [customer]);

  // Complete Email Verification automatically if verification parameters are in URL
  useEffect(() => {
    const hasSignupVerify =
      Boolean(authParams.verifyToken) ||
      Boolean(authParams.code) ||
      (Boolean(authParams.tokenHash) && authParams.type !== 'recovery') ||
      (Boolean(authParams.accessToken) && authParams.type !== 'recovery');

    if (!hasSignupVerify) return;

    let active = true;
    setVerifyingLink(true);
    setError('');
    setNotice('');

    fetch('/api/customer/verify-email', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        verify_token: authParams.verifyToken || undefined,
        token_hash: authParams.tokenHash || undefined,
        type: authParams.type || undefined,
        code: authParams.code || undefined,
        access_token: authParams.accessToken || undefined,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Email verification failed.');
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        window.history.replaceState(null, '', `${window.location.pathname}?view=account`);
        setNotice(data.message || 'Email verified and newsletter subscription activated!');
        if (data.customer) {
          onAuthSuccess(data.customer, data.subscriber || null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to verify email.');
      })
      .finally(() => {
        if (active) setVerifyingLink(false);
      });

    return () => {
      active = false;
    };
  }, [authParams, onAuthSuccess]);

  const loadCustomerOrders = useCallback(async () => {
    if (!customer) return;
    setOrdersLoading(true);
    try {
      const res = await fetch('/api/customer/orders', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      }
    } catch {
      // ignore transient errors
    } finally {
      setOrdersLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    if (customer && accountTab === 'orders') {
      loadCustomerOrders();
    }
  }, [customer, accountTab, loadCustomerOrders]);

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setNeedsResendEmail('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and contain both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/customer/signup', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          confirm_password: confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create customer account.');
        return;
      }
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      if (data.customer) {
        onAuthSuccess(data.customer, data.subscriber || null);
      } else {
        setPendingVerifyEmail(email.trim());
        setNotice(data.message || 'Account created!');
        setMode('verify-pending');
      }
    } catch {
      setError('Network error while creating your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleOAuthLogin = async (provider: 'google' | 'facebook') => {
    setError('');
    setNotice('');
    setNeedsResendEmail('');
    stopOAuthPolling();
    setOauthBusy(provider);

    const completeFromSession = async (): Promise<boolean> => {
      try {
        const meRes = await fetch('/api/customer/me', { credentials: 'include' });
        if (!meRes.ok) return false;
        const meData = await meRes.json();
        if (meData?.authenticated && meData.customer) {
          onAuthSuccess(meData.customer, meData.subscriber || null);
          return true;
        }
      } catch {
        // ignore transient errors
      }
      return false;
    };

    try {
      const res = await fetch(`/api/customer/oauth/${provider}/url`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        setError(
          data?.error ||
            `Unable to start ${provider === 'google' ? 'Google' : 'Facebook'} sign in.`
        );
        setOauthBusy(null);
        return;
      }

      const onMessage = async (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (!popupRef.current || event.source !== popupRef.current) return;
        const msg = event.data as
          | { type?: string; provider?: string; error?: string }
          | undefined;
        if (!msg || msg.provider !== provider) return;

        if (msg.type === 'OAUTH_AUTH_SUCCESS') {
          stopOAuthPolling();
          const loggedIn = await completeFromSession();
          setOauthBusy(null);
          if (!loggedIn) {
            setError(
              'Authentication completed, but session could not be restored. Please refresh and try again.'
            );
          }
        } else if (msg.type === 'OAUTH_AUTH_ERROR') {
          stopOAuthPolling();
          setOauthBusy(null);
          setError(
            msg.error ||
              `${provider === 'google' ? 'Google' : 'Facebook'} sign in failed.`
          );
        }
      };

      messageHandlerRef.current = onMessage;
      window.addEventListener('message', onMessage);

      const popup = window.open(
        data.url,
        'oauth_popup',
        'width=600,height=700'
      );
      if (!popup) {
        stopOAuthPolling();
        setOauthBusy(null);
        setError(
          'পপ-আপ ব্লক করা হয়েছে। অনুগ্রহ করে ব্রাউজার থেকে Pop-ups allow করে আবার চেষ্টা করুন।'
        );
        return;
      }

      popupRef.current = popup;
      pollTimerRef.current = window.setInterval(async () => {
        try {
          if (popup.closed) {
            stopOAuthPolling();
            await completeFromSession();
            setOauthBusy(null);
          }
        } catch {
          // ignore cross-origin window access error while popup is on provider domain
        }
      }, 500);
    } catch {
      stopOAuthPolling();
      setOauthBusy(null);
      setError('Network error while starting social sign in. Please try again.');
    }
  };

  const handleResendVerification = async (targetEmail: string) => {
    if (!targetEmail.trim()) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/customer/resend-verification', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: targetEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to resend verification email.');
        return;
      }
      setNotice(data.message || 'Verification email sent! Please check your inbox.');
    } catch {
      setError('Network error while resending verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setNeedsResendEmail('');
    setBusy(true);
    try {
      const res = await fetch('/api/customer/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid email or password.');
        if (data.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsResendEmail(email.trim());
        }
        return;
      }
      setPassword('');
      onAuthSuccess(data.customer, data.subscriber || null);
    } catch {
      setError('Network error while signing in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/customer/forgot-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to send reset email.');
        return;
      }
      setNotice(
        data.message ||
          'If an account exists for this email address, a password reset link has been sent.'
      );
    } catch {
      setError('Network error while requesting password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/customer/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          reset_token: resetToken || undefined,
          token_hash: recoveryTokenHash || undefined,
          access_token: recoveryAccessToken || undefined,
          new_password: password,
          confirm_password: confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      setResetToken('');
      setPassword('');
      setConfirmPassword('');
      window.history.replaceState(null, '', `${window.location.pathname}?view=account`);
      setNotice(data.message || 'Password updated! Please sign in with your new password.');
      setMode('login');
    } catch {
      setError('Network error while resetting password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingProfile(true);
    try {
      const res = await fetch('/api/customer/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          full_name: profileName,
          phone: profilePhone,
          delivery_address: profileAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to save profile.');
        return;
      }
      onProfileUpdated(data.customer, data.subscriber || null);
      setNotice('Profile saved successfully.');
    } catch {
      setError('Network error while saving profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleNewsletter = async (subscribe: boolean) => {
    setError('');
    setNotice('');
    setUpdatingNewsletter(true);
    try {
      const res = await fetch('/api/customer/newsletter', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ subscribe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to update newsletter preferences.');
        return;
      }
      if (customer) {
        onProfileUpdated(customer, data.subscriber);
      }
      setNotice(
        subscribe
          ? 'You are now subscribed to product & offer email updates.'
          : 'You have unsubscribed from marketing emails. Your customer account and orders remain active.'
      );
    } catch {
      setError('Network error while updating newsletter preference.');
    } finally {
      setUpdatingNewsletter(false);
    }
  };

  const handleCustomerLogout = async () => {
    setBusy(true);
    try {
      await fetch('/api/customer/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } finally {
      setBusy(false);
      onLogout();
    }
  };

  // ================= LOGGED-IN CUSTOMER ACCOUNT PORTAL =================
  if (customer) {
    const isSubscribed = subscriber?.status === 'Active';

    return (
      <main className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003B24]/75 hover:text-[#008A2E] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to {settings.site_name}</span>
          </button>

          <button
            type="button"
            onClick={handleCustomerLogout}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-red-50 hover:border-red-300 hover:text-red-700 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Account Summary Banner */}
        <section className="bg-[#003B24] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#008A2E] text-white text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Verified Customer Account
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  isSubscribed
                    ? 'bg-[#FFD43B] text-[#003B24]'
                    : 'bg-white/15 text-white/85'
                }`}
              >
                {isSubscribed ? 'Newsletter: Active' : 'Newsletter: Unsubscribed'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Welcome, {customer.full_name}
            </h1>
            <p className="text-xs sm:text-sm text-white/80 font-mono-num">{customer.email}</p>
          </div>

          <div className="text-xs text-white/75 space-y-1 md:text-right">
            <p>Member Since: {formatDateTime(customer.created_at)}</p>
            <p>Account Status: {customer.account_status}</p>
          </div>
        </section>

        {notice ? (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[#EAF7E8] border border-[#008A2E]/35 text-sm text-[#003B24] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#008A2E] shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        ) : null}

        {error ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        {/* Account Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#003B24]/12 pb-3">
          {(
            [
              { id: 'profile', label: 'My Profile', icon: User },
              { id: 'orders', label: 'My Orders', icon: Package },
              { id: 'wishlist', label: `Wishlist (${wishlistItems.length})`, icon: Heart },
              { id: 'rewards', label: 'Rewards & Refer', icon: Gift },
              { id: 'newsletter', label: 'Newsletter Status', icon: Mail },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = accountTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAccountTab(t.id);
                  setError('');
                  setNotice('');
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#008A2E] text-white'
                    : 'bg-[#EAF7E8]/60 text-[#003B24] hover:bg-[#EAF7E8]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Wishlist Tab */}
        {accountTab === 'wishlist' ? (
          <WishlistView
            compact
            items={wishlistItems}
            currencySymbol={settings.currency_symbol}
            isSignedIn={Boolean(customer)}
            onOpenProduct={(p) => onOpenProduct?.(p)}
            onOrderNow={(p) => onOrderNow?.(p)}
            onRemove={(id) => onRemoveWishlist?.(id)}
          />
        ) : null}

        {/* Rewards & Refer Tab */}
        {accountTab === 'rewards' ? (
          <RewardsAndReferralsPanel currencySymbol={settings.currency_symbol} />
        ) : null}

        {/* Profile Tab */}
        {accountTab === 'profile' ? (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-[#003B24]/12 rounded-2xl p-6 space-y-5 max-w-2xl"
          >
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              Customer Profile &amp; Saved Checkout Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#003B24] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#003B24] mb-1">
                  Verified Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={customer.email}
                  className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/15 bg-[#EAF7E8]/40 text-sm text-[#003B24]/70"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Phone Number (links checkout orders &amp; prefills checkout)
              </label>
              <input
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="e.g. 017XXXXXXXX"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm font-mono-num focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Default Delivery Address
              </label>
              <textarea
                rows={3}
                value={profileAddress}
                onChange={(e) => setProfileAddress(e.target.value)}
                placeholder="House, Road, Area, Thana, District..."
                className="w-full p-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        ) : null}

        {/* My Orders Tab */}
        {accountTab === 'orders' ? (
          <div className="bg-white border border-[#003B24]/12 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#003B24]">
                My Orders ({orders.length})
              </h2>
              <button
                type="button"
                onClick={loadCustomerOrders}
                className="text-xs font-semibold text-[#008A2E] hover:underline cursor-pointer"
              >
                Refresh Orders
              </button>
            </div>

            {ordersLoading ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#008A2E]" />
              </div>
            ) : orders.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-[#003B24]/70">
                  No orders linked to your account yet. Orders placed while signed in (or matching your saved phone number) appear here automatically.
                </p>
                <button
                  type="button"
                  onClick={onBackToStore}
                  className="px-5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  Browse Products
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="border border-[#003B24]/12 rounded-xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#003B24]/10 pb-3">
                      <div>
                        <span className="font-mono-num text-base font-bold text-[#003B24]">
                          {order.order_code}
                        </span>
                        <span className="block text-xs text-[#003B24]/65">
                          {formatDateTime(order.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-[#EAF7E8] text-[#008A2E] text-xs font-bold">
                          {order.status}
                        </span>
                        <span className="font-mono-num text-sm font-bold text-[#003B24]">
                          {formatPrice(order.total_amount, settings.currency_symbol)}
                        </span>
                      </div>
                    </div>

                    <ul className="space-y-1 text-xs text-[#003B24]/80">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.product_name} × {item.quantity}
                          </span>
                          <span className="font-mono-num font-semibold">
                            {formatPrice(item.line_total, settings.currency_symbol)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <span className="text-xs text-[#003B24]/65">
                        Delivery: {order.delivery_address}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTrackOrder(order.order_code, order.customer_phone)}
                        className="text-xs font-semibold text-[#008A2E] hover:underline cursor-pointer"
                      >
                        View Live Tracking →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Newsletter Status Tab */}
        {accountTab === 'newsletter' ? (
          <div className="bg-white border border-[#003B24]/12 rounded-2xl p-6 space-y-5 max-w-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#003B24]">
                  Newsletter &amp; New Product Email Updates
                </h2>
                <p className="text-xs text-[#003B24]/75">
                  Verified customers automatically receive new product launch announcements and special offers.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                  isSubscribed
                    ? 'bg-[#EAF7E8] text-[#008A2E]'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {subscriber?.status || 'Active'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#EAF7E8]/55 border border-[#008A2E]/15 text-xs">
              <div>
                <span className="text-[#003B24]/65 block">Subscriber Email</span>
                <strong className="font-mono-num text-[#003B24]">{customer.email}</strong>
              </div>
              <div>
                <span className="text-[#003B24]/65 block">Email Verification</span>
                <strong className="text-[#008A2E]">
                  {subscriber?.verification_status ? 'Verified' : 'Verified'}
                </strong>
              </div>
              <div>
                <span className="text-[#003B24]/65 block">Subscribed Date</span>
                <strong>
                  {subscriber?.subscribed_at ? formatDateTime(subscriber.subscribed_at) : '—'}
                </strong>
              </div>
              <div>
                <span className="text-[#003B24]/65 block">Unsubscribed Date</span>
                <strong>
                  {subscriber?.unsubscribed_at
                    ? formatDateTime(subscriber.unsubscribed_at)
                    : '—'}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isSubscribed ? (
                <button
                  type="button"
                  disabled={updatingNewsletter}
                  onClick={() => handleToggleNewsletter(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 text-red-700 bg-red-50/50 text-xs font-semibold hover:bg-red-100 transition-colors cursor-pointer"
                >
                  <BellOff className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {updatingNewsletter ? 'Updating...' : 'Unsubscribe from Marketing Emails'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updatingNewsletter}
                  onClick={() => handleToggleNewsletter(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
                >
                  <BellRing className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {updatingNewsletter ? 'Updating...' : 'Re-subscribe to Product Updates'}
                  </span>
                </button>
              )}
              <span className="text-[11px] text-[#003B24]/65">
                Unsubscribing only stops marketing emails — your account and orders stay safe.
              </span>
            </div>
          </div>
        ) : null}
      </main>
    );
  }

  // ================= LOGGED-OUT CUSTOMER SIGN UP / SIGN IN / VERIFY / RESET =================
  return (
    <main className="min-h-[75vh] flex items-center justify-center px-4 py-10 sm:py-12 bg-[#EAF7E8]/35">
      <div className="w-full max-w-md bg-white border border-[#003B24]/15 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
        <button
          type="button"
          onClick={onBackToStore}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#003B24]/70 hover:text-[#008A2E] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to {settings.site_name}</span>
        </button>

        {verifyingLink ? (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mx-auto" />
            <p className="text-sm font-semibold text-[#003B24]">
              Verifying your email &amp; activating your account...
            </p>
          </div>
        ) : null}

        {!verifyingLink && (mode === 'login' || mode === 'signup') ? (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EAF7E8]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
                setNeedsResendEmail('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#008A2E] text-white shadow-xs'
                  : 'text-[#003B24] hover:bg-white/70'
              }`}
            >
              Customer Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
                setNeedsResendEmail('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[#008A2E] text-white shadow-xs'
                  : 'text-[#003B24] hover:bg-white/70'
              }`}
            >
              Create Account
            </button>
          </div>
        ) : null}

        {notice ? (
          <div className="p-3 rounded-lg bg-[#EAF7E8] border border-[#008A2E]/35 text-xs text-[#003B24] leading-relaxed">
            {notice}
          </div>
        ) : null}

        {error ? (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
            <p>{error}</p>
            {needsResendEmail ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleResendVerification(needsResendEmail)}
                className="font-bold text-[#008A2E] hover:underline cursor-pointer"
              >
                Resend Verification Email →
              </button>
            ) : null}
          </div>
        ) : null}

        {/* SIGN UP FORM */}
        {!verifyingLink && mode === 'signup' ? (
          <form onSubmit={handleSignup} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <UserPlus className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Create Customer Account
              </h1>
            </div>

            <div>
              <label
                htmlFor="cust-signup-name"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Full Name *
              </label>
              <input
                id="cust-signup-name"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rahim Uddin"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cust-signup-email"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Email Address *
              </label>
              <input
                id="cust-signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cust-signup-password"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Password * (8+ chars, letter + number)
              </label>
              <div className="relative">
                <input
                  id="cust-signup-password"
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
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#003B24]/55 hover:text-[#003B24] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="cust-signup-confirm"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Confirm Password *
              </label>
              <input
                id="cust-signup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            {/* Required clear disclosure about automatic auto-login & newsletter subscription */}
            <div className="p-3 rounded-xl bg-[#EAF7E8]/70 border border-[#008A2E]/25 text-[11px] text-[#003B24]/85 leading-relaxed">
              সাইন আপ করার সাথে সাথেই আপনার অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে লগইন হয়ে যাবে এবং{' '}
              <strong>{settings.site_name}</strong>-এর নতুন পণ্য ও অফারের ইমেইল আপডেট চালু হবে।
              লগআউট না করা পর্যন্ত সেশন চলমান থাকবে এবং চাইলে যেকোনো সময় এক ক্লিকে{' '}
              <strong>Unsubscribe</strong> করতে পারবেন।
            </div>

            <button
              type="submit"
              disabled={busy || Boolean(oauthBusy)}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              {busy ? 'Creating Account...' : 'Create Account'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-[#003B24]/15" />
              </div>
              <div className="relative flex justify-center text-[11px] font-medium">
                <span className="bg-white px-2.5 text-[#003B24]/60">
                  অথবা সোশ্যাল অ্যাকাউন্ট দিয়ে
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy || Boolean(oauthBusy)}
                onClick={() => handleOAuthLogin('google')}
                className="w-full h-11 px-3 rounded-lg border border-[#003B24]/20 bg-white hover:bg-[#EAF7E8]/60 text-xs font-semibold text-[#003B24] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {oauthBusy === 'google' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" aria-hidden="true" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                )}
                <span>Sign in with Google</span>
              </button>

              <button
                type="button"
                disabled={busy || Boolean(oauthBusy)}
                onClick={() => handleOAuthLogin('facebook')}
                className="w-full h-11 px-3 rounded-lg border border-[#1877F2]/30 bg-[#1877F2] hover:bg-[#1464D0] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {oauthBusy === 'facebook' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" aria-hidden="true" />
                ) : (
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
                  </svg>
                )}
                <span>Sign in with Facebook</span>
              </button>
            </div>
            {!oauthProviders.google.configured && !oauthProviders.facebook.configured ? (
              <p className="text-[11px] text-[#003B24]/60 text-center">
                নোট: Google / Facebook লগইন চালু করতে Admin Settings &gt; Secrets-এ OAuth Client ID ও Secret যুক্ত থাকতে হবে। Email + Password দিয়ে সবসময় সরাসরি সাইন-আপ করা যাবে।
              </p>
            ) : null}
          </form>
        ) : null}

        {/* VERIFY PENDING SCREEN */}
        {!verifyingLink && mode === 'verify-pending' ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-full bg-[#EAF7E8] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Verify Your Email Address
            </h1>
            <p className="text-xs text-[#003B24]/80 leading-relaxed">
              We sent a verification email to{' '}
              <strong className="font-mono-num">{pendingVerifyEmail || email}</strong>. Click the
              verification link in your inbox to activate your account and automatic newsletter
              updates.
            </p>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleResendVerification(pendingVerifyEmail || email)}
                className="w-full h-10 rounded-lg border border-[#008A2E]/35 text-xs font-semibold text-[#008A2E] hover:bg-[#EAF7E8] cursor-pointer"
              >
                {busy ? 'Sending...' : 'Resend Verification Email'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="w-full h-10 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
              >
                Proceed to Customer Sign In
              </button>
            </div>
          </div>
        ) : null}

        {/* SIGN IN FORM */}
        {!verifyingLink && mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <User className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Customer Sign In
              </h1>
            </div>
            <p className="text-xs text-[#003B24]/70">
              Sign in to view your orders, saved delivery details, and newsletter preferences.
            </p>

            <div>
              <label
                htmlFor="cust-login-email"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Email Address
              </label>
              <input
                id="cust-login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cust-login-password"
                className="block text-xs font-semibold text-[#003B24] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="cust-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#003B24]/55 hover:text-[#003B24] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || Boolean(oauthBusy)}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              {busy ? 'Signing In...' : 'Sign In'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-[#003B24]/15" />
              </div>
              <div className="relative flex justify-center text-[11px] font-medium">
                <span className="bg-white px-2.5 text-[#003B24]/60">
                  অথবা সোশ্যাল অ্যাকাউন্ট দিয়ে
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy || Boolean(oauthBusy)}
                onClick={() => handleOAuthLogin('google')}
                className="w-full h-11 px-3 rounded-lg border border-[#003B24]/20 bg-white hover:bg-[#EAF7E8]/60 text-xs font-semibold text-[#003B24] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {oauthBusy === 'google' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" aria-hidden="true" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                )}
                <span>Sign in with Google</span>
              </button>

              <button
                type="button"
                disabled={busy || Boolean(oauthBusy)}
                onClick={() => handleOAuthLogin('facebook')}
                className="w-full h-11 px-3 rounded-lg border border-[#1877F2]/30 bg-[#1877F2] hover:bg-[#1464D0] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {oauthBusy === 'facebook' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" aria-hidden="true" />
                ) : (
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
                  </svg>
                )}
                <span>Sign in with Facebook</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('forgot');
                }}
                className="font-semibold text-[#008A2E] hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('signup');
                }}
                className="font-semibold text-[#003B24]/80 hover:text-[#008A2E] cursor-pointer"
              >
                New customer? Sign Up →
              </button>
            </div>
          </form>
        ) : null}

        {/* FORGOT PASSWORD FORM */}
        {!verifyingLink && mode === 'forgot' ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Forgot Password
              </h1>
            </div>
            <p className="text-xs text-[#003B24]/75">
              Enter your registered email address and we will send you a link to reset your password.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('login');
                }}
                className="px-4 h-11 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] cursor-pointer"
              >
                {busy ? 'Sending...' : 'Send Reset Link'}
              </button>
            </div>
          </form>
        ) : null}

        {/* RESET PASSWORD FORM */}
        {!verifyingLink && mode === 'reset' ? (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Set New Password
              </h1>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#003B24] mb-1">
                New Password (8+ chars, letter + number)
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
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
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] cursor-pointer"
            >
              {busy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}
