import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  ALL_NIGERIAN_STATES,
  getLgasForState,
} from '../data/nigeriaLocations.ts';
import { formatNgn, t, type Lang } from '../data/translations.ts';
import type { Category, ProviderCard, Subcategory } from '../types.ts';
import { ProviderServiceCoverCard, VerificationText } from './MarketplaceHome.tsx';

interface BrowseProps {
  lang: Lang;
  categories: Category[];
  subcategories: Subcategory[];
  savedIds: string[];
  initialQuery?: string;
  initialCategory?: string;
  initialLga?: string;
  onSelectProvider: (slug: string) => void;
  onToggleSave: (providerId: string) => void;
}

export const BrowseProfessionals: React.FC<BrowseProps> = ({
  lang,
  categories,
  subcategories,
  savedIds,
  initialQuery = '',
  initialCategory = 'all',
  initialLga = 'all',
  onSelectProvider,
  onToggleSave,
}) => {
  const [q, setQ] = useState(initialQuery);
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [subcategorySlug, setSubcategorySlug] = useState('all');
  const [state, setState] = useState('Kano');
  const [lga, setLga] = useState(initialLga);
  const [neighborhood, setNeighborhood] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [providers, setProviders] = useState<ProviderCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQ(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setCategorySlug(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setLga(initialLga);
  }, [initialLga]);

  const lgas = getLgasForState(state);
  const activeCat = categories.find((c) => c.slug === categorySlug);
  const filteredSubs = activeCat
    ? subcategories.filter((s) => s.categoryId === activeCat.id)
    : subcategories;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (categorySlug !== 'all') params.set('categorySlug', categorySlug);
        if (subcategorySlug !== 'all') params.set('subcategorySlug', subcategorySlug);
        if (state !== 'all') params.set('state', state);
        if (lga !== 'all') params.set('lga', lga);
        if (neighborhood.trim()) params.set('neighborhood', neighborhood.trim());
        if (verifiedOnly) params.set('verifiedOnly', 'true');
        if (availableOnly) params.set('availableOnly', 'true');
        if (minRating) params.set('minRating', minRating);
        if (maxPrice) params.set('maxPrice', maxPrice);

        const resp = await fetch(`/api/providers?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!resp.ok) throw new Error('Failed to load professionals.');
        const data = (await resp.json()) as { providers: ProviderCard[] };
        setProviders(data.providers);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Could not load professionals right now. Please try again.');
        }
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [q, categorySlug, subcategorySlug, state, lga, neighborhood, verifiedOnly, availableOnly, minRating, maxPrice]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102B50]">
          {lang === 'ha' ? 'Kamfanoni da Ma’aikata' : 'Browse Companies & Skilled Services'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View sample work cover photos, compare rates in NGN, and message any company directly.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="mb-8 rounded-2xl border border-slate-200 bg-[#F1F4F8] p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              className="w-full text-sm text-[#102B50] focus:outline-none"
            />
          </div>

          <select
            value={categorySlug}
            onChange={(e) => {
              setCategorySlug(e.target.value);
              setSubcategorySlug('all');
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          >
            <option value="all">{t(lang, 'allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {lang === 'ha' ? c.nameHa : c.nameEn}
              </option>
            ))}
          </select>

          <select
            value={subcategorySlug}
            onChange={(e) => setSubcategorySlug(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          >
            <option value="all">All Specialties</option>
            {filteredSubs.map((s) => (
              <option key={s.id} value={s.slug}>
                {lang === 'ha' ? s.nameHa : s.nameEn}
              </option>
            ))}
          </select>

          <select
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              setLga('all');
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          >
            <option value="all">{t(lang, 'allStates')}</option>
            {ALL_NIGERIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-5 items-center">
          <select
            value={lga}
            onChange={(e) => setLga(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          >
            <option value="all">{t(lang, 'allLgas')}</option>
            {lgas.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
            placeholder="Neighborhood (e.g. Bompai)"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          />

          <select
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50]"
          >
            <option value="">Any Rating</option>
            <option value="4.5">4.5+ Stars</option>
            <option value="4.0">4.0+ Stars</option>
          </select>

          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max starting ₦"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#102B50] tabular-nums"
          />

          <div className="flex items-center gap-4 text-xs font-medium text-[#102B50]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="accent-[#102B50]"
              />
              {t(lang, 'verifiedOnly')}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="accent-[#102B50]"
              />
              {t(lang, 'availableNow')}
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-[#F1F4F8]" />
          ))}
        </div>
      ) : providers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-lg font-semibold text-[#102B50]">
            No companies matched these filters.
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try expanding to all Kano LGAs or clearing the maximum starting price filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setCategorySlug('all');
              setSubcategorySlug('all');
              setLga('all');
              setNeighborhood('');
              setVerifiedOnly(false);
              setAvailableOnly(false);
              setMinRating('');
              setMaxPrice('');
            }}
            className="mt-4 rounded-xl bg-[#102B50] px-4 py-2 text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((prov) => {
            const isSaved = savedIds.includes(prov.id);
            return (
              <ProviderServiceCoverCard
                key={prov.id}
                prov={prov}
                lang={lang}
                onSelect={onSelectProvider}
                actionButton={
                  <button
                    type="button"
                    onClick={() => onToggleSave(prov.id)}
                    aria-label={isSaved ? 'Remove from saved' : 'Save company'}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F4F8] hover:text-[#F28C28]"
                  >
                    <Bookmark
                      className={`h-4 w-4 ${isSaved ? 'fill-[#F28C28] text-[#F28C28]' : ''}`}
                    />
                  </button>
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
};

interface ProfileDetailProps {
  slug: string;
  lang: Lang;
  savedIds: string[];
  onBack: () => void;
  onToggleSave: (providerId: string) => void;
  onRequestService: (provider: ProviderCard) => void;
  onStartChat: (
    provider: ProviderCard,
    inquiry?: { serviceNeeded: string; clientLocation: string; message: string },
  ) => void;
}

export const ProviderProfileDetail: React.FC<ProfileDetailProps> = ({
  slug,
  lang,
  savedIds,
  onBack,
  onToggleSave,
  onRequestService,
  onStartChat,
}) => {
  const [provider, setProvider] = useState<ProviderCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatPromptOpen, setChatPromptOpen] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({
    serviceNeeded: '',
    clientLocation: 'Nassarawa, Kano',
    message: '',
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const resp = await fetch(`/api/providers/${encodeURIComponent(slug)}`);
        if (!resp.ok) throw new Error('Profile not found');
        const data = (await resp.json()) as { provider: ProviderCard };
        if (active) {
          setProvider(data.provider);
          setInquiryForm((prev) => ({
            ...prev,
            serviceNeeded: data.provider.services?.[0]?.subcategoryNameEn || data.provider.headline,
          }));
        }
      } catch {
        if (active) setError('Professional profile could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-72 animate-pulse rounded-2xl bg-[#F1F4F8]" />
      </div>
    );
  }

  if (error || !provider) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50]">
          <ArrowLeft className="h-4 w-4" /> Back to directory
        </button>
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error || 'Profile not found.'}
        </div>
      </div>
    );
  }

  const isSaved = savedIds.includes(provider.id);
  const coverSrc = provider.coverImageUrl || provider.portfolio?.[0]?.imageUrl || provider.avatarUrl;

  const handleSendChatInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    onStartChat(provider, inquiryForm);
    setChatPromptOpen(false);
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#102B50]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to companies
      </button>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {/* Top Cover Image Banner */}
        {coverSrc && (
          <div className="relative h-56 sm:h-72 w-full bg-[#102B50]">
            <img
              src={coverSrc}
              alt={`${provider.businessName} cover`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
            <div className="absolute bottom-4 left-6 right-6 text-white">
              <div className="text-xs font-semibold text-orange-200">
                {provider.services[0]?.categoryNameEn || 'Professional Service'} · {provider.serviceLga}, {provider.serviceState}
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
                {provider.businessName}
              </h1>
            </div>
          </div>
        )}

        <div className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-[#F1F4F8] flex items-center justify-center">
                {provider.avatarUrl ? (
                  <img
                    src={provider.avatarUrl}
                    alt={provider.businessName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xl font-bold text-[#102B50]">
                    {provider.businessName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                {!coverSrc && (
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102B50]">
                    {provider.businessName}
                  </h1>
                )}
                <p className="text-base font-semibold text-[#102B50]">{provider.headline}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <VerificationText
                    level={provider.verificationLevel}
                    licenseNumber={provider.licenseNumber}
                  />
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-[#F28C28]" />
                    {provider.serviceNeighborhood}, {provider.serviceLga}, {provider.serviceState} State
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#102B50] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#F28C28] text-[#F28C28]" />
                    {Number(provider.ratingAvg).toFixed(2)} ({provider.reviewCount} reviews)
                  </span>
                  <span className="tabular-nums">{provider.completedJobsCount} completed jobs</span>
                  <span className="tabular-nums">{provider.yearsExperience} yrs experience</span>
                  <span>{provider.isAvailable ? 'Available for new jobs' : 'Currently booked'}</span>
                </div>
                {provider.isSampleListing ? (
                  <p className="mt-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                    Sample showcase profile — active registered workers respond live in your Chat Inbox.
                  </p>
                ) : (
                  <p className="mt-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                    Active Registered Company — receives instant messages & can send Naira quotations in chat.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row md:flex-col shrink-0">
              <button
                type="button"
                onClick={() => setChatPromptOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F28C28] px-5 py-3 text-sm font-semibold text-white hover:bg-[#d97719] whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4" />
                {lang === 'ha' ? 'Yi Magana da Kamfani' : 'Message Company'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onRequestService(provider)}
                  className="flex-1 rounded-xl border border-[#102B50] px-4 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#F1F4F8] whitespace-nowrap"
                >
                  {t(lang, 'requestQuote')}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSave(provider.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#F1F4F8]"
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-[#F28C28] text-[#F28C28]' : ''}`} />
                  {isSaved ? t(lang, 'savedProvider') : t(lang, 'saveProvider')}
                </button>
              </div>
            </div>
          </div>

          {/* Pricing & Schedule Strip */}
          <div className="mt-8 grid grid-cols-1 gap-4 border-y border-slate-200 py-5 sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-500">Starting Project Rate</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#102B50]">
                {formatNgn(provider.startingPriceNgn)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Hourly Consultation Rate</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#102B50]">
                {formatNgn(provider.hourlyRateNgn)} / hr
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Availability & Coverage</div>
              <div className="mt-1 text-sm font-medium text-[#102B50]">
                {provider.availabilitySchedule} · {provider.serviceRadiusKm} km radius
              </div>
            </div>
          </div>

          {/* Bio & Portfolio */}
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50]">About This Company</h2>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">{provider.bio}</p>
              </div>

              {provider.isLicensedRegulated && provider.licenseNumber && (
                <div className="rounded-xl border border-slate-200 bg-[#F1F4F8] p-4 flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-[#F28C28] shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700">
                    <div className="font-semibold text-[#102B50]">
                      Verified Regulated Practice License ({provider.licenseNumber})
                    </div>
                    <p className="mt-1">
                      Credentials checked prior to displaying licensed practitioner status.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50] mb-3">
                  Sample Work & Portfolio ({provider.portfolio.length})
                </h2>
                {provider.portfolio.length === 0 ? (
                  <p className="text-sm text-slate-500">No portfolio photographs uploaded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {provider.portfolio.map((item) => (
                      <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-44 w-full object-cover"
                        />
                        <div className="p-3">
                          <div className="text-sm font-semibold text-[#102B50]">{item.title}</div>
                          {item.locationLabel && (
                            <div className="mt-0.5 text-xs text-slate-500">{item.locationLabel}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-[#102B50] mb-3">
                  Verified Client Reviews ({provider.reviews?.length || 0})
                </h2>
                {!provider.reviews || provider.reviews.length === 0 ? (
                  <p className="text-sm text-slate-500">No published reviews yet.</p>
                ) : (
                  <div className="space-y-4">
                    {provider.reviews.map((rev) => (
                      <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-none">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#102B50]">{rev.customerName}</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#102B50] tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-[#F28C28] text-[#F28C28]" />
                            {rev.rating}.0
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <h2 className="font-display text-base font-bold text-[#102B50] mb-3">Services Offered</h2>
                <div className="space-y-2.5">
                  {provider.services.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="text-sm font-semibold text-[#102B50]">
                        {lang === 'ha' ? s.subcategoryNameHa : s.subcategoryNameEn}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {lang === 'ha' ? s.categoryNameHa : s.categoryNameEn}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="font-display text-base font-bold text-[#102B50] mb-3">Core Skills</h2>
                <div className="text-sm text-slate-700 leading-relaxed">
                  {provider.skills.length > 0
                    ? provider.skills.join(' · ')
                    : 'General trade craftsmanship'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F1F4F8] p-4 text-xs text-slate-600">
                <CheckCircle2 className="h-4 w-4 text-[#102B50] mb-1.5" />
                Agree on Naira pricing and pay securely inside AikiConnect chat to stay protected.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Start Direct Chat Inquiry Modal */}
      {chatPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSendChatInquiry}
            className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <button
              type="button"
              onClick={() => setChatPromptOpen(false)}
              aria-label="Close message dialog"
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="font-display text-lg font-bold text-[#102B50]">
              {lang === 'ha' ? `Yi Magana da ${provider.businessName}` : `Message ${provider.businessName}`}
            </h3>
            <p className="text-xs text-slate-600">
              {lang === 'ha'
                ? 'Fada musu irin aikin da kake bukata da inda kake domin su baka amsa da farashi.'
                : 'Tell them what you need and your location so they can reply with availability & pricing.'}
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                {lang === 'ha' ? 'Wane aiki kake bukata?' : 'What service do you need?'}
              </label>
              <input
                type="text"
                required
                value={inquiryForm.serviceNeeded}
                onChange={(e) => setInquiryForm({ ...inquiryForm, serviceNeeded: e.target.value })}
                placeholder="e.g. Install 5kVA Solar Inverter"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                {lang === 'ha' ? 'A ina kake? (Unguwa / LGA)' : 'Where are you located?'}
              </label>
              <input
                type="text"
                required
                value={inquiryForm.clientLocation}
                onChange={(e) => setInquiryForm({ ...inquiryForm, clientLocation: e.target.value })}
                placeholder="e.g. Hotoro, Nassarawa, Kano"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                {lang === 'ha' ? 'Sakonka' : 'Your Message'}
              </label>
              <textarea
                rows={3}
                required
                value={inquiryForm.message}
                onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                placeholder="Describe what you need and when you want it done..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F28C28] py-2.5 text-sm font-semibold text-white hover:bg-[#d97719]"
            >
              <Send className="h-4 w-4" />
              {lang === 'ha' ? 'Aika Sako & Bude Chat' : 'Send Message & Open Chat'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
