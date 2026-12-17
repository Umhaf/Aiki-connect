import React, { useEffect, useState } from 'react';
import { Briefcase, Cloud, ImagePlus, Search, Upload, X } from 'lucide-react';
import { ALL_NIGERIAN_STATES, getLgasForState } from '../data/nigeriaLocations.ts';
import { t, type Lang } from '../data/translations.ts';
import { authFetch, setInMemorySessionToken, signInWithGoogle } from '../lib/firebase.ts';
import { resizeImageFileToDataUrl } from '../lib/imageUpload.ts';
import type { AppView, NigerianBankOption, Subcategory } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  lang: Lang;
  initialTab?: 'login' | 'register' | 'otp' | 'forgot';
  initialRole?: 'customer' | 'provider';
  subcategories: Subcategory[];
  banks: NigerianBankOption[];
  onClose: () => void;
  onSuccess: (redirectView?: AppView) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  lang,
  initialTab = 'login',
  initialRole = 'customer',
  subcategories,
  banks,
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'otp' | 'forgot'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    phone: '+234',
    password: '',
    role: initialRole as 'customer' | 'provider',
    language: lang,
    state: 'Kano',
    lga: 'Nassarawa',
    // Worker / Company extra fields
    businessName: '',
    subcategoryId: subcategories[0]?.id || '',
    headline: '',
    bio: '',
    startingPriceNgn: '20000',
    serviceNeighborhood: 'Bompai',
    coverImageUrl: '',
    payoutBankCode: banks[0]?.code || '058',
    payoutAccountNumber: '',
    payoutAccountName: '',
  });
  const [otpTarget, setOtpTarget] = useState('+234');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setError(null);
      setNotice(null);
      setRegForm((prev) => ({
        ...prev,
        role: initialRole,
        language: lang,
        subcategoryId: prev.subcategoryId || subcategories[0]?.id || '',
      }));
    }
  }, [isOpen, initialTab, initialRole, lang, subcategories]);

  if (!isOpen) return null;

  const lgas = getLgasForState(regForm.state);

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 960, 0.82);
      setRegForm((prev) => ({ ...prev, coverImageUrl: dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process cover image.');
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      if (tab === 'register') {
        await authFetch('/api/auth/role-language', {
          method: 'PATCH',
          body: JSON.stringify({ role: regForm.role, language: regForm.language }),
        });
      }
      onSuccess('dashboard');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setError(data.error || 'Login failed.');
        return;
      }
      setInMemorySessionToken(data.token);
      onSuccess('dashboard');
      onClose();
    } catch {
      setError('Network error during login.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload =
        regForm.role === 'provider'
          ? {
              fullName: regForm.fullName,
              email: regForm.email,
              phone: regForm.phone,
              password: regForm.password,
              role: 'provider',
              language: regForm.language,
              state: regForm.state,
              lga: regForm.lga,
              businessName: regForm.businessName || regForm.fullName,
              headline: regForm.headline,
              bio: regForm.bio,
              startingPriceNgn: Number(regForm.startingPriceNgn) || 15000,
              subcategoryId: regForm.subcategoryId || undefined,
              coverImageUrl: regForm.coverImageUrl || undefined,
              serviceNeighborhood: regForm.serviceNeighborhood,
              payoutBankCode: regForm.payoutAccountNumber.trim() ? regForm.payoutBankCode : undefined,
              payoutAccountNumber: regForm.payoutAccountNumber.trim() || undefined,
              payoutAccountName: regForm.payoutAccountName.trim() || undefined,
            }
          : {
              fullName: regForm.fullName,
              email: regForm.email,
              phone: regForm.phone,
              password: regForm.password,
              role: 'customer',
              language: regForm.language,
              state: regForm.state,
              lga: regForm.lga,
            };

      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setError(data.error || 'Registration failed.');
        return;
      }
      setInMemorySessionToken(data.token);
      onSuccess('dashboard');
      onClose();
    } catch {
      setError('Network error during registration.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (purpose: 'verify_phone' | 'reset_password') => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const resp = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: otpTarget, purpose }),
      });
      const data = (await resp.json()) as {
        message?: string;
        previewCode?: string;
        error?: string;
      };
      if (!resp.ok) {
        setError(data.error || 'Could not send OTP.');
        return;
      }
      setNotice(
        data.previewCode
          ? `${data.message} Code: ${data.previewCode}`
          : data.message || 'OTP sent.',
      );
    } catch {
      setError('Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: otpTarget, code: otpCode }),
      });
      const data = (await resp.json()) as { verified?: boolean; error?: string };
      if (!resp.ok || !data.verified) {
        setError(data.error || 'Invalid OTP.');
        return;
      }
      onSuccess('dashboard');
      onClose();
    } catch {
      setError('Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: otpTarget, code: otpCode, newPassword }),
      });
      const data = (await resp.json()) as { reset?: boolean; error?: string };
      if (!resp.ok || !data.reset) {
        setError(data.error || 'Reset failed.');
        return;
      }
      setNotice('Password updated. You can sign in now.');
      setTab('login');
    } catch {
      setError('Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const isWorkerReg = regForm.role === 'provider';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto">
      <div
        className={`relative my-6 w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xl ${
          tab === 'register' && isWorkerReg ? 'max-w-xl' : 'max-w-md'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#102B50]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-xl font-bold text-[#102B50]">
          {tab === 'register'
            ? lang === 'ha'
              ? 'Bude Sabon Asusu (Sign Up)'
              : 'Create Your Account'
            : tab === 'otp'
            ? t(lang, 'phoneOtpTitle')
            : tab === 'forgot'
            ? 'Reset Password'
            : lang === 'ha'
            ? 'Shiga Asusun Ka (Login)'
            : 'Sign In to AikiConnect'}
        </h2>

        {/* Segmented tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#F1F4F8] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`rounded-lg py-2 ${
              tab === 'login' ? 'bg-white text-[#102B50] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'ha' ? 'Shiga (Login)' : 'Login'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`rounded-lg py-2 ${
              tab === 'register' ? 'bg-white text-[#102B50] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'ha' ? 'Yi Rajista' : 'Sign Up'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('otp');
              setError(null);
            }}
            className={`rounded-lg py-2 ${
              tab === 'otp' ? 'bg-white text-[#102B50] shadow-xs' : 'text-slate-600'
            }`}
          >
            Phone OTP
          </button>
        </div>

        {/* Role Selector FIRST on Register */}
        {tab === 'register' && (
          <div className="mt-4">
            <div className="text-xs font-semibold text-[#102B50] mb-2">
              {lang === 'ha'
                ? '1. Zabi Matsayinka:'
                : '1. Choose how you want to use AikiConnect:'}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRegForm({ ...regForm, role: 'customer' })}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  regForm.role === 'customer'
                    ? 'border-[#102B50] bg-[#102B50] text-white'
                    : 'border-slate-200 bg-[#F1F4F8] text-[#102B50] hover:border-[#102B50]'
                }`}
              >
                <Search className={`h-4 w-4 shrink-0 mt-0.5 ${regForm.role === 'customer' ? 'text-[#F28C28]' : 'text-[#102B50]'}`} />
                <div>
                  <div className="text-xs font-bold">
                    {lang === 'ha' ? 'Mai Neman Aiki' : 'Customer (Need Work)'}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${regForm.role === 'customer' ? 'text-slate-200' : 'text-slate-600'}`}>
                    {lang === 'ha'
                      ? 'Duba kamfanoni da hoton aikin su ka yi magana.'
                      : 'Browse company cover photos & hire pros.'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRegForm({ ...regForm, role: 'provider' })}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  regForm.role === 'provider'
                    ? 'border-[#F28C28] bg-[#F28C28] text-white'
                    : 'border-slate-200 bg-[#F1F4F8] text-[#102B50] hover:border-[#F28C28]'
                }`}
              >
                <Briefcase className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold">
                    {lang === 'ha' ? 'Me Aiki / Kamfani' : 'Worker / Company'}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${regForm.role === 'provider' ? 'text-orange-50' : 'text-slate-600'}`}>
                    {lang === 'ha'
                      ? 'Saka bayanan sana’a, cover image ka sami clients.'
                      : 'List your service, cover image & get clients.'}
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Google Sign-In for Cloud Sync */}
        {(tab === 'login' || tab === 'register') && (
          <div className="mt-4 space-y-1.5 rounded-xl border border-slate-200 bg-[#F1F4F8] p-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#102B50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#193d70] disabled:opacity-50"
            >
              <Cloud className="h-4 w-4 text-[#F28C28]" />
              {tab === 'register'
                ? isWorkerReg
                  ? lang === 'ha'
                    ? 'Ci gaba da Google a matsayin Me Aiki'
                    : 'Continue with Google as Worker / Company'
                  : lang === 'ha'
                  ? 'Ci gaba da Google a matsayin Mai Neman Aiki'
                  : 'Continue with Google as Customer'
                : t(lang, 'continueGoogle')}
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {notice}
          </div>
        )}

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Email or Phone</label>
              <input
                type="text"
                required
                value={loginForm.identifier}
                onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                placeholder="name@example.com or +234..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Password</label>
              <input
                type="password"
                required
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setTab('forgot')}
                className="font-medium text-[#F28C28] hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#F28C28] py-2.5 text-sm font-semibold text-white hover:bg-[#d97719] disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Login'}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="mt-4 space-y-3 max-h-[58vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder={isWorkerReg ? 'Your Full Name' : 'Full Name'}
                value={regForm.fullName}
                onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="tel"
                placeholder="+23480..."
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={regForm.state}
                onChange={(e) => {
                  const st = e.target.value;
                  const nextLgas = getLgasForState(st);
                  setRegForm({ ...regForm, state: st, lga: nextLgas[0] || '' });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {ALL_NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <select
                value={regForm.lga}
                onChange={(e) => setRegForm({ ...regForm, lga: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {lgas.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            {/* Extra rich freelancer-style fields ONLY for Worker / Company */}
            {isWorkerReg && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="text-xs font-bold text-[#102B50]">
                  {lang === 'ha'
                    ? '2. Bayanan Kamfani / Sana’a & Cover Image'
                    : '2. Company Profile & Sample Work Cover Image'}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Company / Business Name (e.g. Kano Solar Hub)"
                    value={regForm.businessName}
                    onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <select
                    value={regForm.subcategoryId}
                    onChange={(e) => setRegForm({ ...regForm, subcategoryId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {subcategories.map((s) => (
                      <option key={s.id} value={s.id}>
                        {lang === 'ha' ? s.nameHa : s.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Service Headline (e.g. 5kVA Solar & Inverter Setup)"
                    value={regForm.headline}
                    onChange={(e) => setRegForm({ ...regForm, headline: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    required
                    min={1000}
                    placeholder="Starting Price (₦)"
                    value={regForm.startingPriceNgn}
                    onChange={(e) => setRegForm({ ...regForm, startingPriceNgn: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>

                <textarea
                  rows={2}
                  required
                  placeholder="Describe your work, experience, and services offered..."
                  value={regForm.bio}
                  onChange={(e) => setRegForm({ ...regForm, bio: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />

                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    {lang === 'ha'
                      ? 'Hoton Cover na Samfurin Aiki (Cover Image)'
                      : 'Upload Work Cover Image (Shown on your service card)'}
                  </label>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#102B50]/40 bg-white px-4 py-2.5 text-xs font-semibold text-[#102B50] hover:bg-slate-50">
                      <Upload className="h-4 w-4 text-[#F28C28]" />
                      <span>{regForm.coverImageUrl ? 'Change Cover Photo' : 'Choose Cover Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverFileChange}
                        className="sr-only"
                      />
                    </label>
                    {regForm.coverImageUrl ? (
                      <div className="h-14 w-24 overflow-hidden rounded-lg border border-slate-200">
                        <img
                          src={regForm.coverImageUrl}
                          alt="Selected cover preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <ImagePlus className="h-3.5 w-3.5 text-slate-400" />
                        Recommended: clear photo of your work
                      </span>
                    )}
                  </div>
                </div>

                {/* Bank Account for Automatic Payouts */}
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="text-xs font-bold text-[#102B50]">
                    {lang === 'ha'
                      ? '3. Asusun Banki (Domin Tura Kudin Aiki Kai Tsaye)'
                      : '3. Bank Account for Automatic Job Payouts'}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={regForm.payoutBankCode}
                      onChange={(e) => setRegForm({ ...regForm, payoutBankCode: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      {banks.map((b) => (
                        <option key={b.code} value={b.code}>{b.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit Account Number"
                      value={regForm.payoutAccountNumber}
                      onChange={(e) =>
                        setRegForm({
                          ...regForm,
                          payoutAccountNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Account Holder Name (as registered at your bank)"
                    value={regForm.payoutAccountName}
                    onChange={(e) => setRegForm({ ...regForm, payoutAccountName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (6+ characters)"
              value={regForm.password}
              onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#F28C28] py-2.5 text-sm font-semibold text-white hover:bg-[#d97719] disabled:opacity-50"
            >
              {loading
                ? 'Creating account...'
                : isWorkerReg
                ? lang === 'ha'
                  ? 'Bude Shafin Kamfani / Me Aiki'
                  : 'Create Worker / Company Account'
                : lang === 'ha'
                ? 'Bude Shafin Mai Neman Aiki'
                : 'Create Customer Account'}
            </button>
          </form>
        )}

        {tab === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone Number or Email</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={otpTarget}
                  onChange={(e) => setOtpTarget(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSendOtp('verify_phone')}
                  className="rounded-xl bg-[#F28C28] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {t(lang, 'sendOtp')}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">6-Digit OTP Code</label>
              <input
                type="text"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#102B50] py-2.5 text-sm font-semibold text-white"
            >
              {t(lang, 'verifyOtp')}
            </button>
          </form>
        )}

        {tab === 'forgot' && (
          <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                required
                placeholder="Registered email or phone"
                value={otpTarget}
                onChange={(e) => setOtpTarget(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendOtp('reset_password')}
                className="rounded-xl bg-[#F28C28] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                Send Code
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="6-digit code"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="New password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#102B50] py-2.5 text-sm font-semibold text-white"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
