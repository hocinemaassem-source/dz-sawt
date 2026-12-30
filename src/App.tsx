import { useCallback, useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { LibrarySettingsTab } from './components/LibrarySettingsTab';
import { SpeechToSpeechTab } from './components/SpeechToSpeechTab';
import { TextToSpeechTab } from './components/TextToSpeechTab';
import { ToastContainer } from './components/ToastContainer';
import { deleteClip, listClips, saveClip } from './lib/db';
import {
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  persistAppSettings,
} from './services/settingsStorage';
import type { AppSettings, AudioClip, TabId, ToastItem } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('sts');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [isLoadingClips, setIsLoadingClips] = useState(true);
  const [clipsError, setClipsError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback(
    (type: ToastItem['type'], message: string) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply Dark/Light theme class & status bar theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'dark' ? '#0F172A' : '#F8FAFC'
      );
    }
  }, [settings.theme]);

  const loadLibrary = useCallback(async () => {
    setIsLoadingClips(true);
    setClipsError(null);
    try {
      const loaded = await listClips();
      setClips(loaded);
    } catch (err) {
      setClipsError(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل مكتبة الصوتيات من التخزين المحلي.'
      );
    } finally {
      setIsLoadingClips(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadAppSettings()
      .then((loaded) => {
        if (active) setSettings(loaded);
      })
      .catch(() => {
        // Keep DEFAULT_APP_SETTINGS if storage is unavailable
      });
    void loadLibrary();
    return () => {
      active = false;
    };
  }, [loadLibrary]);

  const handleSaveSettings = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await persistAppSettings(next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme: AppSettings['theme'] =
      settings.theme === 'dark' ? 'light' : 'dark';
    const next: AppSettings = { ...settings, theme: nextTheme };
    setSettings(next);
    void persistAppSettings(next).catch(() => {});
  }, [settings]);

  const handleClipSaved = useCallback(async (clip: AudioClip) => {
    await saveClip(clip);
    setClips((prev) => [clip, ...prev.filter((item) => item.id !== clip.id)]);
  }, []);

  const handleDeleteClip = useCallback(
    async (id: string) => {
      try {
        await deleteClip(id);
        setClips((prev) => prev.filter((item) => item.id !== id));
        addToast('success', 'تم حذف المقطع الصوتي من المكتبة.');
      } catch (err) {
        addToast(
          'error',
          err instanceof Error ? err.message : 'تعذر حذف المقطع الصوتي.'
        );
      }
    },
    [addToast]
  );

  const hasRemoteServer =
    settings.activeProvider === 'colab'
      ? settings.colabBaseUrl.trim().length > 0
      : settings.cloudApiKey.trim().length > 0;

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-[#0F172A] dark:text-slate-100">
      <Header
        theme={settings.theme}
        onToggleTheme={handleToggleTheme}
        hasRemoteServer={hasRemoteServer}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <main className="mx-auto w-full max-w-[430px] pb-28 pt-4 px-safe">
        {activeTab === 'sts' && (
          <SpeechToSpeechTab
            settings={settings}
            onClipSaved={handleClipSaved}
            onToast={addToast}
          />
        )}

        {activeTab === 'tts' && (
          <TextToSpeechTab
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onClipSaved={handleClipSaved}
            onToast={addToast}
          />
        )}

        {activeTab === 'library' && (
          <LibrarySettingsTab
            clips={clips}
            isLoadingClips={isLoadingClips}
            clipsError={clipsError}
            onRetryLoadClips={() => void loadLibrary()}
            onDeleteClip={handleDeleteClip}
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onNavigateTab={setActiveTab}
            onToast={addToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        clipCount={clips.length}
      />
    </div>
  );
}

export default App;
