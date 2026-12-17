import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall.ts';
import type { Lang } from '../data/translations.ts';

export const PWAInstallButton: React.FC<{ lang: Lang }> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label={lang === 'ha' ? 'Saka App' : 'Install App'}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F28C28] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-[#d97719] whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{lang === 'ha' ? 'Saka App' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#F1F4F8] whitespace-nowrap"
      >
        <Smartphone className="h-3.5 w-3.5 text-[#F28C28]" />
        <span className="hidden sm:inline">{lang === 'ha' ? 'Saka a Waya' : 'Get App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#102B50]">
              {lang === 'ha' ? 'Saka AikiConnect a Wayar Ka' : 'Install AikiConnect on Your Phone'}
            </h3>
            {isIOS ? (
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Open your browser menu (<strong>⋮</strong> in Android Chrome) and tap{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong> to launch AikiConnect full-screen like a mobile app.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#102B50] py-2.5 text-sm font-semibold text-white"
            >
              {lang === 'ha' ? 'Na Gane' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#102B50] px-3.5 py-2 text-xs font-medium text-white shadow-lg md:bottom-4">
      <WifiOff className="h-3.5 w-3.5 text-[#F28C28]" />
      <span>Offline Mode — Cached app data active.</span>
    </div>
  );
};
