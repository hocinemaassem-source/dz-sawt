import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gauge,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Waves,
  Wind,
} from 'lucide-react';
import {
  DEFAULT_PRO_VOICE_CONTROLS,
  EMOTION_STYLES,
  PRO_VOICE_PRESETS,
} from '../constants/presets';
import type { ProVoiceControls } from '../types';

interface ProVoiceControlsPanelProps {
  value: ProVoiceControls;
  onChange: (next: ProVoiceControls) => void;
}

function controlsMatchPreset(
  current: ProVoiceControls,
  preset: ProVoiceControls
): boolean {
  return (
    Math.abs(current.rate - preset.rate) < 0.01 &&
    current.pitchPercent === preset.pitchPercent &&
    current.emotionStyle === preset.emotionStyle &&
    current.naturalPauses === preset.naturalPauses &&
    current.studioWarmth === preset.studioWarmth
  );
}

export function ProVoiceControlsPanel({
  value,
  onChange,
}: ProVoiceControlsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);

  const pitchLabel =
    value.pitchPercent > 0
      ? `+${value.pitchPercent}%`
      : `${value.pitchPercent}%`;

  const updateField = <K extends keyof ProVoiceControls>(
    key: K,
    fieldValue: ProVoiceControls[K]
  ) => {
    onChange({ ...value, [key]: fieldValue });
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-800/60">
      {/* Collapsible Toggle Button (44px+ touch target) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="pro-voice-controls-body"
        className="flex min-h-[54px] w-full items-center justify-between gap-2.5 px-4 py-3 text-start transition hover:bg-slate-50/70 dark:hover:bg-slate-800/80 rounded-3xl"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-white">
              تحكم استوديو دقيق
            </span>
            <span
              className="block truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400"
              dir="ltr"
            >
              {value.rate.toFixed(2)}x • {pitchLabel}
              {value.studioWarmth ? ' • Studio' : ''}
            </span>
          </div>
        </div>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400">
          {isOpen ? (
            <ChevronUp className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
      </button>

      {isOpen && (
        <div
          id="pro-voice-controls-body"
          className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-3.5 dark:border-slate-700/70"
        >
          {/* Quick 1-Tap Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span>قوالب جاهزة</span>
              </span>
              <button
                type="button"
                onClick={() => onChange({ ...DEFAULT_PRO_VOICE_CONTROLS })}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>افتراضي</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PRO_VOICE_PRESETS.map((preset) => {
                const isSelected = controlsMatchPreset(value, preset.controls);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ ...preset.controls })}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-500/50 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-200'
                    }`}
                  >
                    {preset.labelAr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rate Slider (0.7x to 1.4x) */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-[#0F172A]/60">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pro-rate-slider"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <Gauge className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span>السرعة (Rate)</span>
              </label>
              <span
                className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300"
                dir="ltr"
              >
                {value.rate.toFixed(2)}x
              </span>
            </div>

            <input
              id="pro-rate-slider"
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={value.rate}
              onChange={(e) => updateField('rate', Number(e.target.value))}
              dir="ltr"
              className="sawt-slider mt-1 w-full"
            />
            <div
              className="-mt-2 flex justify-between text-[11px] font-semibold text-slate-400"
              dir="ltr"
            >
              <span>0.7x</span>
              <span>1.0x</span>
              <span>1.4x</span>
            </div>
          </div>

          {/* Pitch Slider (-20% to +20%) */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-[#0F172A]/60">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pro-pitch-slider"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <Waves className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span>طبقة الصوت (Pitch)</span>
              </label>
              <span
                className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-extrabold tabular-nums text-amber-700 dark:text-amber-300"
                dir="ltr"
              >
                {pitchLabel}
              </span>
            </div>

            <input
              id="pro-pitch-slider"
              type="range"
              min={-20}
              max={20}
              step={2}
              value={value.pitchPercent}
              onChange={(e) =>
                updateField('pitchPercent', Number(e.target.value))
              }
              dir="ltr"
              className="sawt-slider mt-1 w-full"
            />
            <div
              className="-mt-2 flex justify-between text-[11px] font-semibold text-slate-400"
              dir="ltr"
            >
              <span>-20%</span>
              <span>0%</span>
              <span>+20%</span>
            </div>
          </div>

          {/* Emotion / Style Selector */}
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              النبرة والمشاعر (Style / Emotion)
            </span>
            <div className="flex flex-wrap gap-2">
              {EMOTION_STYLES.map((emotion) => {
                const isSelected = value.emotionStyle === emotion.id;
                return (
                  <button
                    key={emotion.id}
                    type="button"
                    onClick={() => updateField('emotionStyle', emotion.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500/50 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-200'
                    }`}
                  >
                    {emotion.labelAr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Natural Pauses & Studio Warmth Toggles */}
          <div className="space-y-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={value.naturalPauses}
              onClick={() => updateField('naturalPauses', !value.naturalPauses)}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-start transition hover:border-emerald-500/40 dark:border-slate-700/80 dark:bg-[#0F172A]/60"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Wind className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                    وقفات تنفس طبيعية
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    إدراج وقفات خفيفة عند الفواصل ليبدو الأداء بشرياً
                  </span>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  value.naturalPauses
                    ? 'bg-emerald-500'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    value.naturalPauses ? '-translate-x-0.5' : '-translate-x-5'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={value.studioWarmth}
              onClick={() => updateField('studioWarmth', !value.studioWarmth)}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-start transition hover:border-amber-500/40 dark:border-slate-700/80 dark:bg-[#0F172A]/60"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                    فلتر الاستوديو (Studio Warmth)
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    دفء صوتي وضغط ديناميكي ناعم وتخفيف حدة الحروف
                  </span>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  value.studioWarmth
                    ? 'bg-amber-500'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    value.studioWarmth ? '-translate-x-0.5' : '-translate-x-5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
