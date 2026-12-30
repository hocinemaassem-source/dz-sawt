import { AudioWaveform, Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import type { ThemeMode } from '../types';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  hasRemoteServer: boolean;
}

export function Header({ theme, onToggleTheme, hasRemoteServer }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/90 backdrop-blur-lg pt-safe dark:border-slate-800 dark:bg-[#0F172A]/90">
      <div className="mx-auto flex max-w-[430px] items-center justify-between gap-3 px-4 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-md shadow-emerald-500/25">
            <AudioWaveform className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                صوت ديزاد
              </h1>
              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-400">
                DZ
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {hasRemoteServer ? (
                <>
                  <Wifi className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                  <span>خادم متصل</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-500" aria-hidden="true" />
                  <span>الوضع المحلي (Offline)</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm transition active:scale-95 hover:border-emerald-500/50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400"
        >
          {theme === 'dark' ? (
            <Sun className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Moon className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
