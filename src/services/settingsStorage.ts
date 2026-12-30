import { Preferences } from '@capacitor/preferences';
import {
  DEFAULT_PRO_VOICE_CONTROLS,
  EMOTION_STYLES,
  VOICE_PRESETS,
} from '../constants/presets';
import type { AppSettings, EmotionStyleId, ProVoiceControls } from '../types';

const PREFERENCES_KEY = 'sawt_dz_settings_v2';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  colabBaseUrl: '',
  cloudApiKey: '',
  activeProvider: 'free',
  defaultVoice: VOICE_PRESETS[0].id,
  darjaPreprocessEnabled: true,
  proVoiceControls: { ...DEFAULT_PRO_VOICE_CONTROLS },
  theme: 'dark',
};

const VALID_EMOTIONS = new Set<EmotionStyleId>(EMOTION_STYLES.map((e) => e.id));

function sanitizeProVoiceControls(
  raw?: Partial<ProVoiceControls>
): ProVoiceControls {
  const rate =
    typeof raw?.rate === 'number' && Number.isFinite(raw.rate)
      ? Math.min(1.4, Math.max(0.7, Math.round(raw.rate * 20) / 20))
      : DEFAULT_PRO_VOICE_CONTROLS.rate;

  const pitchPercent =
    typeof raw?.pitchPercent === 'number' && Number.isFinite(raw.pitchPercent)
      ? Math.min(20, Math.max(-20, Math.round(raw.pitchPercent)))
      : DEFAULT_PRO_VOICE_CONTROLS.pitchPercent;

  const emotionStyle: EmotionStyleId =
    raw?.emotionStyle && VALID_EMOTIONS.has(raw.emotionStyle)
      ? raw.emotionStyle
      : DEFAULT_PRO_VOICE_CONTROLS.emotionStyle;

  return {
    rate,
    pitchPercent,
    emotionStyle,
    naturalPauses:
      typeof raw?.naturalPauses === 'boolean'
        ? raw.naturalPauses
        : DEFAULT_PRO_VOICE_CONTROLS.naturalPauses,
    studioWarmth:
      typeof raw?.studioWarmth === 'boolean'
        ? raw.studioWarmth
        : DEFAULT_PRO_VOICE_CONTROLS.studioWarmth,
  };
}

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
    proVoiceControls: sanitizeProVoiceControls(raw.proVoiceControls),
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
