import type { ToneChip, VoicePreset } from '../types';

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'dz-narrator-deep',
    nameAr: 'راوي جزائري عميق',
    subtitleAr: 'صوت رجالي عميق (Charon) مناسب للقصص والبودكاست',
    badge: 'Charon',
    accentColor: 'emerald',
    playbackRate: 0.94,
    filterType: 'lowshelf',
    filterFreq: 240,
    filterGain: 5,
  },
  {
    id: 'dz-promo-energetic',
    nameAr: 'شاب إعلاني حيوي',
    subtitleAr: 'أداء شبابي حيوي (Puck) للإعلانات والريلز',
    badge: 'Puck',
    accentColor: 'gold',
    playbackRate: 1.04,
    filterType: 'peaking',
    filterFreq: 2600,
    filterGain: 4,
  },
  {
    id: 'dz-female-warm',
    nameAr: 'صوت نسائي دافئ',
    subtitleAr: 'أداء نسائي ناعم ودافئ (Kore) للشروحات والمحتوى',
    badge: 'Kore',
    accentColor: 'emerald',
    playbackRate: 1.08,
    filterType: 'highshelf',
    filterFreq: 3200,
    filterGain: 3.5,
  },
  {
    id: 'dz-darja-casual',
    nameAr: 'مذيع هادئ وواضح',
    subtitleAr: 'نطق هادئ وواضح (Zephyr) للأخبار والدارجة اليومية',
    badge: 'Zephyr',
    accentColor: 'gold',
    playbackRate: 1.0,
    filterType: 'peaking',
    filterFreq: 1400,
    filterGain: 2,
  },
];

export const TONE_CHIPS: ToneChip[] = [
  {
    id: 'promo',
    labelAr: 'إعلاني حماسي',
    descriptionAr: 'نبرة قوية وسريعة لجذب الانتباه',
    defaultSpeed: 1.1,
    diacriticHint: '🔥 عرض خاص اليوم برك! ما تراطيش الفرصة!',
  },
  {
    id: 'storyteller',
    labelAr: 'حكواتي هادئ',
    descriptionAr: 'إيقاع متأنٍ ودافئ للقصص والروايات',
    defaultSpeed: 0.9,
    diacriticHint: 'في ليلة هادية من ليالي القصبة، بدات حكايتنا...',
  },
  {
    id: 'darja-casual',
    labelAr: 'دارجة عادية',
    descriptionAr: 'كلام يومي سلس وعفوي',
    defaultSpeed: 1.0,
    diacriticHint: 'واش راكم خاوتي؟ اليوم جبتلكم عفسة هايلة بزاف!',
  },
  {
    id: 'formal-news',
    labelAr: 'فصحى رسمية',
    descriptionAr: 'نطق واضح وموزون للتقارير والأخبار',
    defaultSpeed: 0.95,
    diacriticHint: 'أهلاً بكم في نشرتنا الإخبارية المفصلة لهذا اليوم.',
  },
];

export const DARJA_DIACRITIC_HELPERS: { label: string; insert: string }[] = [
  { label: 'شدّة (ّ)', insert: 'ّ' },
  { label: 'فتحة (َ)', insert: 'َ' },
  { label: 'ضمة (ُ)', insert: 'ُ' },
  { label: 'كسرة (ِ)', insert: 'ِ' },
  { label: 'وقفة (،)', insert: '، ' },
  { label: 'تعجّب (!)', insert: '! ' },
];

export const ACCEPTED_AUDIO_EXTENSIONS = ['.wav', '.mp3', '.m4a', '.webm', '.ogg'];
export const ACCEPTED_AUDIO_MIME_TYPES = [
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
];
export const MAX_AUDIO_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
