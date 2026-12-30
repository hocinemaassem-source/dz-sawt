export type TabId = 'sts' | 'tts' | 'library';

export type ThemeMode = 'dark' | 'light';

export type AudioMode = 'sts' | 'tts';

export interface VoicePreset {
  id: string;
  nameAr: string;
  subtitleAr: string;
  badge: string;
  accentColor: 'emerald' | 'gold';
  /** Local offline DSP tuning when no remote Colab server is connected */
  playbackRate: number;
  filterType: BiquadFilterType;
  filterFreq: number;
  filterGain: number;
}

export interface ToneChip {
  id: string;
  labelAr: string;
  descriptionAr: string;
  defaultSpeed: number;
  diacriticHint: string;
}

export interface AudioClip {
  id: string;
  title: string;
  mode: AudioMode;
  voicePresetId: string;
  voicePresetName: string;
  toneLabel?: string;
  textPreview?: string;
  durationSec: number;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export type AudioProvider = 'free' | 'colab' | 'cloud';

export type EmotionStyleId =
  | 'natural'
  | 'promo-energetic'
  | 'storyteller'
  | 'news-serious'
  | 'casual-warm';

export interface ProVoiceControls {
  rate: number; // 0.7 to 1.4
  pitchPercent: number; // -20 to +20
  emotionStyle: EmotionStyleId;
  naturalPauses: boolean;
  studioWarmth: boolean;
}

export interface ProVoicePreset {
  id: string;
  labelAr: string;
  controls: ProVoiceControls;
}

export interface AppSettings {
  colabBaseUrl: string;
  cloudApiKey: string;
  activeProvider: AudioProvider;
  defaultVoice: string;
  darjaPreprocessEnabled: boolean;
  proVoiceControls: ProVoiceControls;
  theme: ThemeMode;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'info' | 'error';
  message: string;
}
