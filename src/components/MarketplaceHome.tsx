import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Hammer,
  Laptop,
  MapPin,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserPlus,
  Wrench,
  Zap,
} from 'lucide-react';
import { KANO_PRIORITY_LGAS } from '../data/nigeriaLocations.ts';
import { formatNgn, t, type Lang } from '../data/translations.ts';
import type { AppView, Category, ProviderCard } from '../types.ts';

interface MarketplaceHomeProps {
  lang: Lang;
  categories: Category[];
  providers: ProviderCard[];
  onSearchSubmit: (query: string, lga: string) => void;
  onSelectCategory: (categorySlug: string) => void;
  onSelectProvider: (slug: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenAuth: (initialTab?: 'login' | 'register', initialRole?: 'customer' | 'provider') => void;
  isSignedIn: boolean;
  userRole?: string;
  loading?: boolean;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Building2,
  Zap,
  Hammer,
  Laptop,
  Scissors,
  Wrench,
  Sparkles,
  Camera,
  Briefcase,
};

export function VerificationText({ level, licenseNumber }: { level: string; licenseNumber: string | null }) {
  if (level === 'credentials_verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#102B50]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#F28C28]" />
        Credentials Verified{licenseNumber ? ` · ${licenseNumber}` : ''}
      </span>
    );
  }
  if (level === 'business_verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#102B50]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#F28C28]" />
        Business Verified (CAC)
      </span>
    );
  }
  if (level === 'identity_verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Identity Verified (NIN)
      </span>
    );
  }
  if (level === 'phone_verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <CheckCircle2 className="h-3.5 w-3.5 text-slate-500" />
        Phone Verified
      </span>
    );
  }
  return <span className="text-xs text-slate-500">Registered Member</span>;
}

export const ProviderServiceCoverCard: React.FC<{
  prov: ProviderCard;
  lang: Lang;
  onSelect: (slug: string) => void;
  actionButton?: React.ReactNode;
}> = ({ prov, lang, onSelect, actionButton }) => {
  const coverSrc = prov.coverImageUrl || prov.portfolio?.[0]?.imageUrl || prov.avatarUrl;
  const primaryService = prov.services?.[0];

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-[#102B50]">
      <button
        type="button"
        onClick={() => onSelect(prov.slug)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#102B50] text-left"
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={`${prov.businessName} sample work`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#102B50] to-[#1e467a] p-4 text-center text-white">
            <Briefcase className="h-7 w-7 text-[#F28C28]" />
            <span className="mt-2 font-display text-sm font-bold">{prov.businessName}</span>
          </div>
        )}
      </button>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-[#F1F4F8] flex items-center justify-center">
                {prov.avatarUrl ? (
                  <img
                    src={prov.avatarUrl}
                    alt={prov.businessName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xs font-bold text-[#102B50]">
                    {prov.businessName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelect(prov.slug)}
                  className="font-display text-sm font-bold text-[#102B50] hover:underline truncate block text-left"
                >
                  {prov.businessName}
                </button>
                <div className="text-[11px] text-slate-500 truncate">
                  {primaryService
                    ? lang === 'ha'
                      ? primaryService.subcategoryNameHa
                      : primaryService.subcategoryNameEn
                    : prov.serviceLga}
                </div>
              </div>
            </div>
            {actionButton}
          </div>

          <button
            type="button"
            onClick={() => onSelect(prov.slug)}
            className="mt-2.5 text-left text-sm font-semibold text-slate-800 hover:text-[#102B50] line-clamp-2"
          >
            {prov.headline}
          </button>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-[#102B50] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#F28C28] text-[#F28C28]" />
              {Number(prov.ratingAvg).toFixed(1)} ({prov.reviewCount})
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">
              {prov.serviceLga}, {prov.serviceState}
            </span>
            <span aria-hidden="true">·</span>
            <span className={prov.isSampleListing ? 'text-slate-400' : 'text-emerald-700 font-semibold'}>
              {prov.isSampleListing ? 'Sample Profile' : 'Active Worker'}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">
              {t(lang, 'startingFrom')}
            </div>
            <div className="font-mono-tabular text-sm font-bold text-[#102B50]">
              {formatNgn(prov.startingPriceNgn)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect(prov.slug)}
            className="rounded-xl bg-[#102B50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#193d70] whitespace-nowrap"
          >
            {lang === 'ha' ? 'Duba & Yi Magana' : 'View & Message'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const MarketplaceHome: React.FC<MarketplaceHomeProps> = ({
  lang,
  categories,
  providers,
  onSearchSubmit,
  onSelectCategory,
  onSelectProvider,
  onNavigate,
  onOpenAuth,
  isSignedIn,
  userRole,
  loading = false,
}) => {
  const [searchText, setSearchText] = useState('');
  const [selectedLga, setSelectedLga] = useState('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit(searchText, selectedLga);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-10">
      {/* 1. First-Launch Hero Showcase */}
      <section className="rounded-3xl bg-[#102B50] p-6 sm:p-10 text-white">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F28C28]">
              {t(lang, 'heroKicker')}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-balance">
              {t(lang, 'heroTitle')}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              {t(lang, 'heroSubtitle')}
            </p>

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2 rounded-2xl bg-white p-2 sm:flex-row sm:items-center text-[#102B50]"
            >
              <div className="flex flex-1 items-center gap-2 px-2.5 py-1.5">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t(lang, 'searchPlaceholder')}
                  className="w-full bg-transparent text-sm text-[#102B50] placeholder-slate-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 border-t sm:border-t-0 sm:border-l border-slate-200 px-2.5 py-1.5 sm:w-40">
                <MapPin className="h-4 w-4 text-[#F28C28] shrink-0" />
                <select
                  value={selectedLga}
                  onChange={(e) => setSelectedLga(e.target.value)}
                  aria-label="Select Kano LGA"
                  className="w-full bg-transparent text-xs font-medium text-[#102B50] focus:outline-none"
                >
                  <option value="all">{t(lang, 'allLgas')}</option>
                  {KANO_PRIORITY_LGAS.map((lga) => (
                    <option key={lga} value={lga}>{lga}</option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-[#F28C28] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#d97719] whitespace-nowrap shrink-0"
              >
                {t(lang, 'heroCtaPrimary')}
              </button>
            </form>

            {!isSignedIn ? (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'customer')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#102B50] hover:bg-slate-100"
                >
                  {lang === 'ha' ? 'Rajista: Ina Neman Aiki' : 'Sign Up: I Need a Worker'}
                  <ArrowRight className="h-3.5 w-3.5 text-[#F28C28]" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'provider')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  {lang === 'ha' ? 'Rajista: Ni Me Aiki Ne' : 'Sign Up: I Am a Worker / Company'}
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F28C28] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#d97719]"
                >
                  {userRole === 'provider'
                    ? lang === 'ha'
                      ? 'Bude Shafin Ma’aikaci'
                      : 'Open My Worker Dashboard'
                    : lang === 'ha'
                    ? 'Bude Ayyuka & Kamfanoni'
                    : 'Open Customer Marketplace'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="hidden lg:block lg:col-span-5">
            <div className="relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-white/15">
              <img
                src="/src/assets/images/hero_kano_professionals_1796932343689.jpg"
                alt="Kano skilled professionals"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Services & Cover Images Showcase */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#102B50]">
              {lang === 'ha' ? 'Ayyuka da Kamfanoni Masu Cover Photo' : 'Explore Services & Sample Work'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {lang === 'ha'
                ? 'Duba hotunan aikin kowane kamfani ka zabi wanda kake so.'
                : 'Preview real company work cover photos and message professionals directly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="text-xs font-semibold text-[#F28C28] hover:underline whitespace-nowrap"
          >
            {lang === 'ha' ? 'Duba duka →' : 'See all companies →'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {loading && providers.length === 0
            ? [0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100"
                />
              ))
            : providers.slice(0, 6).map((prov) => (
                <ProviderServiceCoverCard
                  key={prov.id}
                  prov={prov}
                  lang={lang}
                  onSelect={onSelectProvider}
                />
              ))}
        </div>
      </section>

      {/* 3. All 9 Service Categories */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold text-[#102B50]">
            {lang === 'ha' ? 'Rukunonin Ayyuka 9' : 'Browse by Service Category'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="text-xs font-semibold text-[#F28C28] hover:underline"
          >
            {lang === 'ha' ? 'Duba duka 45 →' : 'All 45 specialties →'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {loading && categories.length === 0
            ? [0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-slate-100"
                />
              ))
            : categories.map((cat) => {
                const IconComp = ICON_MAP[cat.iconName] || Briefcase;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectCategory(cat.slug)}
                    className="group flex items-center gap-3.5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-[#102B50]"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F1F4F8] flex items-center justify-center text-[#102B50]">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={lang === 'ha' ? cat.nameHa : cat.nameEn}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <IconComp className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-[#102B50] truncate group-hover:text-[#F28C28]">
                        {lang === 'ha' ? cat.nameHa : cat.nameEn}
                      </h3>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                        {lang === 'ha' ? cat.descriptionHa : cat.descriptionEn}
                      </p>
                    </div>
                  </button>
                );
              })}
        </div>
      </section>

      {/* 4. Clear Role Onboarding Split (Guest Prompt) */}
      {!isSignedIn && (
        <section>
          <h2 className="font-display text-xl font-bold text-[#102B50] mb-3">
            {t(lang, 'guideHeading')}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]">
                  <Search className="h-4 w-4 text-[#F28C28]" />
                  {lang === 'ha' ? 'Mai Neman Aiki' : 'For Customers'}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-[#102B50]">
                  {t(lang, 'guideHireTitle')}
                </h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {t(lang, 'guideHireDesc')}
                </p>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'customer')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F28C28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#d97719]"
                >
                  {lang === 'ha' ? 'Yi Rajista a matsayin Abokin Ciniki' : 'Register as Customer'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F1F4F8] p-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]">
                  <UserPlus className="h-4 w-4 text-[#F28C28]" />
                  {lang === 'ha' ? 'Me Aiki / Kamfani' : 'For Skilled Workers & Companies'}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-[#102B50]">
                  {t(lang, 'guideWorkTitle')}
                </h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {t(lang, 'guideWorkDesc')}
                </p>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'provider')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#102B50] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#193d70]"
                >
                  {lang === 'ha' ? 'Yi Rajista a matsayin Me Aiki / Kamfani' : 'Register as Worker / Company'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
