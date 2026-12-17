import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Briefcase,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  CreditCard,
  FileText,
  Globe,
  ImagePlus,
  Info,
  Landmark,
  LogOut,
  MapPin,
  MessageSquare,
  Plus,
  Save,
  Search,
  Send,
  Shield,
  Store,
  Trash2,
  Upload,
  User,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  ALL_NIGERIAN_STATES,
  KANO_PRIORITY_LGAS,
  getLgasForState,
  getNeighborhoodsForLga,
} from '../data/nigeriaLocations.ts';
import { formatNgn, type Lang } from '../data/translations.ts';
import { auth, authFetch, getActiveAuthToken, logOut } from '../lib/firebase.ts';
import {
  canUseFirestore,
  deleteJobDraftFromFirestore,
  removeSavedProviderFromFirestore,
  saveJobDraftToFirestore,
  syncUserProfileToFirestore,
} from '../lib/firestoreUser.ts';
import { resizeImageFileToDataUrl } from '../lib/imageUpload.ts';
import type {
  AppView,
  BookingItem,
  Category,
  ConversationItem,
  CurrentUser,
  FirestoreJobDraft,
  FirestoreUserBundle,
  JobRequestItem,
  NigerianBankOption,
  PortfolioItem,
  ProviderCard,
  Subcategory,
  SubscriptionPlan,
} from '../types.ts';
import { ProviderServiceCoverCard } from './MarketplaceHome.tsx';

export type DashSection = 'discover' | 'profile' | 'jobs' | 'bookings' | 'messages' | 'worker';

interface WorkspaceProps {
  lang: Lang;
  user: CurrentUser | null;
  categories: Category[];
  subcategories: Subcategory[];
  plans: SubscriptionPlan[];
  banks: NigerianBankOption[];
  providers: ProviderCard[];
  savedIds: string[];
  firestoreBundle: FirestoreUserBundle | null;
  initialSection?: DashSection | null;
  initialConvId?: string | null;
  onClearNavigationOverrides?: () => void;
  onNavigate: (view: AppView, slug?: string) => void;
  onToggleSave: (providerId: string) => void;
  onOpenAuth: () => void;
  onRefreshUser: () => void;
  onRefreshProviders: () => void;
  onRefreshFirestore: () => void;
  onToggleLang: () => void;
  onResumeDraft: (draft: FirestoreJobDraft) => void;
}

export const PostJobForm: React.FC<{
  user: CurrentUser | null;
  categories: Category[];
  subcategories: Subcategory[];
  targetProvider: ProviderCard | null;
  initialDraft?: FirestoreJobDraft | null;
  onOpenAuth: () => void;
  onCreated: () => void;
  onDraftSaved?: () => void;
}> = ({
  user,
  categories,
  subcategories,
  targetProvider,
  initialDraft,
  onOpenAuth,
  onCreated,
  onDraftSaved,
}) => {
  const [draftId, setDraftId] = useState<string | undefined>(initialDraft?.id);
  const [categoryId, setCategoryId] = useState(initialDraft?.categoryId || categories[0]?.id || '');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [state, setState] = useState(initialDraft?.state || 'Kano');
  const [lga, setLga] = useState(initialDraft?.lga || 'Nassarawa');
  const [neighborhood, setNeighborhood] = useState('Bompai');
  const [title, setTitle] = useState(initialDraft?.title || '');
  const [description, setDescription] = useState(initialDraft?.description || '');
  const [budgetNgn, setBudgetNgn] = useState(
    initialDraft?.budgetNgn ? String(initialDraft.budgetNgn) : '35000',
  );
  const [preferredDate, setPreferredDate] = useState('2026-12-20');
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (initialDraft) {
      setDraftId(initialDraft.id);
      setCategoryId(initialDraft.categoryId || categories[0]?.id || '');
      setState(initialDraft.state || 'Kano');
      setLga(initialDraft.lga || 'Nassarawa');
      setTitle(initialDraft.title || '');
      setDescription(initialDraft.description || '');
      setBudgetNgn(String(initialDraft.budgetNgn || 35000));
    }
  }, [initialDraft, categories]);

  useEffect(() => {
    if (!categoryId && categories[0]?.id) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const subs = subcategories.filter((s) => s.categoryId === categoryId);
  const lgas = getLgasForState(state);
  const neighborhoods = getNeighborhoodsForLga(state, lga);

  const handleSaveDraft = async () => {
    if (!user || !canUseFirestore()) {
      onOpenAuth();
      return;
    }
    setSavingDraft(true);
    setError(null);
    setDraftNotice(null);
    try {
      const savedId = await saveJobDraftToFirestore(user, {
        id: draftId,
        title: title.trim() || 'Untitled Job Request',
        categoryId: categoryId || 'general',
        state,
        lga,
        budgetNgn: Number(budgetNgn) || 0,
        description: description.trim() || 'Job details pending.',
        status: 'draft',
      });
      if (savedId) {
        setDraftId(savedId);
        setDraftNotice('Draft saved to Cloud Firestore. You can finish it anytime from My Account.');
        onDraftSaved?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save draft to Firestore.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const resp = await authFetch('/api/jobs', {
        method: 'POST',
        body: JSON.stringify({
          categoryId,
          subcategoryId: subcategoryId || undefined,
          targetProviderId: targetProvider?.id,
          title,
          description,
          state,
          lga,
          city: state,
          neighborhood,
          budgetNgn: Number(budgetNgn),
          preferredDate,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setError(data.error || 'Could not post job request.');
        return;
      }
      if (draftId && canUseFirestore()) {
        await saveJobDraftToFirestore(user, {
          id: draftId,
          title,
          categoryId,
          state,
          lga,
          budgetNgn: Number(budgetNgn),
          description,
          status: 'published',
        });
        onDraftSaved?.();
      }
      setSuccess(true);
      onCreated();
    } catch {
      setError('Network error submitting job request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    const text = `AikiConnect Job Request\nTitle: ${title}\nLocation: ${neighborhood}, ${lga}, ${state}\nBudget: ₦${Number(budgetNgn || 0).toLocaleString()}\nDetails: ${description}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102B50]">
        {targetProvider
          ? `Request Service from ${targetProvider.businessName}`
          : 'Post a Job Request'}
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Describe what you need done, where you are located, and your Naira budget.
      </p>

      {targetProvider?.isSampleListing && !success && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Info className="h-4 w-4 shrink-0 text-[#F28C28] mt-0.5" />
          <div>
            <strong>Sample Showcase Company:</strong> {targetProvider.businessName} is a sample demo listing. Your request will still be published to the live job board so active registered workers in {lga}, {state} can send you quotations.
          </div>
        </div>
      )}

      {success ? (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <h2 className="font-display text-lg font-bold text-emerald-900">Job Request Published</h2>
          <p className="mt-1 text-sm text-emerald-800">
            Active registered workers in {lga}, {state} will see your request and send Naira quotations.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onCreated}
              className="rounded-xl bg-[#102B50] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Go to My Requests
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Copied!' : 'Copy Request Summary'}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          {draftNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              {draftNotice}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                1. Service Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId('');
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                2. Specialty (Optional)
              </label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Any specialty in category</option>
                {subs.map((s) => (
                  <option key={s.id} value={s.id}>{s.nameEn}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
              3. Job Title
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Install 5kVA Solar Inverter and Surge Protector"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
              4. Work Details
            </label>
            <textarea
              rows={4}
              required
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what needs fixing or building, materials needed, or building type..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">State</label>
              <select
                value={state}
                onChange={(e) => {
                  const nextState = e.target.value;
                  setState(nextState);
                  const nextLgas = getLgasForState(nextState);
                  setLga(nextLgas[0] || '');
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                {ALL_NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">LGA</label>
              <select
                value={lga}
                onChange={(e) => setLga(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                {lgas.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">Neighborhood</label>
              <input
                type="text"
                list="neighborhood-options"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <datalist id="neighborhood-options">
                {neighborhoods.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                5. Estimated Budget (NGN / ₦)
              </label>
              <input
                type="number"
                required
                min={1000}
                value={budgetNgn}
                onChange={(e) => setBudgetNgn(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                Preferred Start Date
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              disabled={savingDraft}
              onClick={handleSaveDraft}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-[#F1F4F8] px-5 py-3 text-sm font-semibold text-[#102B50] hover:bg-slate-200 disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-[#F28C28]" />
              {savingDraft ? 'Saving Draft...' : 'Save Draft to Firestore'}
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-xl bg-[#F28C28] py-3 text-sm font-semibold text-white hover:bg-[#d97719] disabled:opacity-50"
            >
              {user ? (submitting ? 'Publishing...' : 'Publish Job Request') : 'Sign in to Publish Job'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};

export const CustomerProviderWorkspace: React.FC<WorkspaceProps> = ({
  lang,
  user,
  categories,
  subcategories,
  plans,
  banks,
  providers,
  savedIds,
  firestoreBundle,
  initialSection,
  initialConvId,
  onClearNavigationOverrides,
  onNavigate,
  onToggleSave,
  onOpenAuth,
  onRefreshUser,
  onRefreshProviders,
  onRefreshFirestore,
  onToggleLang,
  onResumeDraft,
}) => {
  const isWorker = user?.role === 'provider';
  const [section, setSection] = useState<DashSection>(() => {
    if (initialSection) return initialSection;
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('akc_dash_section') as DashSection | null;
      const valid: DashSection[] = ['discover', 'profile', 'jobs', 'bookings', 'messages', 'worker'];
      if (saved && valid.includes(saved)) return saved;
    }
    return isWorker ? 'worker' : 'discover';
  });
  const [showAlerts, setShowAlerts] = useState(false);

  // Customer Discovery filters inside dashboard
  const [discoverQ, setDiscoverQ] = useState('');
  const [discoverCat, setDiscoverCat] = useState('all');
  const [discoverLga, setDiscoverLga] = useState('all');

  const [jobs, setJobs] = useState<JobRequestItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConvId || null);
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; senderId: string; senderName: string; body: string; bookingRef?: string | null; createdAt: string }>
  >([]);
  const [chatInput, setChatInput] = useState('');

  // In-chat Worker Quote box
  const [inChatQuoteOpen, setInChatQuoteOpen] = useState(false);
  const [inChatQuote, setInChatQuote] = useState({
    amountNgn: '25000',
    estimatedDays: '2',
    message: '',
  });
  const [sendingInChatQuote, setSendingInChatQuote] = useState(false);

  const [notificationsList, setNotificationsList] = useState<
    Array<{ id: string; title: string; body: string; isRead: boolean; createdAt: string }>
  >([]);
  const [paymentHistory, setPaymentHistory] = useState<
    Array<{ id: string; reference: string; purpose: string; provider: string; amountNgn: number; status: string; createdAt: string }>
  >([]);
  const [earnings, setEarnings] = useState<{
    grossTotalNgn: number;
    commissionTotalNgn: number;
    netTotalNgn: number;
    subscriptionTier: string;
    payoutAccount?: {
      bankCode: string;
      bankName: string;
      maskedAccountNumber: string;
      accountName: string;
      hasAutoSplit: boolean;
    } | null;
    transactions: Array<{
      id: string;
      bookingCode: string;
      grossAmountNgn: number;
      commissionRatePercent: string;
      commissionAmountNgn: number;
      providerNetAmountNgn: number;
      status: string;
      payoutStatus?: string;
      payoutReference?: string | null;
      payoutDestinationLabel?: string | null;
    }>;
  } | null>(null);

  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // User Profile Editor state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    language: (lang === 'ha' ? 'ha' : 'en') as 'en' | 'ha',
    state: 'Kano',
    lga: 'Nassarawa',
    neighborhood: '',
    bio: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Quote & Review Modal state
  const [quoteModalJobId, setQuoteModalJobId] = useState<string | null>(null);
  const [quoteForm, setQuoteForm] = useState({ amountNgn: '35000', estimatedDays: '2', message: '' });
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });

  // Worker Profile & Cover Image Setup form
  const [provForm, setProvForm] = useState({
    businessName: user?.fullName || '',
    headline: '',
    bio: '',
    coverImageUrl: '',
    yearsExperience: '3',
    hourlyRateNgn: '6000',
    startingPriceNgn: '20000',
    serviceState: 'Kano',
    serviceLga: 'Nassarawa',
    serviceNeighborhood: 'Bompai',
    skillsText: '',
    selectedSubId: subcategories[0]?.id || '',
  });
  const [savingProvider, setSavingProvider] = useState(false);

  // Worker Nigerian Bank Account for automatic payouts
  const [bankForm, setBankForm] = useState({
    bankCode: banks[0]?.code || '058',
    accountNumber: '',
    accountName: '',
  });
  const [resolvingBank, setResolvingBank] = useState(false);
  const [savingBank, setSavingBank] = useState(false);

  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([]);
  const [portfolioForm, setPortfolioForm] = useState({
    title: '',
    locationLabel: 'Kano',
    imageUrl: '',
  });
  const [addingPortfolio, setAddingPortfolio] = useState(false);

  // Verification form
  const [verifForm, setVerifForm] = useState({
    requestedLevel: 'identity_verified',
    documentType: 'NIN',
    documentRef: '',
  });

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (initialSection) {
      if (isWorker && initialSection === 'discover') {
        setSection('worker');
      } else if (!isWorker && initialSection === 'worker') {
        setSection('discover');
      } else {
        setSection(initialSection);
      }
      onClearNavigationOverrides?.();
    }
  }, [initialSection, isWorker, onClearNavigationOverrides]);

  useEffect(() => {
    if (initialConvId) {
      setSelectedConvId(initialConvId);
    }
  }, [initialConvId]);

  useEffect(() => {
    if (isWorker && section === 'discover') {
      setSection('worker');
    } else if (!isWorker && section === 'worker') {
      setSection('discover');
    } else if (typeof window !== 'undefined') {
      window.localStorage.setItem('akc_dash_section', section);
    }
  }, [isWorker, section]);

  useEffect(() => {
    if (firestoreBundle) {
      setProfileForm({
        fullName: firestoreBundle.fullName || user?.fullName || '',
        phone: firestoreBundle.phone || user?.phone || '',
        language: firestoreBundle.language,
        state: firestoreBundle.state || 'Kano',
        lga: firestoreBundle.lga || 'Nassarawa',
        neighborhood: firestoreBundle.neighborhood || '',
        bio: firestoreBundle.bio || '',
      });
    } else if (user) {
      setProfileForm((prev) => ({
        ...prev,
        fullName: user.fullName || prev.fullName,
        phone: user.phone || prev.phone,
        language: user.language === 'ha' ? 'ha' : 'en',
      }));
    }
  }, [firestoreBundle, user]);

  // Pre-fill Worker Profile & Cover Photo from /api/auth/me
  useEffect(() => {
    if (!user || !isWorker) return;
    let active = true;
    (async () => {
      const resp = await authFetch('/api/auth/me');
      if (!resp.ok || !active) return;
      const d = (await resp.json()) as {
        providerProfile?: {
          businessName: string;
          headline: string;
          bio: string;
          coverImageUrl?: string | null;
          yearsExperience: number;
          hourlyRateNgn: number;
          startingPriceNgn: number;
          serviceState: string;
          serviceLga: string;
          serviceNeighborhood: string;
          skills?: string[];
          payoutBankCode?: string | null;
          payoutBankName?: string | null;
          payoutAccountNumber?: string | null;
          payoutAccountName?: string | null;
          services?: Array<{ subcategoryId: string }>;
          portfolio?: PortfolioItem[];
        } | null;
      };
      if (d.providerProfile && active) {
        const pp = d.providerProfile;
        setProvForm({
          businessName: pp.businessName || user.fullName,
          headline: pp.headline || '',
          bio: pp.bio || '',
          coverImageUrl: pp.coverImageUrl || pp.portfolio?.[0]?.imageUrl || '',
          yearsExperience: String(pp.yearsExperience ?? 3),
          hourlyRateNgn: String(pp.hourlyRateNgn ?? 6000),
          startingPriceNgn: String(pp.startingPriceNgn ?? 20000),
          serviceState: pp.serviceState || 'Kano',
          serviceLga: pp.serviceLga || 'Nassarawa',
          serviceNeighborhood: pp.serviceNeighborhood || 'Bompai',
          skillsText: (pp.skills || []).join(', '),
          selectedSubId: pp.services?.[0]?.subcategoryId || subcategories[0]?.id || '',
        });
        setBankForm((prev) => ({
          bankCode: pp.payoutBankCode || prev.bankCode || '058',
          accountNumber: pp.payoutAccountNumber || '',
          accountName: pp.payoutAccountName || '',
        }));
        setPortfolioItems(pp.portfolio || []);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, isWorker, subcategories]);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    try {
      const [jobsResp, bookResp, convResp, notifResp, payResp, earnResp] = await Promise.all([
        authFetch(`/api/jobs?scope=${user.role === 'provider' ? 'marketplace' : 'mine'}`),
        authFetch('/api/bookings'),
        authFetch('/api/conversations'),
        authFetch('/api/notifications'),
        authFetch('/api/payments/history'),
        authFetch('/api/provider/earnings'),
      ]);

      if (jobsResp.ok) {
        const d = (await jobsResp.json()) as { jobs: JobRequestItem[] };
        setJobs(d.jobs);
      }
      if (bookResp.ok) {
        const d = (await bookResp.json()) as { bookings: BookingItem[] };
        setBookings(d.bookings);
      }
      if (convResp.ok) {
        const d = (await convResp.json()) as { conversations: ConversationItem[] };
        setConversations(d.conversations);
        if (!selectedConvId && d.conversations[0]) {
          setSelectedConvId(d.conversations[0].id);
        }
      }
      if (notifResp.ok) {
        const d = (await notifResp.json()) as { notifications: typeof notificationsList };
        setNotificationsList(d.notifications);
      }
      if (payResp.ok) {
        const d = (await payResp.json()) as { payments: typeof paymentHistory };
        setPaymentHistory(d.payments);
      }
      if (earnResp.ok) {
        const d = (await earnResp.json()) as { earnings: typeof earnings };
        setEarnings(d.earnings);
      }
    } catch {
      setErrorMsg('Failed to load some account data.');
    }
  }, [user, selectedConvId]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // WebSocket setup for real-time messaging
  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      const token = await getActiveAuthToken();
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = token
        ? `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`
        : `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (selectedConvId) {
          ws.send(JSON.stringify({ type: 'conversation:join', conversationId: selectedConvId }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as {
            event: string;
            payload: {
              id: string;
              senderId: string;
              senderName: string;
              body: string;
              bookingRef?: string;
              createdAt: string;
              conversationId?: string;
            };
          };
          if (parsed.event === 'message:new') {
            if (parsed.payload.conversationId === selectedConvId) {
              setChatMessages((prev) =>
                prev.some((m) => m.id === parsed.payload.id) ? prev : [...prev, parsed.payload],
              );
            }
            loadWorkspaceData();
          } else if (
            parsed.event === 'booking:updated' ||
            parsed.event === 'quote:new' ||
            parsed.event === 'notification:new'
          ) {
            loadWorkspaceData();
          }
        } catch {
          // ignore
        }
      };
    })();

    return () => {
      active = false;
      wsRef.current?.close();
    };
  }, [user, selectedConvId, loadWorkspaceData]);

  useEffect(() => {
    if (!selectedConvId || !user) return;
    (async () => {
      const resp = await authFetch(`/api/conversations/${selectedConvId}/messages`);
      if (resp.ok) {
        const data = (await resp.json()) as { messages: typeof chatMessages };
        setChatMessages(data.messages);
        loadWorkspaceData();
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'conversation:join', conversationId: selectedConvId }));
      }
    })();
  }, [selectedConvId, user, loadWorkspaceData]);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8">
          <Cloud className="mx-auto h-10 w-10 text-[#F28C28]" />
          <h1 className="mt-4 font-display text-2xl font-bold text-[#102B50]">
            {lang === 'ha' ? 'Shiga Asusun Ka' : 'Sign in to open your dashboard'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {lang === 'ha'
              ? 'Shiga domin duba kamfanoni da hoton aikin su ko kuma karbar sakonnin clients.'
              : 'Sign in or create an account as a Customer or Worker/Company to access your tailored dashboard.'}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-6 rounded-xl bg-[#F28C28] px-6 py-3 text-sm font-semibold text-white hover:bg-[#d97719]"
          >
            {lang === 'ha' ? 'Shiga / Yi Rajista' : 'Login / Sign Up'}
          </button>
        </div>
      </section>
    );
  }

  const firestoreEnabled = canUseFirestore();
  const googlePhotoUrl = auth.currentUser?.photoURL || null;
  const initials = (profileForm.fullName || user.fullName || 'AK')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const activeConv = conversations.find((c) => c.id === selectedConvId) || null;
  const unreadChatCount = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  const unreadNotifs = notificationsList.filter((n) => !n.isRead).length;
  const profileLgas = getLgasForState(profileForm.state);

  // Filtered companies for Customer Dashboard "discover" feed
  const filteredDiscoverProviders = providers.filter((p) => {
    if (discoverCat !== 'all' && !p.services.some((s) => s.categorySlug === discoverCat)) {
      return false;
    }
    if (discoverLga !== 'all' && p.serviceLga !== discoverLga) {
      return false;
    }
    if (discoverQ.trim()) {
      const qLower = discoverQ.trim().toLowerCase();
      const hay = `${p.businessName} ${p.headline} ${p.bio} ${p.serviceLga} ${p.skills.join(' ')} ${p.services
        .map((s) => `${s.categoryNameEn} ${s.subcategoryNameEn}`)
        .join(' ')}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const handleSaveProfileToFirestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setBannerMsg(null);
    setErrorMsg(null);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('akc_lang', profileForm.language);
      }
      await authFetch('/api/auth/role-language', {
        method: 'PATCH',
        body: JSON.stringify({
          language: profileForm.language,
          fullName: profileForm.fullName,
          phone: profileForm.phone,
        }),
      });

      if (firestoreEnabled) {
        await syncUserProfileToFirestore(user, {
          ...profileForm,
          role: isWorker ? 'provider' : 'customer',
        });
        setBannerMsg(
          lang === 'ha'
            ? 'An adana bayananka a Cloud Firestore cikin nasara.'
            : 'Profile and preferences saved to Cloud Firestore.',
        );
        onRefreshFirestore();
      } else {
        setBannerMsg('Account settings updated successfully.');
      }
      onRefreshUser();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveSavedFromFirestore = async (providerId: string) => {
    await removeSavedProviderFromFirestore(providerId);
    await authFetch(`/api/saved-providers/${providerId}`, { method: 'POST' });
    onRefreshFirestore();
    onRefreshUser();
  };

  const handleDeleteDraftFromFirestore = async (draftId: string) => {
    await deleteJobDraftFromFirestore(draftId);
    onRefreshFirestore();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !chatInput.trim()) return;
    const resp = await authFetch(`/api/conversations/${selectedConvId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: chatInput }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { message: (typeof chatMessages)[number] };
      setChatMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]));
      setChatInput('');
      loadWorkspaceData();
    }
  };

  const handleSendInChatQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId) return;
    setSendingInChatQuote(true);
    setErrorMsg(null);
    try {
      const resp = await authFetch(`/api/conversations/${selectedConvId}/quote`, {
        method: 'POST',
        body: JSON.stringify({
          amountNgn: Number(inChatQuote.amountNgn),
          estimatedDays: Number(inChatQuote.estimatedDays) || 2,
          message: inChatQuote.message,
        }),
      });
      const d = (await resp.json()) as { error?: string; message?: (typeof chatMessages)[number] };
      if (!resp.ok) {
        setErrorMsg(d.error || 'Could not send quotation.');
        return;
      }
      if (d.message) {
        setChatMessages((prev) =>
          prev.some((m) => m.id === d.message!.id) ? prev : [...prev, d.message!],
        );
      }
      setInChatQuoteOpen(false);
      setInChatQuote({ amountNgn: '25000', estimatedDays: '2', message: '' });
      setBannerMsg('Official Naira quotation sent in chat! Client can accept and pay safely.');
      loadWorkspaceData();
    } finally {
      setSendingInChatQuote(false);
    }
  };

  const handleAcceptQuote = async (quoteId: string) => {
    setErrorMsg(null);
    const resp = await authFetch(`/api/quotes/${quoteId}/accept`, { method: 'POST' });
    const data = (await resp.json()) as { booking?: { bookingCode: string }; error?: string };
    if (!resp.ok) {
      setErrorMsg(data.error || 'Could not accept quote.');
      return;
    }
    setBannerMsg(`Booking ${data.booking?.bookingCode} created! Complete payment below to lock in your booking.`);
    setSection('bookings');
    loadWorkspaceData();
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteModalJobId) return;
    const resp = await authFetch('/api/quotes', {
      method: 'POST',
      body: JSON.stringify({
        jobRequestId: quoteModalJobId,
        amountNgn: Number(quoteForm.amountNgn),
        estimatedDays: Number(quoteForm.estimatedDays),
        message: quoteForm.message,
      }),
    });
    const data = (await resp.json()) as { error?: string };
    if (!resp.ok) {
      setErrorMsg(data.error || 'Could not submit quotation.');
      return;
    }
    setQuoteModalJobId(null);
    setBannerMsg('Quotation sent to customer.');
    loadWorkspaceData();
  };

  const handleBookingStatus = async (bookingId: string, status: string) => {
    const resp = await authFetch(`/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const data = (await resp.json()) as { error?: string };
    if (!resp.ok) {
      setErrorMsg(data.error || 'Could not update booking.');
      return;
    }
    setBannerMsg(`Booking updated to ${status}.`);
    loadWorkspaceData();
  };

  const handleStartPayment = async (
    purpose: 'booking' | 'subscription',
    gateway: 'paystack' | 'flutterwave',
    opts: { bookingId?: string; planCode?: string },
  ) => {
    setErrorMsg(null);
    const resp = await authFetch('/api/payments/initialize', {
      method: 'POST',
      body: JSON.stringify({ purpose, gateway, ...opts }),
    });
    const data = (await resp.json()) as {
      authorizationUrl?: string;
      activatedFreePlan?: boolean;
      error?: string;
    };
    if (data.activatedFreePlan) {
      setBannerMsg('Free plan active.');
      loadWorkspaceData();
      return;
    }
    if (!resp.ok || !data.authorizationUrl) {
      setErrorMsg(data.error || 'Payment initialization unavailable.');
      return;
    }
    window.location.href = data.authorizationUrl;
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    const resp = await authFetch(`/api/bookings/${reviewBookingId}/review`, {
      method: 'POST',
      body: JSON.stringify(reviewForm),
    });
    const data = (await resp.json()) as { error?: string };
    if (!resp.ok) {
      setErrorMsg(data.error || 'Review submission failed.');
      return;
    }
    setReviewBookingId(null);
    setBannerMsg('Thank you! Your review has been published.');
    loadWorkspaceData();
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 960, 0.82);
      setProvForm((prev) => ({ ...prev, coverImageUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process cover photo.');
    }
  };

  const handlePortfolioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 960, 0.82);
      setPortfolioForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process sample photo.');
    }
  };

  const handleSaveProviderProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProvider(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const resp = await authFetch('/api/provider/profile', {
        method: 'PUT',
        body: JSON.stringify({
          ...provForm,
          yearsExperience: Number(provForm.yearsExperience),
          hourlyRateNgn: Number(provForm.hourlyRateNgn),
          startingPriceNgn: Number(provForm.startingPriceNgn),
          skills: provForm.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          subcategoryIds: provForm.selectedSubId ? [provForm.selectedSubId] : [],
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Failed to save company profile.');
        return;
      }
      setBannerMsg('Company profile & cover image saved and live for clients.');
      onRefreshUser();
      onRefreshProviders();
    } finally {
      setSavingProvider(false);
    }
  };

  const handleAddPortfolioItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolioForm.title.trim() || !portfolioForm.imageUrl) {
      setErrorMsg('Please enter a project title and select a sample work image.');
      return;
    }
    setAddingPortfolio(true);
    setErrorMsg(null);
    try {
      const resp = await authFetch('/api/provider/portfolio', {
        method: 'POST',
        body: JSON.stringify(portfolioForm),
      });
      const d = (await resp.json()) as { item?: PortfolioItem; error?: string };
      if (!resp.ok || !d.item) {
        setErrorMsg(d.error || 'Could not add sample work photo.');
        return;
      }
      setPortfolioItems((prev) => [...prev, d.item!]);
      setPortfolioForm({ title: '', locationLabel: provForm.serviceLga || 'Kano', imageUrl: '' });
      setBannerMsg('Sample work photo added to your company showcase.');
      onRefreshProviders();
    } finally {
      setAddingPortfolio(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/provider/verification', {
      method: 'POST',
      body: JSON.stringify(verifForm),
    });
    const data = (await resp.json()) as { error?: string };
    if (!resp.ok) {
      setErrorMsg(data.error || 'Failed to submit verification.');
      return;
    }
    setBannerMsg('Verification documents submitted for review.');
    setVerifForm({ ...verifForm, documentRef: '' });
  };

  const handleResolveBankAccount = async () => {
    if (!/^\d{10}$/.test(bankForm.accountNumber.trim())) {
      setErrorMsg('Enter a valid 10-digit Nigerian account number first.');
      return;
    }
    setResolvingBank(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const resp = await authFetch('/api/provider/bank-resolve', {
        method: 'POST',
        body: JSON.stringify({
          bankCode: bankForm.bankCode,
          accountNumber: bankForm.accountNumber.trim(),
        }),
      });
      const d = (await resp.json()) as {
        accountName?: string | null;
        bankName?: string;
        liveVerified?: boolean;
        error?: string;
      };
      if (!resp.ok) {
        setErrorMsg(d.error || 'Could not verify bank account.');
        return;
      }
      if (d.accountName) {
        setBankForm((prev) => ({ ...prev, accountName: d.accountName! }));
        setBannerMsg(`Verified Account Name: ${d.accountName} (${d.bankName})`);
      } else {
        setBannerMsg(`10-digit ${d.bankName} number checked. Enter your Account Holder Name below and save.`);
      }
    } finally {
      setResolvingBank(false);
    }
  };

  const handleSavePayoutBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(bankForm.accountNumber.trim())) {
      setErrorMsg('Account number must be exactly 10 digits.');
      return;
    }
    setSavingBank(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const resp = await authFetch('/api/provider/payout-account', {
        method: 'PUT',
        body: JSON.stringify({
          bankCode: bankForm.bankCode,
          accountNumber: bankForm.accountNumber.trim(),
          accountName: bankForm.accountName.trim(),
        }),
      });
      const d = (await resp.json()) as {
        error?: string;
        payoutAccount?: { bankName: string; maskedAccountNumber: string; accountName: string };
      };
      if (!resp.ok) {
        setErrorMsg(d.error || 'Could not save bank payout account.');
        return;
      }
      setBannerMsg(
        `Bank account saved (${d.payoutAccount?.bankName} ${d.payoutAccount?.maskedAccountNumber}). Client job payments now split & settle automatically (90% to your bank, 10% platform commission).`,
      );
      loadWorkspaceData();
    } finally {
      setSavingBank(false);
    }
  };

  const navTabs: Array<{
    id: DashSection;
    label: string;
    badge?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = isWorker
    ? [
        { id: 'worker', label: lang === 'ha' ? 'Kamfani & Kudi' : 'Company & Earnings', icon: Wrench },
        { id: 'messages', label: lang === 'ha' ? 'Sakonnin Clients' : 'Client Inbox', badge: unreadChatCount, icon: MessageSquare },
        { id: 'jobs', label: lang === 'ha' ? 'Ayyukan da Suka Zo' : 'Job Board', icon: Briefcase },
        { id: 'bookings', label: lang === 'ha' ? 'Ayyukan da Aka Karba' : 'Bookings', icon: UserCheck },
        { id: 'profile', label: lang === 'ha' ? 'Asusu' : 'Account', icon: User },
      ]
    : [
        { id: 'discover', label: lang === 'ha' ? 'Kamfanoni & Ayyuka' : 'Explore Services', icon: Store },
        { id: 'messages', label: lang === 'ha' ? 'Sakonni' : 'Messages', badge: unreadChatCount, icon: MessageSquare },
        { id: 'jobs', label: lang === 'ha' ? 'Ayyukan da Na Nema' : 'My Requests', icon: Briefcase },
        { id: 'bookings', label: lang === 'ha' ? 'Booking & Biya' : 'Bookings & Pay', icon: UserCheck },
        { id: 'profile', label: lang === 'ha' ? 'Bayanan Ka' : 'Profile', icon: User },
      ];

  return (
    <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* 1. Role-Specific Clean Top Header Card (NO Cross-Role Switcher) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-[#102B50] flex items-center justify-center text-white">
              {isWorker && provForm.coverImageUrl ? (
                <img
                  src={provForm.coverImageUrl}
                  alt={provForm.businessName || user.fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : googlePhotoUrl ? (
                <img
                  src={googlePhotoUrl}
                  alt={profileForm.fullName || user.fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold text-[#F28C28]">{initials}</span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className={isWorker ? 'text-[#F28C28]' : 'text-[#102B50]'}>
                  {isWorker
                    ? lang === 'ha'
                      ? 'Shafin Kamfani / Me Aiki'
                      : 'Worker / Company Workspace'
                    : lang === 'ha'
                    ? 'Shafin Mai Neman Aiki'
                    : 'Customer Workspace'}
                </span>
                {firestoreEnabled && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Cloud Synced
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#102B50] truncate">
                {isWorker
                  ? provForm.businessName || profileForm.fullName || user.fullName
                  : profileForm.fullName || user.fullName}
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 truncate">
                {user.email} · {profileForm.lga}, {profileForm.state}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAlerts((prev) => !prev)}
              aria-label="Toggle notifications"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#F1F4F8]"
            >
              <Bell className="h-4 w-4 text-[#F28C28]" />
              <span className="font-mono-tabular">{unreadNotifs}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F1F4F8] px-3 py-2 text-xs font-semibold text-[#102B50] hover:bg-slate-200"
            >
              <Globe className="h-3.5 w-3.5 text-[#F28C28]" />
              <span>{lang === 'en' ? 'Hausa' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => logOut().then(onRefreshUser)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{lang === 'ha' ? 'Fita' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {showAlerts && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#102B50]">Recent Alerts</span>
              <button
                type="button"
                onClick={() => setShowAlerts(false)}
                className="text-xs text-slate-500 hover:text-[#102B50]"
              >
                Close
              </button>
            </div>
            {notificationsList.length === 0 ? (
              <p className="text-xs text-slate-500">No new notifications right now.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {notificationsList.slice(0, 4).map((n) => (
                  <div key={n.id} className="rounded-xl bg-[#F1F4F8] p-3">
                    <div className="text-xs font-semibold text-[#102B50]">{n.title}</div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Role-Specific Quick Summary Cards */}
      {isWorker ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setSection('messages')}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#F28C28]"
          >
            <div>
              <div className="text-xs font-medium text-slate-600">
                {lang === 'ha' ? 'Sakonnin Clients' : 'Incoming Client Messages'}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#102B50]">
                {conversations.length}
                {unreadChatCount > 0 && (
                  <span className="ml-2 text-xs font-semibold text-[#F28C28]">
                    ({unreadChatCount} new)
                  </span>
                )}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F4F8] text-[#F28C28]">
              <MessageSquare className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('jobs')}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#102B50]"
          >
            <div>
              <div className="text-xs font-medium text-slate-600">
                {lang === 'ha' ? 'Ayyukan da Suka Zo' : 'Open Job Requests'}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#102B50]">
                {jobs.length}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F4F8] text-[#102B50]">
              <Briefcase className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('worker')}
            className="flex items-center justify-between rounded-2xl bg-[#102B50] p-5 text-left text-white transition-colors hover:bg-[#193d70]"
          >
            <div>
              <div className="text-xs font-medium text-orange-200">
                {lang === 'ha' ? 'Kudin da Ka Samu' : 'Net Worker Earnings'}
              </div>
              <div className="mt-1 font-mono-tabular text-xl font-bold">
                {formatNgn(earnings?.netTotalNgn || 0)}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F28C28] text-white">
              <Wrench className="h-5 w-5" />
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setSection('discover')}
            className="flex items-center justify-between rounded-2xl bg-[#102B50] p-5 text-left text-white transition-colors hover:bg-[#193d70]"
          >
            <div>
              <div className="text-xs font-medium text-orange-200">
                {lang === 'ha' ? 'Zabi Kamfani' : 'Companies with Work Samples'}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold">
                {providers.length}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F28C28] text-white">
              <Store className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('messages')}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#F28C28]"
          >
            <div>
              <div className="text-xs font-medium text-slate-600">
                {lang === 'ha' ? 'Sakonni & Farashi' : 'Company Chats & Quotes'}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#102B50]">
                {conversations.length}
                {unreadChatCount > 0 && (
                  <span className="ml-2 text-xs font-semibold text-[#F28C28]">
                    ({unreadChatCount} new)
                  </span>
                )}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F4F8] text-[#F28C28]">
              <MessageSquare className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('bookings')}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#102B50]"
          >
            <div>
              <div className="text-xs font-medium text-slate-600">
                {lang === 'ha' ? 'Booking & Biya' : 'Active Bookings'}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#102B50]">
                {bookings.length}
              </div>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F4F8] text-[#102B50]">
              <UserCheck className="h-5 w-5" />
            </span>
          </button>
        </div>
      )}

      {/* 3. Tab Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {navTabs.map((tabItem) => {
          const Icon = tabItem.icon;
          const active = section === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setSection(tabItem.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#102B50] text-white'
                  : 'bg-[#F1F4F8] text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#F28C28]' : 'text-slate-500'}`} />
              <span>{tabItem.label}</span>
              {typeof tabItem.badge === 'number' && tabItem.badge > 0 && (
                <span className="font-mono-tabular rounded-md bg-[#F28C28] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {tabItem.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {bannerMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {bannerMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* 4A. CUSTOMER ONLY: FIVERR-STYLE DISCOVER SERVICES & COMPANIES */}
      {section === 'discover' && !isWorker && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50]">
                  {lang === 'ha'
                    ? 'Zabi Aiki Ko Kamfani Daga Hoton Aikin Su'
                    : 'Choose a Service or Company by Their Work Cover Photo'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {lang === 'ha'
                    ? 'Danna kowane kamfani domin duba bayanan su, hotunan aiki, da inda zaka musu magana kai tsaye.'
                    : 'Select any company to inspect their sample work, Naira pricing, and message them directly.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('post-job')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F28C28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#d97719] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {lang === 'ha' ? 'Bada Sabon Aiki' : 'Post Custom Request'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={discoverQ}
                  onChange={(e) => setDiscoverQ(e.target.value)}
                  placeholder={lang === 'ha' ? 'Nemo aiki (misali Solar, Tailor, Plumber)...' : 'Search service or company...'}
                  className="w-full bg-transparent text-sm text-[#102B50] focus:outline-none"
                />
              </div>

              <select
                value={discoverCat}
                onChange={(e) => setDiscoverCat(e.target.value)}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B50]"
              >
                <option value="all">{lang === 'ha' ? 'Dukkan Ayyuka (9)' : 'All 9 Service Categories'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {lang === 'ha' ? c.nameHa : c.nameEn}
                  </option>
                ))}
              </select>

              <select
                value={discoverLga}
                onChange={(e) => setDiscoverLga(e.target.value)}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-sm text-[#102B50]"
              >
                <option value="all">{lang === 'ha' ? 'Dukkan Garuruwan Kano' : 'All Kano LGAs'}</option>
                {KANO_PRIORITY_LGAS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredDiscoverProviders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="font-semibold text-[#102B50]">No companies matched your filter.</p>
              <button
                type="button"
                onClick={() => {
                  setDiscoverQ('');
                  setDiscoverCat('all');
                  setDiscoverLga('all');
                }}
                className="mt-3 rounded-xl bg-[#102B50] px-4 py-2 text-xs font-semibold text-white"
              >
                Show All Companies
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDiscoverProviders.map((prov) => {
                const isSaved = savedIds.includes(prov.id);
                return (
                  <ProviderServiceCoverCard
                    key={prov.id}
                    prov={prov}
                    lang={lang}
                    onSelect={(slug) => onNavigate('provider-detail', slug)}
                    actionButton={
                      <button
                        type="button"
                        onClick={() => onToggleSave(prov.id)}
                        aria-label={isSaved ? 'Remove from saved' : 'Save company'}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F4F8] hover:text-[#F28C28]"
                      >
                        <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-[#F28C28] text-[#F28C28]' : ''}`} />
                      </button>
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4B. PROFILE SECTION (Strictly scoped to Customer vs Worker) */}
      {section === 'profile' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfileToFirestore}
            className="lg:col-span-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7"
          >
            <div>
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
                <User className="h-4 w-4 text-[#F28C28]" />
                <h2 className="font-display text-base font-bold text-[#102B50]">
                  1. Personal & Contact Details
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    maxLength={32}
                    placeholder="+23480..."
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={user.email}
                    className="w-full rounded-xl border border-slate-200 bg-[#F1F4F8] px-3.5 py-2.5 text-sm text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    Preferred Language
                  </label>
                  <select
                    value={profileForm.language}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        language: e.target.value === 'ha' ? 'ha' : 'en',
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  >
                    <option value="en">English (EN)</option>
                    <option value="ha">Hausa (HA)</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
                <MapPin className="h-4 w-4 text-[#F28C28]" />
                <h2 className="font-display text-base font-bold text-[#102B50]">
                  2. Location Details
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">State</label>
                  <select
                    value={profileForm.state}
                    onChange={(e) => {
                      const st = e.target.value;
                      const lgas = getLgasForState(st);
                      setProfileForm({ ...profileForm, state: st, lga: lgas[0] || 'Kano' });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    {ALL_NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">LGA</label>
                  <select
                    value={profileForm.lga}
                    onChange={(e) => setProfileForm({ ...profileForm, lga: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    {profileLgas.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                    Neighborhood
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Hotoro, Bompai"
                    value={profileForm.neighborhood}
                    onChange={(e) => setProfileForm({ ...profileForm, neighborhood: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">Short Bio</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder={isWorker ? 'Brief intro for your worker account...' : 'Address notes or home/office preferences...'}
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
              <p className="text-xs text-slate-500">
                {firestoreEnabled
                  ? 'Changes save securely to Cloud Firestore.'
                  : 'Your account settings are saved to AikiConnect.'}
              </p>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B50] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#193d70] disabled:opacity-50 shrink-0"
              >
                <Save className="h-4 w-4 text-[#F28C28]" />
                {savingProfile ? 'Saving...' : 'Save Account'}
              </button>
            </div>
          </form>

          {/* Right Column: Customer sees Saved Companies & Drafts; Worker sees Worker Shortcuts */}
          <div className="lg:col-span-5 space-y-6">
            {isWorker ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#102B50]">
                  Company Showcase & Client Inbox
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Keep your Company Cover Image and work portfolio updated so customers looking for your trade can find and message you right away.
                </p>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSection('worker')}
                    className="rounded-xl bg-[#102B50] px-4 py-2.5 text-xs font-semibold text-white text-left flex items-center justify-between"
                  >
                    <span>Edit Company Profile & Cover Photo</span>
                    <Wrench className="h-4 w-4 text-[#F28C28]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('messages')}
                    className="rounded-xl bg-[#F28C28] px-4 py-2.5 text-xs font-semibold text-white text-left flex items-center justify-between"
                  >
                    <span>Open Client Inbox ({conversations.length} chats)</span>
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-base font-bold text-[#102B50] inline-flex items-center gap-2">
                      <Bookmark className="h-4 w-4 text-[#F28C28]" />
                      Saved Companies ({firestoreBundle?.savedProviders.length || 0})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSection('discover')}
                      className="text-xs font-semibold text-[#F28C28] hover:underline"
                    >
                      Explore Services →
                    </button>
                  </div>
                  {!firestoreBundle || firestoreBundle.savedProviders.length === 0 ? (
                    <div className="rounded-xl bg-[#F1F4F8] p-4 text-xs text-slate-600">
                      No saved companies yet. Bookmark any company card to keep them handy here.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {firestoreBundle.savedProviders.map((sp) => (
                        <div
                          key={sp.providerId}
                          className="flex items-center justify-between rounded-xl bg-[#F1F4F8] px-4 py-3"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onNavigate('provider-detail', sp.providerSlug)}
                              className="text-sm font-semibold text-[#102B50] hover:underline truncate block text-left"
                            >
                              {sp.businessName}
                            </button>
                            <div className="text-[11px] text-slate-500">{sp.serviceLga}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSavedFromFirestore(sp.providerId)}
                            aria-label={`Remove ${sp.businessName}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-base font-bold text-[#102B50] inline-flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#F28C28]" />
                      Saved Job Drafts ({firestoreBundle?.jobDrafts.length || 0})
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('post-job')}
                      className="text-xs font-semibold text-[#F28C28] hover:underline"
                    >
                      New Request →
                    </button>
                  </div>
                  {!firestoreBundle || firestoreBundle.jobDrafts.length === 0 ? (
                    <div className="rounded-xl bg-[#F1F4F8] p-4 text-xs text-slate-600">
                      Save unfinished job requests as drafts anytime to resume them here.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {firestoreBundle.jobDrafts.map((dr) => (
                        <div
                          key={dr.id}
                          className="flex items-center justify-between rounded-xl bg-[#F1F4F8] px-4 py-3 gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-[#102B50] truncate">{dr.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {dr.lga}, {dr.state} · {formatNgn(dr.budgetNgn)} · {dr.status}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {dr.status === 'draft' && (
                              <button
                                type="button"
                                onClick={() => onResumeDraft(dr)}
                                className="rounded-lg bg-[#102B50] px-3 py-1.5 text-[11px] font-semibold text-white"
                              >
                                Continue
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteDraftFromFirestore(dr.id)}
                              aria-label="Delete draft"
                              className="rounded-lg p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 5. SECTION: JOBS & QUOTES */}
      {section === 'jobs' && (
        <div className="space-y-4">
          {jobs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              {isWorker ? (
                <>
                  <p className="font-semibold text-[#102B50]">No open job requests on the board yet.</p>
                  <p className="mt-1 text-xs text-slate-600 max-w-md mx-auto">
                    Clients can also message your company directly in Client Inbox once your cover image and service profile are live.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('worker')}
                    className="mt-4 rounded-xl bg-[#102B50] px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    Update Company Cover & Profile
                  </button>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#102B50]">No custom job requests yet.</p>
                  <p className="mt-1 text-xs text-slate-600">
                    You can message any company directly from Explore Services or post a custom request.
                  </p>
                  <div className="mt-4 flex justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSection('discover')}
                      className="rounded-xl bg-[#102B50] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Explore Companies
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('post-job')}
                      className="rounded-xl bg-[#F28C28] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Post a Request
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className={`rounded-2xl border p-6 ${
                  job.isDirectForMe
                    ? 'border-[#F28C28] bg-orange-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      {job.isDirectForMe && (
                        <span className="rounded-md bg-[#F28C28] px-2 py-0.5 text-[11px] font-bold text-white">
                          {lang === 'ha' ? 'Neman Aiki Kai Tsaye' : 'Direct Request for You'}
                        </span>
                      )}
                      <span>
                        {job.categoryNameEn} · {job.neighborhood}, {job.lga}, {job.state} · Status:{' '}
                        <strong className="text-[#102B50]">{job.status}</strong>
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-display text-lg font-bold text-[#102B50]">{job.title}</h2>
                    <p className="mt-1.5 text-sm text-slate-600">{job.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-500">Budget</div>
                    <div className="font-mono-tabular text-lg font-bold text-[#102B50]">
                      {formatNgn(job.budgetNgn)}
                    </div>
                    {isWorker && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuoteModalJobId(job.id);
                          setQuoteForm({
                            amountNgn: String(job.budgetNgn),
                            estimatedDays: '2',
                            message: '',
                          });
                        }}
                        className="mt-2 rounded-xl bg-[#F28C28] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Send Quotation
                      </button>
                    )}
                  </div>
                </div>

                {job.quotes.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-4 space-y-2.5">
                    <div className="text-xs font-semibold text-[#102B50]">
                      Quotations ({job.quotes.length})
                    </div>
                    {job.quotes.map((q) => (
                      <div
                        key={q.id}
                        className="flex flex-col justify-between gap-3 rounded-xl bg-[#F1F4F8] p-3.5 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#102B50]">
                            {q.businessName} · <span className="font-mono-tabular">{formatNgn(q.amountNgn)}</span> ({q.estimatedDays} days)
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">{q.message}</p>
                        </div>
                        {job.customerId === user.id && q.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptQuote(q.id)}
                            className="rounded-xl bg-[#102B50] px-4 py-2 text-xs font-semibold text-white shrink-0"
                          >
                            Accept & Pay Safely
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 6. SECTION: BOOKINGS & PAYMENTS */}
      {section === 'bookings' && (
        <div className="space-y-6">
          <div className="space-y-4">
            {bookings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                No active bookings yet. Accept a company quotation inside Messages or Job Requests to create a protected booking.
              </div>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="font-mono-tabular text-xs font-semibold text-[#F28C28]">
                        {b.bookingCode} · {b.status} · Payment: {b.paymentStatus}
                      </div>
                      <h2 className="mt-1 font-display text-lg font-bold text-[#102B50]">{b.jobTitle}</h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Company: {b.providerBusinessName} · Client: {b.customerName} · {b.location}
                      </p>
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-[#102B50]">
                      {formatNgn(b.agreedAmountNgn)}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    {isWorker && (b.status === 'Accepted' || b.status === 'Confirmed') && (
                      <button
                        type="button"
                        onClick={() => handleBookingStatus(b.id, 'In Progress')}
                        className="rounded-xl bg-[#102B50] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Start Job
                      </button>
                    )}
                    {isWorker && b.status === 'In Progress' && (
                      <button
                        type="button"
                        onClick={() => handleBookingStatus(b.id, 'Completed')}
                        className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Completed
                      </button>
                    )}
                    {b.customerId === user.id && b.status === 'In Progress' && (
                      <button
                        type="button"
                        onClick={() => handleBookingStatus(b.id, 'Completed')}
                        className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Completion
                      </button>
                    )}
                    {b.customerId === user.id && b.paymentStatus !== 'paid' && b.status !== 'Cancelled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartPayment('booking', 'paystack', { bookingId: b.id })}
                          className="rounded-xl bg-[#F28C28] px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Pay with Paystack
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartPayment('booking', 'flutterwave', { bookingId: b.id })}
                          className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-[#102B50]"
                        >
                          Pay with Flutterwave
                        </button>
                      </>
                    )}
                    {b.customerId === user.id && b.status === 'Completed' && !b.hasReview && (
                      <button
                        type="button"
                        onClick={() => setReviewBookingId(b.id)}
                        className="rounded-xl border border-[#102B50] px-3.5 py-1.5 text-xs font-semibold text-[#102B50]"
                      >
                        Leave Rating & Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSection('messages')}
                      className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      Open Chat
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4 font-display text-base font-bold text-[#102B50] inline-flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#F28C28]" /> Payment History
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F1F4F8] text-xs font-semibold text-[#102B50]">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paymentHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No payment transactions yet.
                    </td>
                  </tr>
                ) : (
                  paymentHistory.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono-tabular text-xs">{p.reference}</td>
                      <td className="px-4 py-3 capitalize text-xs">{p.purpose}</td>
                      <td className="px-4 py-3 capitalize text-xs">{p.provider}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold">
                        {formatNgn(p.amountNgn)}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">{p.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. SECTION: UPGRADED CLIENT INBOX & CHAT PAGE */}
      {section === 'messages' && (
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-3 min-h-[480px]">
          {/* Left Column: People who messaged, what they need, and where they are */}
          <div className="border-b md:border-b-0 md:border-r border-slate-200 p-4 space-y-2.5 bg-[#F8FAFC]">
            <div className="px-1 text-xs font-bold text-[#102B50]">
              {isWorker
                ? lang === 'ha'
                  ? 'Clients da Suka Yi Maka Magana'
                  : 'Clients Who Messaged You'
                : lang === 'ha'
                ? 'Kamfanonin da Ka Yi Magana da Su'
                : 'Your Company Chats'}
            </div>
            {conversations.length === 0 ? (
              <div className="rounded-xl bg-white p-4 text-xs text-slate-500 border border-slate-200">
                {isWorker
                  ? 'No client messages yet. Once clients view your service cover photo and message you, their name, location, and request appear here.'
                  : 'No messages yet. Open any company from Explore Services and tap Message Company.'}
              </div>
            ) : (
              conversations.map((c) => {
                const isSelected = selectedConvId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(c.id);
                      setInChatQuoteOpen(false);
                    }}
                    className={`w-full rounded-xl p-3 text-left text-xs transition-colors border ${
                      isSelected
                        ? 'border-[#102B50] bg-[#102B50] text-white'
                        : 'border-slate-200 bg-white text-[#102B50] hover:border-[#F28C28]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{c.counterpartyName}</span>
                      {(c.unreadCount || 0) > 0 && (
                        <span className="font-mono-tabular rounded-md bg-[#F28C28] px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
                          {c.unreadCount} new
                        </span>
                      )}
                    </div>
                    <div className={`mt-1 font-medium truncate ${isSelected ? 'text-orange-200' : 'text-[#F28C28]'}`}>
                      Needs: {c.serviceNeeded || c.subject}
                    </div>
                    <div className={`mt-0.5 flex items-center gap-1 text-[11px] truncate ${isSelected ? 'text-slate-200' : 'text-slate-500'}`}>
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span>{c.counterpartyLocation || 'Kano State'}</span>
                    </div>
                    {c.lastMessage && (
                      <div className={`mt-1.5 truncate text-[11px] ${isSelected ? 'text-slate-300' : 'text-slate-600'}`}>
                        “{c.lastMessage}”
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right Column: Chat Thread + Client Need/Location Context + In-Chat Quote */}
          <div className="flex flex-col justify-between md:col-span-2">
            {activeConv ? (
              <>
                <div className="border-b border-slate-200 bg-white px-4 py-3.5">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <div className="font-display text-base font-bold text-[#102B50]">
                        {activeConv.counterpartyName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#F28C28]" />
                          {activeConv.counterpartyLocation || 'Kano State'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <strong className="text-[#102B50]">Needs:</strong> {activeConv.serviceNeeded || activeConv.subject}
                        </span>
                      </div>
                    </div>

                    {isWorker && (
                      <button
                        type="button"
                        onClick={() => setInChatQuoteOpen((prev) => !prev)}
                        className="rounded-xl bg-[#F28C28] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d97719] shrink-0 whitespace-nowrap"
                      >
                        {inChatQuoteOpen ? 'Close Quote Form' : 'Send Price Quote (₦)'}
                      </button>
                    )}
                  </div>

                  {/* Inline Worker Quotation Composer inside Chat */}
                  {isWorker && inChatQuoteOpen && (
                    <form
                      onSubmit={handleSendInChatQuote}
                      className="mt-3 rounded-xl border border-[#F28C28]/40 bg-orange-50/50 p-3.5 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#102B50]">
                        Send Official Naira Quote (Client pays safely in app; 10% platform commission applies)
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="number"
                          required
                          min={1000}
                          value={inChatQuote.amountNgn}
                          onChange={(e) => setInChatQuote({ ...inChatQuote, amountNgn: e.target.value })}
                          placeholder="Amount in ₦ (e.g. 25000)"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-tabular"
                        />
                        <input
                          type="number"
                          required
                          min={1}
                          value={inChatQuote.estimatedDays}
                          onChange={(e) => setInChatQuote({ ...inChatQuote, estimatedDays: e.target.value })}
                          placeholder="Estimated Days (e.g. 2)"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={inChatQuote.message}
                        onChange={(e) => setInChatQuote({ ...inChatQuote, message: e.target.value })}
                        placeholder="Work scope & materials included..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingInChatQuote}
                        className="rounded-lg bg-[#102B50] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {sendingInChatQuote ? 'Sending Quote...' : 'Send Quote to Client'}
                      </button>
                    </form>
                  )}

                  {/* Linked Official Quotes inside Chat */}
                  {activeConv.quotes && activeConv.quotes.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {activeConv.quotes.map((q) => (
                        <div
                          key={q.id}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-[#F1F4F8] px-3.5 py-2.5 sm:flex-row sm:items-center"
                        >
                          <div className="text-xs">
                            <span className="font-bold text-[#102B50]">
                              Quote: {formatNgn(q.amountNgn)}
                            </span>{' '}
                            <span className="text-slate-600">
                              ({q.estimatedDays} days) · Status: <strong className="capitalize">{q.status}</strong>
                            </span>
                            <div className="text-slate-600 mt-0.5">{q.message}</div>
                          </div>
                          {!isWorker && q.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleAcceptQuote(q.id)}
                              className="rounded-lg bg-[#F28C28] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d97719] shrink-0 whitespace-nowrap"
                            >
                              Accept Quote & Pay Safely
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-80">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">
                      No messages in this conversation yet. Send a message below.
                    </p>
                  ) : (
                    chatMessages.map((m) => {
                      const mine = m.senderId === user.id;
                      return (
                        <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-md rounded-xl px-3.5 py-2 text-sm ${
                              mine ? 'bg-[#102B50] text-white' : 'bg-[#F1F4F8] text-[#102B50]'
                            }`}
                          >
                            <div className="text-[11px] opacity-75 mb-0.5">{m.senderName}</div>
                            <div>{m.body}</div>
                            {m.bookingRef && (
                              <div className="mt-1 font-mono-tabular text-[10px] opacity-75">Ref: {m.bookingRef}</div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="flex gap-2 border-t border-slate-200 p-3 bg-white">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Write a reply..."
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F28C28] px-4 py-2 text-sm font-semibold text-white hover:bg-[#d97719]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-xs text-slate-500">
                Select a conversation on the left to view messages and send quotations.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. WORKER ONLY: COMPANY PROFILE, COVER IMAGE, PORTFOLIO, VERIFICATION & PLANS */}
      {section === 'worker' && isWorker && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">Gross Job Earnings</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#102B50]">
                {formatNgn(earnings?.grossTotalNgn || 0)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">Platform Commission (10%)</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#F28C28]">
                {formatNgn(earnings?.commissionTotalNgn || 0)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">Net Worker Payout (90%)</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700">
                {formatNgn(earnings?.netTotalNgn || 0)}
              </div>
            </div>
          </div>

          {/* Automatic Bank Account Setup for Payouts */}
          <form onSubmit={handleSavePayoutBank} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50] inline-flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-[#F28C28]" />
                  {lang === 'ha'
                    ? 'Asusun Banki na Tura Kudin Aiki Kai Tsaye'
                    : 'Bank Account for Automatic Payouts (90% Split)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {lang === 'ha'
                    ? 'Idan client ya biya kudin aiki, kashi 90% zai wuce asusun bankinka kai tsaye kuma manhajar zata cire 10%.'
                    : 'When a client pays for a job, 90% settles automatically to this Nigerian bank account and 10% platform commission is retained.'}
                </p>
              </div>
              {earnings?.payoutAccount ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                  {earnings.payoutAccount.bankName} · {earnings.payoutAccount.maskedAccountNumber}
                </span>
              ) : (
                <span className="text-xs font-semibold text-amber-700 shrink-0">
                  Add account number to receive payouts
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-[#102B50] mb-1">Nigerian Bank</label>
                <select
                  value={bankForm.bankCode}
                  onChange={(e) => setBankForm({ ...bankForm, bankCode: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {banks.map((b) => (
                    <option key={b.code} value={b.code}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-[#102B50] mb-1">10-Digit Account Number</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="0123456789"
                    value={bankForm.accountNumber}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        accountNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                  />
                  <button
                    type="button"
                    disabled={resolvingBank}
                    onClick={handleResolveBankAccount}
                    className="rounded-xl border border-slate-300 bg-[#F1F4F8] px-3 py-2 text-xs font-semibold text-[#102B50] hover:bg-slate-200 whitespace-nowrap"
                  >
                    {resolvingBank ? 'Checking...' : 'Verify'}
                  </button>
                </div>
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-[#102B50] mb-1">Account Holder Name</label>
                <input
                  type="text"
                  required
                  placeholder="Account Name"
                  value={bankForm.accountName}
                  onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">
                Supports Access, GTBank, Zenith, First Bank, UBA, Jaiz, OPay, PalmPay, Kuda & Moniepoint.
              </span>
              <button
                type="submit"
                disabled={savingBank}
                className="rounded-xl bg-[#F28C28] px-5 py-2 text-xs font-semibold text-white hover:bg-[#d97719] disabled:opacity-50"
              >
                {savingBank ? 'Saving Bank...' : 'Save Payout Bank Account'}
              </button>
            </div>
          </form>

          {/* Payouts & Commission History */}
          {earnings && earnings.transactions.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-3.5 font-display text-sm font-bold text-[#102B50]">
                Automatic Payout & Commission Ledger
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F1F4F8] font-semibold text-[#102B50]">
                  <tr>
                    <th className="px-4 py-2.5">Booking</th>
                    <th className="px-4 py-2.5 text-right">Client Paid</th>
                    <th className="px-4 py-2.5 text-right">Commission</th>
                    <th className="px-4 py-2.5 text-right">Your Net (90%)</th>
                    <th className="px-4 py-2.5">Destination</th>
                    <th className="px-4 py-2.5">Payout Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {earnings.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2.5 font-mono-tabular font-semibold">{tx.bookingCode}</td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular">{formatNgn(tx.grossAmountNgn)}</td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular text-[#F28C28]">
                        -{formatNgn(tx.commissionAmountNgn)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular font-bold text-emerald-700">
                        {formatNgn(tx.providerNetAmountNgn)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{tx.payoutDestinationLabel || 'Not linked yet'}</td>
                      <td className="px-4 py-2.5 capitalize font-medium text-[#102B50]">
                        {(tx.payoutStatus || tx.status).replace(/_/g, ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Public Company Profile & Cover Image Upload */}
            <form onSubmit={handleSaveProviderProfile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50]">
                  Company Profile & Service Cover Image
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Customers see your Cover Image and trade details on the marketplace feed before messaging you.
                </p>
              </div>

              {/* Cover Photo Preview + Picker */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#102B50]">Service Cover Image</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#102B50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193d70]">
                    <Upload className="h-3.5 w-3.5 text-[#F28C28]" />
                    <span>{provForm.coverImageUrl ? 'Change Cover' : 'Upload Cover'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                {provForm.coverImageUrl ? (
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <img
                      src={provForm.coverImageUrl}
                      alt="Company cover preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[16/10] w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-500">
                    <ImagePlus className="h-6 w-6 text-slate-400 mb-1" />
                    Upload a clear photo of your completed work
                  </div>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="Company / Trade Name"
                value={provForm.businessName}
                onChange={(e) => setProvForm({ ...provForm, businessName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Service Headline (e.g. Certified 5kVA Solar & Inverter Setup)"
                value={provForm.headline}
                onChange={(e) => setProvForm({ ...provForm, headline: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                required
                placeholder="Experience & service overview"
                value={provForm.bio}
                onChange={(e) => setProvForm({ ...provForm, bio: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={provForm.selectedSubId}
                  onChange={(e) => setProvForm({ ...provForm, selectedSubId: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {subcategories.map((s) => (
                    <option key={s.id} value={s.id}>{s.nameEn}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Starting Price (₦)"
                  value={provForm.startingPriceNgn}
                  onChange={(e) => setProvForm({ ...provForm, startingPriceNgn: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={provForm.serviceState}
                  onChange={(e) => setProvForm({ ...provForm, serviceState: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {ALL_NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={provForm.serviceLga}
                  onChange={(e) => setProvForm({ ...provForm, serviceLga: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {getLgasForState(provForm.serviceState).map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Neighborhood"
                  value={provForm.serviceNeighborhood}
                  onChange={(e) => setProvForm({ ...provForm, serviceNeighborhood: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="Skills (comma-separated, e.g. Hybrid Inverters, 3-Phase Wiring)"
                value={provForm.skillsText}
                onChange={(e) => setProvForm({ ...provForm, skillsText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={savingProvider}
                className="w-full rounded-xl bg-[#102B50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#193d70] disabled:opacity-50"
              >
                {savingProvider ? 'Saving...' : 'Save Company Profile & Cover Photo'}
              </button>
            </form>

            {/* Right Column: Sample Work Portfolio + Verification */}
            <div className="space-y-6">
              <form onSubmit={handleAddPortfolioItem} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-lg font-bold text-[#102B50]">
                  Sample Work Portfolio ({portfolioItems.length})
                </h2>
                <p className="text-xs text-slate-600">
                  Add extra sample photos of completed projects to build trust with clients.
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Project Title (e.g. Nassarawa 5kVA Setup)"
                    value={portfolioForm.title}
                    onChange={(e) => setPortfolioForm({ ...portfolioForm, title: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Location (e.g. Hotoro, Kano)"
                    value={portfolioForm.locationLabel}
                    onChange={(e) => setPortfolioForm({ ...portfolioForm, locationLabel: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#102B50] hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5 text-[#F28C28]" />
                    <span>{portfolioForm.imageUrl ? 'Photo Selected ✓' : 'Choose Sample Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePortfolioFileUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={addingPortfolio}
                    className="rounded-xl bg-[#F28C28] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97719] disabled:opacity-50"
                  >
                    {addingPortfolio ? 'Uploading...' : 'Add Sample Work'}
                  </button>
                </div>
                {portfolioItems.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {portfolioItems.map((pt) => (
                      <div key={pt.id} className="overflow-hidden rounded-lg border border-slate-200">
                        <img
                          src={pt.imageUrl}
                          alt={pt.title}
                          referrerPolicy="no-referrer"
                          className="h-20 w-full object-cover"
                        />
                        <div className="truncate px-2 py-1 text-[10px] font-semibold text-[#102B50]">
                          {pt.title}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <form onSubmit={handleSubmitVerification} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-lg font-bold text-[#102B50] inline-flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#F28C28]" /> Verification & Credentials
                </h2>
                <p className="text-xs text-slate-600">
                  Submit NIN, CAC business registration, or COREN/ARCON/ICAN license details for verified badges.
                </p>
                <select
                  value={verifForm.requestedLevel}
                  onChange={(e) => setVerifForm({ ...verifForm, requestedLevel: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="identity_verified">Identity Verified (NIN)</option>
                  <option value="business_verified">Business Verified (CAC)</option>
                  <option value="credentials_verified">Professional Credentials (COREN / ARCON / ICAN)</option>
                </select>
                <select
                  value={verifForm.documentType}
                  onChange={(e) => setVerifForm({ ...verifForm, documentType: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="NIN">National Identification Number (NIN)</option>
                  <option value="CAC">CAC Certificate Number</option>
                  <option value="COREN">COREN Registration</option>
                  <option value="ARCON">ARCON Registration</option>
                  <option value="TradeTest">Federal Ministry Trade Test</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Document / License Reference Number"
                  value={verifForm.documentRef}
                  onChange={(e) => setVerifForm({ ...verifForm, documentRef: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#F28C28] px-5 py-2 text-xs font-semibold text-white"
                >
                  Submit Verification
                </button>
              </form>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-display font-bold text-[#102B50]">{p.nameEn}</h3>
                <div className="mt-1 font-mono-tabular text-xl font-bold text-[#102B50]">
                  {formatNgn(p.priceMonthlyNgn)}/mo
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {p.maxPortfolioImages} portfolio photos · {p.maxTeamMembers} team seats
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartPayment('subscription', 'paystack', { planCode: p.code })}
                    className="flex-1 rounded-xl bg-[#102B50] py-2 text-xs font-semibold text-white"
                  >
                    {p.priceMonthlyNgn === 0 ? 'Activate Free' : 'Paystack'}
                  </button>
                  {p.priceMonthlyNgn > 0 && (
                    <button
                      type="button"
                      onClick={() => handleStartPayment('subscription', 'flutterwave', { planCode: p.code })}
                      className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-[#102B50]"
                    >
                      Flutterwave
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quote Submission Modal (for Job Board) */}
      {quoteModalJobId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSubmitQuote} className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#102B50]">Submit Quotation (NGN)</h3>
            <input
              type="number"
              required
              min={1000}
              value={quoteForm.amountNgn}
              onChange={(e) => setQuoteForm({ ...quoteForm, amountNgn: e.target.value })}
              placeholder="Amount in ₦"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
            />
            <input
              type="number"
              required
              min={1}
              value={quoteForm.estimatedDays}
              onChange={(e) => setQuoteForm({ ...quoteForm, estimatedDays: e.target.value })}
              placeholder="Estimated days"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              required
              value={quoteForm.message}
              onChange={(e) => setQuoteForm({ ...quoteForm, message: e.target.value })}
              placeholder="Itemized scope & warranty terms..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuoteModalJobId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#F28C28] px-4 py-2 text-xs font-semibold text-white"
              >
                Send Quote
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSubmitReview} className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#102B50]">Rate & Review Company</h3>
            <select
              value={reviewForm.rating}
              onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} Stars</option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              value={reviewForm.comment}
              onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
              placeholder="Share workmanship quality and timeliness..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewBookingId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#102B50] px-4 py-2 text-xs font-semibold text-white"
              >
                Publish Review
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
