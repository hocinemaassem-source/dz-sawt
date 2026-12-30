import { Preferences } from '@capacitor/preferences';
import { VOICE_PRESETS } from '../constants/presets';
import type { AppSettings } from '../types';

const PREFERENCES_KEY = 'sawt_dz_settings_v2';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  colabBaseUrl: '',
  cloudApiKey: '',
  activeProvider: 'free',
  defaultVoice: VOICE_PRESETS[0].id,
  darjaPreprocessEnabled: true,
  theme: 'dark',
};

function sanitizeSettings(raw: Partial<AppSettings> & { serverUrl?: string; apiKey?: string }): AppSettings {
  return {
    colabBaseUrl:
      typeof raw.colabBaseUrl === 'string'
        ? raw.colabBaseUrl
        : typeof raw.serverUrl === 'string'
          ? raw.serverUrl
          : DEFAULT_APP_SETTINGS.colabBaseUrl,
    cloudApiKey:
      typeof raw.cloudApiKey === 'string'
        ? raw.cloudApiKey
        : typeof raw.apiKey === 'string'
          ? raw.apiKey
          : DEFAULT_APP_SETTINGS.cloudApiKey,
    activeProvider:
      raw.activeProvider === 'free' ||
      raw.activeProvider === 'cloud' ||
      raw.activeProvider === 'colab'
        ? raw.activeProvider
        : DEFAULT_APP_SETTINGS.activeProvider,
    defaultVoice:
      typeof raw.defaultVoice === 'string' && raw.defaultVoice.length > 0
        ? raw.defaultVoice
        : DEFAULT_APP_SETTINGS.defaultVoice,
    darjaPreprocessEnabled:
      typeof raw.darjaPreprocessEnabled === 'boolean'
        ? raw.darjaPreprocessEnabled
        : DEFAULT_APP_SETTINGS.darjaPreprocessEnabled,
    theme:
      raw.theme === 'light' || raw.theme === 'dark'
        ? raw.theme
        : DEFAULT_APP_SETTINGS.theme,
  };
}

function readFromLocalStorage(): AppSettings | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return null;
    return sanitizeSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    return null;
  }
}

function writeToLocalStorage(settings: AppSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted web contexts
  }
}

/**
 * Loads persisted settings from @capacitor/preferences with localStorage fallback on web.
 */
export async function loadAppSettings(): Promise<AppSettings> {
  try {
    const { value } = await Preferences.get({ key: PREFERENCES_KEY });
    if (value) {
      return sanitizeSettings(JSON.parse(value) as Partial<AppSettings>);
    }
  } catch {
    // Fallback to localStorage below when Capacitor Preferences is unavailable
  }

  return readFromLocalStorage() ?? { ...DEFAULT_APP_SETTINGS };
}

/**
 * Saves settings to @capacitor/preferences and mirrors to localStorage for web preview resilience.
 */
export async function persistAppSettings(settings: AppSettings): Promise<void> {
  const sanitized = sanitizeSettings(settings);
  const serialized = JSON.stringify(sanitized);

  let savedToPreferences = false;
  try {
    await Preferences.set({ key: PREFERENCES_KEY, value: serialized });
    savedToPreferences = true;
  } catch {
    // Fallback to localStorage below
  }

  writeToLocalStorage(sanitized);

  if (!savedToPreferences && typeof localStorage === 'undefined') {
    throw new Error('تعذر حفظ الإعدادات محلياً على هذا الجهاز.');
  }
}
