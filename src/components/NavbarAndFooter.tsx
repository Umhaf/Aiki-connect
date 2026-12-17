import React from 'react';
import { Globe, User } from 'lucide-react';
import { t, type Lang } from '../data/translations.ts';
import type { AppView, CurrentUser } from '../types.ts';
import { PWAInstallButton } from './PWAControls.tsx';

interface NavbarProps {
  lang: Lang;
  activeView: AppView;
  user: CurrentUser | null;
  onNavigate: (view: AppView) => void;
  onToggleLang: () => void;
  onOpenAuth: (initialTab?: 'login' | 'register', initialRole?: 'customer' | 'provider') => void;
}

export const TopNavbar: React.FC<NavbarProps> = ({
  lang,
  activeView,
  user,
  onNavigate,
  onToggleLang,
  onOpenAuth,
}) => {
  const isWorker = user?.role === 'provider';

  const navItems: Array<{ view: AppView; label: string }> = !user
    ? [
        { view: 'home', label: lang === 'ha' ? 'Gida' : 'Home' },
        { view: 'categories', label: lang === 'ha' ? 'Ayyuka' : 'Services' },
        { view: 'browse', label: lang === 'ha' ? 'Kamfanoni' : 'Companies' },
        { view: 'how-it-works', label: lang === 'ha' ? 'Yadda Yake Aiki' : 'How It Works' },
      ]
    : isWorker
    ? [
        { view: 'dashboard', label: lang === 'ha' ? 'Shafin Ma’aikaci' : 'Worker Dashboard' },
        { view: 'pricing', label: lang === 'ha' ? 'Tsare-tsare' : 'Plans' },
      ]
    : [
        { view: 'dashboard', label: lang === 'ha' ? 'Ayyuka & Kamfanoni' : 'Browse Services' },
        { view: 'categories', label: lang === 'ha' ? 'Rukunoni' : 'Categories' },
        { view: 'post-job', label: lang === 'ha' ? 'Bada Aiki' : 'Post a Job' },
      ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate(user ? 'dashboard' : 'home')}
          className="flex items-center gap-1.5 sm:gap-2 font-display text-base sm:text-lg font-extrabold tracking-tight text-[#102B50] whitespace-nowrap shrink-0"
        >
          <img
            src="/assets/aistudio/file_00000000e05c81f4a47653b190171045_ba6c6b9d.png"
            alt="AikiConnect logo"
            className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl object-cover shadow-xs"
          />
          <span>AikiConnect</span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              className={`whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                activeView === item.view
                  ? 'border-[#F28C28] text-[#102B50] font-semibold'
                  : 'border-transparent hover:text-[#102B50]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton lang={lang} />

          <button
            type="button"
            onClick={onToggleLang}
            aria-label="Switch language between English and Hausa"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F1F4F8] px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-semibold text-[#102B50] hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-[#F28C28]" />
            <span>{lang === 'en' ? 'HA' : 'EN'}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#102B50] px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white transition-colors hover:bg-[#193d70] whitespace-nowrap"
            >
              <User className="h-3.5 w-3.5 text-[#F28C28]" />
              <span>
                {isWorker
                  ? lang === 'ha'
                    ? 'Shafina'
                    : 'Worker Hub'
                  : t(lang, 'navDashboard')}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-xl border border-slate-300 bg-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-[#102B50] transition-colors hover:bg-[#F1F4F8] whitespace-nowrap"
              >
                {lang === 'ha' ? 'Shiga' : 'Login'}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="rounded-xl bg-[#F28C28] px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d97719] whitespace-nowrap"
              >
                {lang === 'ha' ? 'Rajista' : 'Sign Up'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
