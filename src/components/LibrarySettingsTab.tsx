import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FolderOpen,
  KeyRound,
  Loader2,
  Mic,
  PlugZap,
  Save,
  Server,
  Type,
} from 'lucide-react';
import { VOICE_PRESETS } from '../constants/presets';
import { formatFileSize } from '../lib/audio';
import { testCloudConnection } from '../services/cloudApi';
import {
  normalizeColabBaseUrl,
  testColabConnection,
} from '../services/colabApi';
import { saveAudioToDevice } from '../services/fileSaver';
import { testFreeDeviceTTS } from '../services/freeTts';
import type { AppSettings, AudioClip, AudioProvider, TabId } from '../types';
import { AudioPlayerCard } from './AudioPlayerCard';
import { ErrorBanner } from './ErrorBanner';

interface LibrarySettingsTabProps {
  clips: AudioClip[];
  isLoadingClips: boolean;
  clipsError: string | null;
  onRetryLoadClips: () => void;
  onDeleteClip: (id: string) => Promise<void>;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onNavigateTab: (tab: TabId) => void;
  onToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

export function LibrarySettingsTab({
  clips,
  isLoadingClips,
  clipsError,
  onRetryLoadClips,
  onDeleteClip,
  settings,
  onSaveSettings,
  onNavigateTab,
  onToast,
}: LibrarySettingsTabProps) {
  const [activeProvider, setActiveProvider] = useState<AudioProvider>(
    settings.activeProvider
  );
  const [colabBaseUrl, setColabBaseUrl] = useState(settings.colabBaseUrl);
  const [cloudApiKey, setCloudApiKey] = useState(settings.cloudApiKey);
  const [defaultVoice, setDefaultVoice] = useState(settings.defaultVoice);
  const [showKey, setShowKey] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [settingsError, setSettingsError] = useState<{
    message: string;
    retryAction?: () => void;
  } | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);

  useEffect(() => {
    setActiveProvider(settings.activeProvider);
    setColabBaseUrl(settings.colabBaseUrl);
    setCloudApiKey(settings.cloudApiKey);
    setDefaultVoice(settings.defaultVoice);
  }, [
    settings.activeProvider,
    settings.colabBaseUrl,
    settings.cloudApiKey,
    settings.defaultVoice,
  ]);

  const performSaveSettings = async () => {
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      await onSaveSettings({
        ...settings,
        activeProvider,
        colabBaseUrl: normalizeColabBaseUrl(colabBaseUrl),
        cloudApiKey: cloudApiKey.trim(),
        defaultVoice,
      });
      onToast('success', 'تم حفظ الإعدادات محلياً بنجاح.');
    } catch (err) {
      setSettingsError({
        message: err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.',
        retryAction: () => {
          void performSaveSettings();
        },
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    void performSaveSettings();
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setSettingsError(null);
    setLastLatencyMs(null);

    if (activeProvider === 'free') {
      const freeResult = await testFreeDeviceTTS();
      setIsTestingConnection(false);
      if (freeResult.ok) {
        onToast('success', freeResult.messageAr);
      } else {
        setSettingsError({
          message: freeResult.messageAr,
          retryAction: () => {
            void handleTestConnection();
          },
        });
      }
      return;
    }

    const result =
      activeProvider === 'colab'
        ? await testColabConnection(colabBaseUrl)
        : await testCloudConnection(cloudApiKey);

    setIsTestingConnection(false);

    if (result.ok) {
      setLastLatencyMs(result.latencyMs ?? null);
      onToast('success', result.messageAr);
    } else {
      setSettingsError({
        message: result.messageAr,
        retryAction: () => {
          void handleTestConnection();
        },
      });
    }
  };

  const handleDownloadClip = (clip: AudioClip) => {
    void saveAudioToDevice(clip)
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
  };

  return (
    <section aria-label="المكتبة والإعدادات" className="space-y-5">
      {/* Saved Audio Library */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              مكتبة الصوتيات المحفوظة
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              مخزّنة محلياً على جهازك وتعمل بدون إنترنت (IndexedDB)
            </p>
          </div>
          <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {clips.length} مقطع
          </span>
        </div>

        {/* Loading Skeleton State */}
        {isLoadingClips && (
          <div className="space-y-3" aria-busy="true" aria-label="جاري تحميل المكتبة">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="mb-3 flex justify-between">
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-5 w-16 rounded-full bg-slate-200 dark:bg-slate-700" />
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-slate-200 dark:bg-slate-700" />
                  <div className="h-3 flex-1 rounded-full bg-slate-200 dark:bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error with Retry State */}
        {!isLoadingClips && clipsError && (
          <ErrorBanner message={clipsError} onRetry={onRetryLoadClips} />
        )}

        {/* Empty State */}
        {!isLoadingClips && !clipsError && clips.length === 0 && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 p-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FolderOpen className="h-7 w-7" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              لا توجد مقاطع صوتية محفوظة بعد
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              سجّل صوتك أو حوّل نصاً بالدارجة الجزائرية وسيتم حفظه هنا تلقائياً للاستماع والتحميل لاحقاً.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('sts')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition active:scale-95 hover:bg-emerald-600"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>تحويل الصوت</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('tts')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 transition active:scale-95 hover:border-amber-500/60 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100"
              >
                <Type className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span>كتابة لصوت</span>
              </button>
            </div>
          </div>
        )}

        {/* Populated Clips List */}
        {!isLoadingClips && !clipsError && clips.length > 0 && (
          <div className="space-y-3">
            {clips.map((clip) => {
              const dateLabel = new Date(clip.createdAt).toLocaleString('ar-DZ', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              const subtitleParts = [
                clip.voicePresetName,
                clip.toneLabel,
                formatFileSize(clip.sizeBytes),
                dateLabel,
              ].filter(Boolean);

              return (
                <AudioPlayerCard
                  key={clip.id}
                  blob={clip.blob}
                  durationSec={clip.durationSec}
                  title={clip.title}
                  subtitle={subtitleParts.join(' • ')}
                  badge={clip.mode === 'sts' ? 'تحويل صوت' : 'كتابة لصوت'}
                  onDownload={() => handleDownloadClip(clip)}
                  onDelete={() => void onDeleteClip(clip.id)}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* API Connection Settings Panel */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/60"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              إعدادات الاتصال بالخادم (API)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              اربط التطبيق بخادم Google Colab أو سحابة الذكاء الاصطناعي للمعالجة المتقدمة
            </p>
          </div>
          {lastLatencyMs !== null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span dir="ltr">{lastLatencyMs}ms</span>
            </span>
          )}
        </div>

        {settingsError && (
          <ErrorBanner
            message={settingsError.message}
            onRetry={settingsError.retryAction}
            onDismiss={() => setSettingsError(null)}
          />
        )}

        {/* Active Provider Switcher */}
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            مزوّد التوليد النشط
          </span>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveProvider('free');
                setSettingsError(null);
              }}
              aria-pressed={activeProvider === 'free'}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                activeProvider === 'free'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-300'
              }`}
            >
              مجاني (بدون مفتاح)
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveProvider('colab');
                  setSettingsError(null);
                }}
                aria-pressed={activeProvider === 'colab'}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                  activeProvider === 'colab'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-300'
                }`}
              >
                Google Colab
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveProvider('cloud');
                  setSettingsError(null);
                }}
                aria-pressed={activeProvider === 'cloud'}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                  activeProvider === 'cloud'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-300'
                }`}
              >
                Cloud TTS (API)
              </button>
            </div>
          </div>
          {activeProvider === 'free' && (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              يعمل مباشرة على جهازك باللغة العربية (ar-DZ / ar-SA) مجاناً وبدون أي مفتاح API أو خادم.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="colab-server-url"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <Server className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <span>رابط خادم Colab VoiceStudio</span>
          </label>
          <input
            id="colab-server-url"
            type="url"
            dir="ltr"
            value={colabBaseUrl}
            onChange={(e) => setColabBaseUrl(e.target.value)}
            placeholder="https://xxxx.trycloudflare.com"
            className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 dark:border-slate-700 dark:bg-[#0F172A]/80 dark:text-slate-100"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="cloud-api-key"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <KeyRound className="h-4 w-4 text-amber-500" aria-hidden="true" />
            <span>مفتاح Cloud API (Google Gemini أو OpenAI)</span>
          </label>
          <div className="relative flex items-center" dir="ltr">
            <input
              id="cloud-api-key"
              type={showKey ? 'text' : 'password'}
              value={cloudApiKey}
              onChange={(e) => setCloudApiKey(e.target.value)}
              placeholder="AQ... أو AIza... (مجاني من Google)"
              autoComplete="off"
              className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 pe-12 ps-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 dark:border-slate-700 dark:bg-[#0F172A]/80 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
              className="absolute end-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            يُحفظ المفتاح محلياً فقط داخل جهازك ولا يُشارك مع أي طرف ثالث.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="default-voice-select"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            شخصية الصوت الافتراضية (Voice Persona)
          </label>
          <select
            id="default-voice-select"
            value={defaultVoice}
            onChange={(e) => setDefaultVoice(e.target.value)}
            className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 dark:border-slate-700 dark:bg-[#0F172A]/80 dark:text-slate-100"
          >
            {VOICE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.nameAr} ({preset.badge})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="submit"
            disabled={isSavingSettings}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-3 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-500/25 transition active:scale-95 hover:bg-emerald-600 disabled:opacity-50"
          >
            {isSavingSettings ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>حفظ الإعدادات</span>
          </button>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTestingConnection}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm font-bold text-amber-700 transition active:scale-95 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            {isTestingConnection ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <PlugZap className="h-4 w-4" aria-hidden="true" />
            )}
            <span>اختبار الاتصال</span>
          </button>
        </div>
      </form>
    </section>
  );
}
