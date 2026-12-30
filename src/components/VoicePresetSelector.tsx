import { Check, Sparkles } from 'lucide-react';
import { VOICE_PRESETS } from '../constants/presets';

interface VoicePresetSelectorProps {
  selectedId: string;
  onSelect: (id: string) => void;
  label?: string;
}

export function VoicePresetSelector({
  selectedId,
  onSelect,
  label = 'اختر نبرة الصوت المستهدف',
}: VoicePresetSelectorProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-sm font-bold text-slate-800 dark:text-slate-100">
          {label}
        </label>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>أصوات جزائرية</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {VOICE_PRESETS.map((preset) => {
          const isSelected = preset.id === selectedId;
          const isGold = preset.accentColor === 'gold';

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset.id)}
              aria-pressed={isSelected}
              className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start transition active:scale-[0.99] ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40 dark:bg-emerald-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-800/70 dark:hover:border-slate-600'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {preset.nameAr}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isGold
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {preset.badge}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {preset.subtitleAr}
                </p>
              </div>

              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
                aria-hidden="true"
              >
                {isSelected && <Check className="h-4 w-4" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
