import { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Loader2,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  DARJA_DIACRITIC_HELPERS,
  EMOTION_STYLES,
  TONE_CHIPS,
  VOICE_PRESETS,
} from '../constants/presets';
import { formatFileSize, getAudioDuration } from '../lib/audio';
import { applyStudioWarmthToBlob } from '../lib/studioWarmth';
import {
  applyNaturalPauses,
  generateCloudTTS,
  preprocessDarjaText,
} from '../services/cloudApi';
import { generateColabTTS } from '../services/colabApi';
import { saveAudioToDevice } from '../services/fileSaver';
import {
  speakWithFreeDeviceTTS,
  stopFreeDeviceTTS,
} from '../services/freeTts';
import type { AppSettings, AudioClip, ProVoiceControls } from '../types';
import { AudioPlayerCard } from './AudioPlayerCard';
import { ErrorBanner } from './ErrorBanner';
import { ProVoiceControlsPanel } from './ProVoiceControlsPanel';
import { VoicePresetSelector } from './VoicePresetSelector';

interface TextToSpeechTabProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onClipSaved: (clip: AudioClip) => Promise<void>;
  onToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

const MAX_CHARS = 1000;

export function TextToSpeechTab({
  settings,
  onSaveSettings,
  onClipSaved,
  onToast,
}: TextToSpeechTabProps) {
  const [text, setText] = useState('');
  const [selectedToneId, setSelectedToneId] = useState(TONE_CHIPS[2].id);
  const [selectedPresetId, setSelectedPresetId] = useState(
    settings.defaultVoice || VOICE_PRESETS[0].id
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSpeakingFree, setIsSpeakingFree] = useState(false);
  const [generatedClip, setGeneratedClip] = useState<AudioClip | null>(null);
  const [error, setError] = useState<{ message: string; retryAction?: () => void } | null>(
    null
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const [proControls, setProControls] = useState<ProVoiceControls>(
    settings.proVoiceControls
  );

  useEffect(() => {
    setProControls(settings.proVoiceControls);
  }, [settings.proVoiceControls]);

  useEffect(() => {
    if (settings.defaultVoice) {
      setSelectedPresetId(settings.defaultVoice);
    }
  }, [settings.defaultVoice]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      void stopFreeDeviceTTS();
    };
  }, []);

  const activeTone =
    TONE_CHIPS.find((t) => t.id === selectedToneId) ?? TONE_CHIPS[0];

  const handleProControlsChange = (nextControls: ProVoiceControls) => {
    setProControls(nextControls);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void onSaveSettings({
        ...settings,
        proVoiceControls: nextControls,
      }).catch(() => {});
    }, 250);
  };

  const handleSelectTone = (toneId: string) => {
    setSelectedToneId(toneId);
    const tone = TONE_CHIPS.find((t) => t.id === toneId);
    if (tone) {
      const clampedRate = Math.min(1.4, Math.max(0.7, tone.defaultSpeed));
      const mappedEmotion: ProVoiceControls['emotionStyle'] =
        toneId === 'promo'
          ? 'promo-energetic'
          : toneId === 'storyteller'
            ? 'storyteller'
            : toneId === 'formal-news'
              ? 'news-serious'
              : 'casual-warm';
      handleProControlsChange({
        ...proControls,
        rate: clampedRate,
        emotionStyle: mappedEmotion,
      });
    }
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => (prev + snippet).slice(0, MAX_CHARS));
      return;
    }

    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + snippet + text.slice(end)).slice(
      0,
      MAX_CHARS
    );
    setText(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(start + snippet.length, next.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const handleInsertSample = () => {
    setText(activeTone.diacriticHint);
    setError(null);
  };

  const handleToggleDarjaPreprocess = () => {
    void onSaveSettings({
      ...settings,
      darjaPreprocessEnabled: !settings.darjaPreprocessEnabled,
    }).catch(() => {});
  };

  const handleStopFreeSpeech = async () => {
    await stopFreeDeviceTTS();
    setIsSpeakingFree(false);
  };

  const handleGenerate = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setError({
        message: 'يرجى كتابة نص بالدارجة الجزائرية أو العربية قبل توليد الصوت.',
      });
      textareaRef.current?.focus();
      return;
    }

    const preset =
      VOICE_PRESETS.find((p) => p.id === selectedPresetId) ?? VOICE_PRESETS[0];
    const emotionMeta =
      EMOTION_STYLES.find((e) => e.id === proControls.emotionStyle) ??
      EMOTION_STYLES[0];

    const cleanedText = settings.darjaPreprocessEnabled
      ? preprocessDarjaText(trimmed)
      : trimmed;
    const textWithPauses = proControls.naturalPauses
      ? applyNaturalPauses(cleanedText)
      : cleanedText;

    setError(null);
    setIsGenerating(true);

    try {
      if (settings.activeProvider === 'free') {
        setIsSpeakingFree(true);
        const result = await speakWithFreeDeviceTTS({
          text: textWithPauses,
          speed: proControls.rate,
          pitchPercent: proControls.pitchPercent,
          voicePresetId: preset.id,
          onEnd: () => setIsSpeakingFree(false),
        });
        onToast(
          'success',
          `تم تشغيل النطق المجاني عبر صوت الجهاز (${result.lang}) بدون مفتاح API.`
        );
        return;
      }

      let rawBlob: Blob;
      let sourceMode: 'colab' | 'cloud';

      if (settings.activeProvider === 'cloud') {
        sourceMode = 'cloud';
        rawBlob = await generateCloudTTS({
          apiKey: settings.cloudApiKey,
          text: trimmed,
          voice: preset.id,
          speed: proControls.rate,
          preprocessDarja: settings.darjaPreprocessEnabled,
          proControls,
        });
      } else {
        sourceMode = 'colab';
        rawBlob = await generateColabTTS({
          baseUrl: settings.colabBaseUrl,
          text: textWithPauses,
          voice: preset.id,
          speed: proControls.rate,
          rate: proControls.rate,
          temperature: emotionMeta.colabTemperature,
        });
      }

      const audioBlob = proControls.studioWarmth
        ? await applyStudioWarmthToBlob(rawBlob)
        : rawBlob;

      const durationSec = await getAudioDuration(audioBlob);
      const previewSnippet =
        trimmed.length > 36 ? `${trimmed.slice(0, 36)}…` : trimmed;

      const clip: AudioClip = {
        id: crypto.randomUUID(),
        title: previewSnippet,
        mode: 'tts',
        voicePresetId: preset.id,
        voicePresetName: preset.nameAr,
        toneLabel: emotionMeta.labelAr,
        textPreview: cleanedText,
        durationSec,
        mimeType: audioBlob.type || 'audio/wav',
        sizeBytes: audioBlob.size,
        blob: audioBlob,
        createdAt: Date.now(),
      };

      await onClipSaved(clip);
      setGeneratedClip(clip);
      onToast(
        'success',
        sourceMode === 'colab'
          ? 'تم توليد الصوت عبر خادم Colab وحفظه في المكتبة.'
          : 'تم توليد الصوت عبر السحابة وحفظه في المكتبة.'
      );
    } catch (err) {
      setIsSpeakingFree(false);
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'تعذر توليد الصوت. يرجى المحاولة مرة أخرى.',
        retryAction: () => {
          void handleGenerate();
        },
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section aria-label="كتابة لصوت" className="space-y-4">
      {error && (
        <ErrorBanner
          message={error.message}
          onRetry={error.retryAction}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Darja / Arabic Text Input Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/60">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <label
            htmlFor="tts-text-input"
            className="text-base font-extrabold text-slate-900 dark:text-white"
          >
            النص (دارجة أو فصحى)
          </label>
          <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
            {text.length} / {MAX_CHARS}
          </span>
        </div>

        <textarea
          id="tts-text-input"
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
          rows={4}
          placeholder="اكتب هنا بالدارجة الجزائرية أو العربية الفصحى... مثلاً: واش راكم خاوتي؟ مرحبا بيكم في صوت ديزاد!"
          className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 dark:border-slate-700 dark:bg-[#0F172A]/80 dark:text-slate-100 dark:placeholder:text-slate-500"
        />

        {/* Quick Actions: Sample Text & Clear */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleInsertSample}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-700 transition active:scale-95 hover:bg-amber-500/25 dark:text-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>جملة تجريبية</span>
          </button>

          {text.length > 0 && (
            <button
              type="button"
              onClick={() => setText('')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition active:scale-95 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700/60"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مسح النص</span>
            </button>
          )}
        </div>

        {/* Tone Helper Chips */}
        <div className="mt-4 space-y-2">
          <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            أسلوب ونبرة الأداء
          </span>
          <div className="flex flex-wrap gap-2">
            {TONE_CHIPS.map((chip) => {
              const isSelected = chip.id === selectedToneId;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleSelectTone(chip.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500/50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200'
                  }`}
                >
                  {chip.labelAr}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeTone.descriptionAr}
          </p>
        </div>

        {/* Quick Darja Diacritic / Punctuation Chips */}
        <div className="mt-3.5 space-y-2">
          <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            تشكيل وعلامات سريعة لتحسين النطق
          </span>
          <div className="flex flex-wrap gap-1.5">
            {DARJA_DIACRITIC_HELPERS.map((helper) => (
              <button
                key={helper.label}
                type="button"
                onClick={() => insertAtCursor(helper.insert)}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 transition active:scale-95 hover:border-amber-500/60 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
              >
                {helper.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Pro Voice Controls Panel right below text input */}
      <ProVoiceControlsPanel
        value={proControls}
        onChange={handleProControlsChange}
      />

      {/* Voice Selector & Generate Card */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/60">
        <VoicePresetSelector
          selectedId={selectedPresetId}
          onSelect={setSelectedPresetId}
          label="اختر الصوت"
        />

        {/* Darja Text Pre-Processor Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={settings.darjaPreprocessEnabled}
          onClick={handleToggleDarjaPreprocess}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-start transition hover:border-emerald-500/40 dark:border-slate-700/80 dark:bg-[#0F172A]/60"
        >
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
              تحسين نطق الدارجة تلقائياً
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              تنظيف الرموز الزائدة وإضافة وقفات طبيعية قبل الإرسال للـ TTS
            </span>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              settings.darjaPreprocessEnabled
                ? 'bg-emerald-500'
                : 'bg-slate-300 dark:bg-slate-600'
            }`}
            aria-hidden="true"
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                settings.darjaPreprocessEnabled
                  ? '-translate-x-0.5'
                  : '-translate-x-5'
              }`}
            />
          </span>
        </button>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-500/25 transition active:scale-[0.99] hover:from-emerald-600 hover:to-emerald-700 disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>جاري التوليد...</span>
              </>
            ) : (
              <>
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                <span>
                  {settings.activeProvider === 'free'
                    ? 'نطق الصوت مجاناً'
                    : 'توليد الصوت وحفظه'}
                </span>
              </>
            )}
          </button>

          {settings.activeProvider === 'free' && isSpeakingFree && (
            <button
              type="button"
              onClick={() => void handleStopFreeSpeech()}
              aria-label="إيقاف النطق"
              className="flex min-h-[52px] min-w-[52px] shrink-0 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/15 px-3 text-red-600 transition active:scale-95 hover:bg-red-500/25 dark:text-red-400"
            >
              <Square className="h-5 w-5 fill-current" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Generated Audio Output Preview */}
      {generatedClip && (
        <div className="space-y-2">
          <h3 className="px-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            الصوت المولّد (تم الحفظ في المكتبة)
          </h3>
          <AudioPlayerCard
            blob={generatedClip.blob}
            durationSec={generatedClip.durationSec}
            title={generatedClip.title}
            subtitle={`${generatedClip.voicePresetName} • ${generatedClip.toneLabel ?? ''} • ${formatFileSize(generatedClip.sizeBytes)}`}
            badge="كتابة لصوت"
            onDownload={() => {
              void saveAudioToDevice(generatedClip)
                .then((res) =>
                  onToast(
                    'success',
                    res.method === 'capacitor-filesystem'
                      ? `تم حفظ الملف في الهاتف (${res.filename}).`
                      : `بدأ تحميل الملف الصوتي (${res.filename}).`
                  )
                )
                .catch((err) =>
                  onToast(
                    'error',
                    err instanceof Error ? err.message : 'تعذر حفظ الملف في الهاتف.'
                  )
                );
            }}
          />
        </div>
      )}
    </section>
  );
}
