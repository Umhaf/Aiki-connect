import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Briefcase, Home, MessageSquare, Search, User, Wrench } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { AuthModal } from './components/AuthModal.tsx';
import { BrowseProfessionals, ProviderProfileDetail } from './components/BrowseAndProfile.tsx';
import {
  CustomerProviderWorkspace,
  PostJobForm,
  type DashSection,
} from './components/CustomerProviderWorkspace.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { InfoPages } from './components/InfoPages.tsx';
import { MarketplaceHome } from './components/MarketplaceHome.tsx';
import { TopNavbar } from './components/NavbarAndFooter.tsx';
import { OfflineIndicator } from './components/PWAControls.tsx';
import { t, type Lang } from './data/translations.ts';
import { auth, authFetch } from './lib/firebase.ts';
import {
  canUseFirestore,
  loadUserFirestoreBundle,
  removeSavedProviderFromFirestore,
  saveProviderToFirestore,
  syncUserProfileToFirestore,
} from './lib/firestoreUser.ts';
import type {
  AppView,
  Category,
  CurrentUser,
  FirestoreJobDraft,
  FirestoreUserBundle,
  NigerianBankOption,
  ProviderCard,
  Subcategory,
  SubscriptionPlan,
} from './types.ts';

if (typeof window !== 'undefined') {
  registerSW({ immediate: true });
}

function parsePathToState(pathname: string): { view: AppView; slug?: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/professionals/')) {
    return { view: 'provider-detail', slug: clean.replace('/professionals/', '').split('/')[0] };
  }
  if (clean === '/professionals') return { view: 'browse' };
  if (clean === '/categories') return { view: 'categories' };
  if (clean === '/post-job') return { view: 'post-job' };
  if (clean === '/pricing') return { view: 'pricing' };
  if (clean === '/how-it-works') return { view: 'how-it-works' };
  if (clean === '/about') return { view: 'about' };
  if (clean === '/contact') return { view: 'contact' };
  if (clean === '/help') return { view: 'help' };
  if (clean === '/privacy') return { view: 'privacy' };
  if (clean === '/terms') return { view: 'terms' };
  if (clean === '/dashboard') return { view: 'dashboard' };
  return { view: 'home' };
}

function viewToPath(view: AppView, slug?: string): string {
  if (view === 'provider-detail' && slug) return `/professionals/${slug}`;
  if (view === 'browse') return '/professionals';
  if (view === 'home') return '/';
  return `/${view}`;
}

const BOOTSTRAP_CACHE_KEY = 'akc_bootstrap_cache_v1';

interface BootstrapCachePayload {
  categories: Category[];
  subcategories: Subcategory[];
  plans: SubscriptionPlan[];
  banks: NigerianBankOption[];
  featuredProviders: ProviderCard[];
}

function readBootstrapCache(): BootstrapCachePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BOOTSTRAP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BootstrapCachePayload>;
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.featuredProviders)) {
      return null;
    }
    return {
      categories: parsed.categories,
      subcategories: Array.isArray(parsed.subcategories) ? parsed.subcategories : [],
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      banks: Array.isArray(parsed.banks) ? parsed.banks : [],
      featuredProviders: parsed.featuredProviders,
    };
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 20000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function AppContent() {
  const initial = parsePathToState(window.location.pathname);
  const cachedBoot = readBootstrapCache();
  const [view, setView] = useState<AppView>(initial.view);
  const [selectedProviderSlug, setSelectedProviderSlug] = useState<string>(initial.slug || '');
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('akc_lang');
      if (saved === 'ha' || saved === 'en') return saved;
    }
    return 'en';
  });

  const [categories, setCategories] = useState<Category[]>(() => cachedBoot?.categories || []);
  const [subcategories, setSubcategories] = useState<Subcategory[]>(() => cachedBoot?.subcategories || []);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() => cachedBoot?.plans || []);
  const [banks, setBanks] = useState<NigerianBankOption[]>(() => cachedBoot?.banks || []);
  const [featuredProviders, setFeaturedProviders] = useState<ProviderCard[]>(
    () => cachedBoot?.featuredProviders || [],
  );
  const [loadingBootstrap, setLoadingBootstrap] = useState(() => !cachedBoot);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInit, setSearchInit] = useState({ q: '', category: 'all', lga: 'all' });
  const [targetProviderForJob, setTargetProviderForJob] = useState<ProviderCard | null>(null);
  const [activeDraft, setActiveDraft] = useState<FirestoreJobDraft | null>(null);

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [firestoreBundle, setFirestoreBundle] = useState<FirestoreUserBundle | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');
  const [authInitialRole, setAuthInitialRole] = useState<'customer' | 'provider'>('customer');
  const [dashSectionOverride, setDashSectionOverride] = useState<DashSection | null>(null);
  const [activeDashSection, setActiveDashSection] = useState<DashSection>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('akc_dash_section') as DashSection | null;
      const valid: DashSection[] = ['discover', 'profile', 'jobs', 'bookings', 'messages', 'worker'];
      if (saved && valid.includes(saved)) return saved;
    }
    return 'discover';
  });
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<string | null>(null);

  const openAuth = useCallback(
    (tab: 'login' | 'register' = 'login', role: 'customer' | 'provider' = 'customer') => {
      setAuthInitialTab(tab);
      setAuthInitialRole(role);
      setAuthModalOpen(true);
    },
    [],
  );

  const navigate = useCallback((nextView: AppView, slug?: string) => {
    setView(nextView);
    if (slug) setSelectedProviderSlug(slug);
    const nextPath = viewToPath(nextView, slug);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      const parsed = parsePathToState(window.location.pathname);
      setView(parsed.view);
      if (parsed.slug) setSelectedProviderSlug(parsed.slug);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const titles: Record<AppView, string> = {
      home: 'AikiConnect – Find Professionals. Get Work. Grow Together.',
      browse: 'Companies & Services | AikiConnect',
      categories: 'Services & Trades | AikiConnect',
      'provider-detail': `${selectedProviderSlug.replace(/-/g, ' ')} | AikiConnect`,
      'post-job': 'Post a Job | AikiConnect',
      pricing: 'Worker Plans (NGN) | AikiConnect',
      'how-it-works': 'How It Works | AikiConnect',
      about: 'About | AikiConnect',
      contact: 'Support Desk | AikiConnect',
      help: 'Help | AikiConnect',
      privacy: 'Privacy | AikiConnect',
      terms: 'Terms | AikiConnect',
      dashboard: user?.role === 'provider' ? 'Worker Dashboard | AikiConnect' : 'Customer Dashboard | AikiConnect',
    };
    document.title = titles[view] || titles.home;
  }, [view, selectedProviderSlug, user?.role]);

  const loadBootstrap = useCallback(async () => {
    setLoadingBootstrap(true);
    setLoadError(null);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const [bootData, provData] = await Promise.all([
          fetchJsonWithTimeout<{
            categories: Category[];
            subcategories: Subcategory[];
            subscriptionPlans: SubscriptionPlan[];
            banks?: NigerianBankOption[];
          }>('/api/marketplace/bootstrap', 20000),
          fetchJsonWithTimeout<{ providers: ProviderCard[] }>('/api/providers', 20000),
        ]);
        const nextBanks = bootData.banks || [];
        setCategories(bootData.categories);
        setSubcategories(bootData.subcategories);
        setPlans(bootData.subscriptionPlans);
        setBanks(nextBanks);
        setFeaturedProviders(provData.providers);
        setLoadError(null);
        setLoadingBootstrap(false);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              BOOTSTRAP_CACHE_KEY,
              JSON.stringify({
                categories: bootData.categories,
                subcategories: bootData.subcategories,
                plans: bootData.subscriptionPlans,
                banks: nextBanks,
                featuredProviders: provData.providers,
              }),
            );
          } catch {
            // Ignore storage quota errors
          }
        }
        return;
      } catch {
        if (attempt === 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 2500));
          continue;
        }
        setLoadError(
          window.localStorage.getItem('akc_lang') === 'ha'
            ? 'Server yana daukar lokaci ko babu layi. Danna "Sake Gwadawa" bayan dan lokaci.'
            : 'Unable to reach AikiConnect services right now (server may be waking up).',
        );
        setLoadingBootstrap(false);
      }
    }
  }, []);

  const refreshFirestoreBundle = useCallback(async (currentUser: CurrentUser | null) => {
    if (!currentUser || !canUseFirestore()) {
      setFirestoreBundle(null);
      return;
    }
    try {
      const bundle = await loadUserFirestoreBundle(currentUser);
      if (bundle) {
        setFirestoreBundle(bundle);
        if (typeof window !== 'undefined' && !window.localStorage.getItem('akc_lang')) {
          setLang(bundle.language);
          window.localStorage.setItem('akc_lang', bundle.language);
        }
        setSavedIds((prev) => {
          const merged = new Set([...prev, ...bundle.savedProviders.map((sp) => sp.providerId)]);
          return Array.from(merged);
        });
      }
    } catch {
      setFirestoreBundle(null);
    }
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    try {
      await auth.authStateReady();
      const resp = await authFetch('/api/auth/me');
      if (!resp.ok) {
        setUser(null);
        setSavedIds([]);
        setFirestoreBundle(null);
        return;
      }
      const data = (await resp.json()) as {
        user: CurrentUser;
        savedProviderIds: string[];
      };
      setUser(data.user);
      setSavedIds(data.savedProviderIds || []);
      const storedLang =
        typeof window !== 'undefined' ? window.localStorage.getItem('akc_lang') : null;
      if (storedLang === 'ha' || storedLang === 'en') {
        setLang(storedLang);
        if (data.user.language !== storedLang) {
          void authFetch('/api/auth/role-language', {
            method: 'PATCH',
            body: JSON.stringify({ language: storedLang }),
          });
        }
      } else if (data.user.language === 'ha' || data.user.language === 'en') {
        setLang(data.user.language);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('akc_lang', data.user.language);
        }
      }
      await refreshFirestoreBundle(data.user);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{')) {
        throw err;
      }
      setUser(null);
    }
  }, [refreshFirestoreBundle]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, () => {
      void refreshCurrentUser();
    });
    return () => unsub();
  }, [refreshCurrentUser]);

  // Verify Paystack / Flutterwave callback redirect if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentRef = params.get('paymentRef');
    const txId = params.get('transaction_id');
    if (paymentRef && user) {
      (async () => {
        const resp = await authFetch('/api/payments/verify', {
          method: 'POST',
          body: JSON.stringify({ reference: paymentRef, transactionId: txId || undefined }),
        });
        if (resp.ok) {
          setPaymentBanner(`Payment ${paymentRef} verified on the server.`);
        } else {
          setPaymentBanner(`Payment verification for ${paymentRef} could not be confirmed.`);
        }
        window.history.replaceState({}, '', window.location.pathname);
      })();
    }
  }, [user]);

  const handleToggleLang = async () => {
    const nextLang: Lang = lang === 'en' ? 'ha' : 'en';
    setLang(nextLang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('akc_lang', nextLang);
    }
    if (user) {
      await authFetch('/api/auth/role-language', {
        method: 'PATCH',
        body: JSON.stringify({ language: nextLang }),
      });
      if (canUseFirestore()) {
        await syncUserProfileToFirestore(user, { language: nextLang });
        await refreshFirestoreBundle(user);
      }
    }
  };

  const handleToggleSave = async (providerId: string) => {
    if (!user) {
      openAuth('register', 'customer');
      return;
    }
    const resp = await authFetch(`/api/saved-providers/${providerId}`, { method: 'POST' });
    if (resp.ok) {
      const d = (await resp.json()) as { saved: boolean };
      setSavedIds((prev) =>
        d.saved ? [...prev, providerId] : prev.filter((id) => id !== providerId),
      );
      if (canUseFirestore()) {
        if (d.saved) {
          const prov = featuredProviders.find((p) => p.id === providerId);
          if (prov) {
            await saveProviderToFirestore(user, prov);
          }
        } else {
          await removeSavedProviderFromFirestore(providerId);
        }
        await refreshFirestoreBundle(user);
      }
    }
  };

  const handleStartChatWithProvider = async (
    prov: ProviderCard,
    inquiry?: { serviceNeeded: string; clientLocation: string; message: string },
  ) => {
    if (!user) {
      openAuth('register', 'customer');
      return;
    }
    const serviceNeeded =
      inquiry?.serviceNeeded?.trim() ||
      prov.services?.[0]?.subcategoryNameEn ||
      prov.headline;
    const clientLocation = inquiry?.clientLocation?.trim() || 'Kano State';
    const initialMessage =
      inquiry?.message?.trim() ||
      `Hello ${prov.businessName}, I need ${serviceNeeded} around ${clientLocation}. Please share your availability and price.`;

    const resp = await authFetch('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({
        recipientUserId: prov.userId,
        subject: `${serviceNeeded} (${clientLocation})`,
        serviceNeeded,
        clientLocation,
        initialMessage,
      }),
    });
    if (resp.ok) {
      const d = (await resp.json()) as { conversation?: { id: string } };
      if (d.conversation?.id) {
        setActiveConvId(d.conversation.id);
      }
    }
    setDashSectionOverride('messages');
    navigate('dashboard');
  };

  const isWorker = user?.role === 'provider';

  const mobileTabs: Array<{
    key: string;
    label: string;
    icon: typeof Home;
    action: () => void;
    active: boolean;
  }> = !user
    ? [
        {
          key: 'home',
          label: lang === 'ha' ? 'Gida' : 'Home',
          icon: Home,
          action: () => navigate('home'),
          active: view === 'home',
        },
        {
          key: 'browse',
          label: lang === 'ha' ? 'Kamfanoni' : 'Companies',
          icon: Search,
          action: () => navigate('browse'),
          active: view === 'browse',
        },
        {
          key: 'categories',
          label: lang === 'ha' ? 'Ayyuka' : 'Services',
          icon: Briefcase,
          action: () => navigate('categories'),
          active: view === 'categories',
        },
        {
          key: 'auth',
          label: lang === 'ha' ? 'Shiga' : 'Login',
          icon: User,
          action: () => openAuth('login', 'customer'),
          active: authModalOpen,
        },
      ]
    : isWorker
    ? [
        {
          key: 'worker',
          label: lang === 'ha' ? 'Kamfani' : 'Worker Hub',
          icon: Wrench,
          action: () => {
            setDashSectionOverride('worker');
            setActiveDashSection('worker');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection !== 'messages' && activeDashSection !== 'profile',
        },
        {
          key: 'inbox',
          label: lang === 'ha' ? 'Sakonni' : 'Inbox',
          icon: MessageSquare,
          action: () => {
            setDashSectionOverride('messages');
            setActiveDashSection('messages');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection === 'messages',
        },
        {
          key: 'pricing',
          label: lang === 'ha' ? 'Tsare-tsare' : 'Plans',
          icon: Briefcase,
          action: () => navigate('pricing'),
          active: view === 'pricing',
        },
        {
          key: 'profile',
          label: lang === 'ha' ? 'Asusu' : 'Account',
          icon: User,
          action: () => {
            setDashSectionOverride('profile');
            setActiveDashSection('profile');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection === 'profile',
        },
      ]
    : [
        {
          key: 'discover',
          label: lang === 'ha' ? 'Ayyuka' : 'Services',
          icon: Search,
          action: () => {
            setDashSectionOverride('discover');
            setActiveDashSection('discover');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection !== 'messages' && activeDashSection !== 'profile',
        },
        {
          key: 'inbox',
          label: lang === 'ha' ? 'Sakonni' : 'Messages',
          icon: MessageSquare,
          action: () => {
            setDashSectionOverride('messages');
            setActiveDashSection('messages');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection === 'messages',
        },
        {
          key: 'post-job',
          label: t(lang, 'navPostJob'),
          icon: Briefcase,
          action: () => navigate('post-job'),
          active: view === 'post-job',
        },
        {
          key: 'profile',
          label: lang === 'ha' ? 'Asusu' : 'Account',
          icon: User,
          action: () => {
            setDashSectionOverride('profile');
            setActiveDashSection('profile');
            navigate('dashboard');
          },
          active: view === 'dashboard' && activeDashSection === 'profile',
        },
      ];

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F8FAFC] text-[#102B50]">
      <TopNavbar
        lang={lang}
        activeView={view}
        user={user}
        onNavigate={(v) => {
          if (v === 'dashboard') {
            setDashSectionOverride(user?.role === 'provider' ? 'worker' : 'discover');
          }
          navigate(v);
        }}
        onToggleLang={handleToggleLang}
        onOpenAuth={(tab = 'login', role = 'customer') => openAuth(tab, role)}
      />

      {paymentBanner && (
        <div className="bg-[#102B50] px-4 py-2 text-center text-xs font-medium text-white">
          {paymentBanner}
        </div>
      )}

      {loadError && (
        <div className="mx-3 sm:mx-auto mt-4 flex max-w-4xl items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadBootstrap()}
            className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            {lang === 'ha' ? 'Sake Gwadawa' : 'Retry'}
          </button>
        </div>
      )}

      <main className="flex-1 pb-20 md:pb-8">
        {loadingBootstrap && view !== 'home' && categories.length === 0 ? (
          <div className="mx-auto max-w-5xl px-4 py-8 space-y-5">
            <div className="h-44 animate-pulse rounded-3xl bg-slate-200" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
              <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
            </div>
          </div>
        ) : view === 'home' ? (
          <MarketplaceHome
            lang={lang}
            categories={categories}
            providers={featuredProviders}
            isSignedIn={Boolean(user)}
            userRole={user?.role}
            loading={loadingBootstrap}
            onSearchSubmit={(q, lga) => {
              setSearchInit({ q, category: 'all', lga });
              navigate('browse');
            }}
            onSelectCategory={(catSlug) => {
              setSearchInit({ q: '', category: catSlug, lga: 'all' });
              navigate('browse');
            }}
            onSelectProvider={(slug) => navigate('provider-detail', slug)}
            onNavigate={(v) => navigate(v)}
            onOpenAuth={(tab = 'login', role = 'customer') => openAuth(tab, role)}
          />
        ) : view === 'browse' ? (
          <BrowseProfessionals
            lang={lang}
            categories={categories}
            subcategories={subcategories}
            savedIds={savedIds}
            initialQuery={searchInit.q}
            initialCategory={searchInit.category}
            initialLga={searchInit.lga}
            onSelectProvider={(slug) => navigate('provider-detail', slug)}
            onToggleSave={handleToggleSave}
          />
        ) : view === 'categories' ? (
          <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102B50]">
              {lang === 'ha' ? 'Dukkan Rukunonin Ayyuka' : 'All 9 Service Categories & 45 Specialties'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Select any trade to view companies and sample work cover photos across Kano State and Nigeria.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const subs = subcategories.filter((s) => s.categoryId === cat.id);
                return (
                  <div key={cat.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    {cat.imageUrl && (
                      <div className="h-28 w-full overflow-hidden bg-slate-100">
                        <img
                          src={cat.imageUrl}
                          alt={cat.nameEn}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-5">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInit({ q: '', category: cat.slug, lga: 'all' });
                          navigate('browse');
                        }}
                        className="font-display text-base font-bold text-[#102B50] hover:text-[#F28C28] text-left"
                      >
                        {lang === 'ha' ? cat.nameHa : cat.nameEn}
                      </button>
                      <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                        {subs.map((sub) => (
                          <li key={sub.id} className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setSearchInit({ q: sub.nameEn, category: cat.slug, lga: 'all' });
                                navigate('browse');
                              }}
                              className="text-slate-700 hover:text-[#102B50] hover:underline text-left"
                            >
                              {lang === 'ha' ? sub.nameHa : sub.nameEn}
                            </button>
                            {sub.requiresLicense && (
                              <span className="text-[10px] font-medium text-[#F28C28]">Licensed</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : view === 'provider-detail' ? (
          <ProviderProfileDetail
            slug={selectedProviderSlug}
            lang={lang}
            savedIds={savedIds}
            onBack={() => navigate(user && user.role !== 'provider' ? 'dashboard' : 'browse')}
            onToggleSave={handleToggleSave}
            onRequestService={(prov) => {
              setTargetProviderForJob(prov);
              setActiveDraft(null);
              navigate('post-job');
            }}
            onStartChat={handleStartChatWithProvider}
          />
        ) : view === 'post-job' ? (
          <PostJobForm
            user={user}
            categories={categories}
            subcategories={subcategories}
            targetProvider={targetProviderForJob}
            initialDraft={activeDraft}
            onOpenAuth={() => openAuth('login', 'customer')}
            onDraftSaved={() => {
              void refreshFirestoreBundle(user);
            }}
            onCreated={() => {
              setTargetProviderForJob(null);
              setActiveDraft(null);
              setDashSectionOverride('jobs');
              navigate('dashboard');
            }}
          />
        ) : view === 'dashboard' ? (
          <CustomerProviderWorkspace
            lang={lang}
            user={user}
            categories={categories}
            subcategories={subcategories}
            plans={plans}
            banks={banks}
            providers={featuredProviders}
            savedIds={savedIds}
            firestoreBundle={firestoreBundle}
            initialSection={dashSectionOverride}
            initialConvId={activeConvId}
            onClearNavigationOverrides={() => {
              setDashSectionOverride(null);
              setActiveConvId(null);
            }}
            onSectionChange={setActiveDashSection}
            onNavigate={(v, slug) => navigate(v, slug)}
            onToggleSave={handleToggleSave}
            onOpenAuth={() => openAuth('login', 'customer')}
            onRefreshUser={refreshCurrentUser}
            onRefreshProviders={loadBootstrap}
            onRefreshFirestore={() => {
              void refreshFirestoreBundle(user);
            }}
            onToggleLang={handleToggleLang}
            onResumeDraft={(draft) => {
              setActiveDraft(draft);
              navigate('post-job');
            }}
          />
        ) : (
          <InfoPages
            view={view}
            lang={lang}
            plans={plans}
            categories={categories}
            onNavigate={(v) => navigate(v)}
            onSelectPlan={() => {
              if (!user) {
                openAuth('register', 'provider');
              } else {
                setDashSectionOverride('worker');
                navigate('dashboard');
              }
            }}
          />
        )}
      </main>

      {/* Native-Style App Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white py-2 text-[11px] font-semibold md:hidden"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.action}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 ${
                item.active ? 'text-[#F28C28]' : 'text-slate-600'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="max-w-full truncate text-center leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />

      <AuthModal
        isOpen={authModalOpen}
        lang={lang}
        initialTab={authInitialTab}
        initialRole={authInitialRole}
        subcategories={subcategories}
        banks={banks}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={async (redirectView) => {
          await refreshCurrentUser();
          await loadBootstrap();
          if (redirectView) {
            setDashSectionOverride(null);
            navigate(redirectView);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
