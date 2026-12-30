import { FolderCog, Mic, Type } from 'lucide-react';
import type { TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  clipCount: number;
}

const TABS: { id: TabId; label: string; icon: typeof Mic }[] = [
  { id: 'sts', label: 'تحويل الصوت', icon: Mic },
  { id: 'tts', label: 'كتابة لصوت', icon: Type },
  { id: 'library', label: 'المكتبة والإعدادات', icon: FolderCog },
];

export function BottomNav({ activeTab, onChangeTab, clipCount }: BottomNavProps) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-lg pb-safe dark:border-slate-800 dark:bg-[#0F172A]/95"
    >
      <div className="mx-auto grid max-w-[430px] grid-cols-3 gap-1 px-2 pt-1.5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                isActive
                  ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {id === 'library' && clipCount > 0 && (
                  <span className="absolute -top-1.5 -start-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-slate-950">
                    {clipCount > 99 ? '99+' : clipCount}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
