import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface FreeDeviceTTSParams {
  text: string;
  speed: number;
  pitchPercent?: number;
  voicePresetId?: string;
  onEnd?: () => void;
}

export interface FreeDeviceTTSResult {
  engine: 'capacitor-tts' | 'web-speech';
  lang: string;
}

export function computeFreeTtsPitch(
  pitchPercent?: number,
  voicePresetId?: string
): number {
  let basePitch = 1.0;
  switch (voicePresetId) {
    case 'dz-narrator-deep':
      basePitch = 0.88;
      break;
    case 'dz-female-warm':
      basePitch = 1.12;
      break;
    case 'dz-promo-energetic':
      basePitch = 1.04;
      break;
    default:
      basePitch = 1.0;
  }

  if (typeof pitchPercent === 'number' && Number.isFinite(pitchPercent)) {
    const adjusted = basePitch * (1 + pitchPercent / 100);
    return Math.min(2.0, Math.max(0.5, Number(adjusted.toFixed(2))));
  }
  return basePitch;
}

function pickWebArabicVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const preferredLangs = ['ar-dz', 'ar-sa', 'ar-eg', 'ar'];
  for (const target of preferredLangs) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(target));
    if (match) return match;
  }
  return null;
}

function speakViaWebSpeech(
  text: string,
  rate: number,
  pitch: number,
  onEnd?: () => void
): FreeDeviceTTSResult {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    throw new Error('المتصفح الحالي لا يدعم النطق المجاني (Web Speech API).');
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const arabicVoice = pickWebArabicVoice();
  const lang = arabicVoice?.lang || 'ar-DZ';

  utterance.lang = lang;
  if (arabicVoice) {
    utterance.voice = arabicVoice;
  }
  utterance.rate = rate;
  utterance.pitch = pitch;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);

  return { engine: 'web-speech', lang };
}

/**
 * Speaks Arabic/Darja text completely free without any API key:
 * - Native Android/iOS: uses @capacitor-community/text-to-speech (ar-DZ -> ar-SA -> ar)
 * - Web preview: automatically falls back to window.speechSynthesis (ar-DZ / ar-SA)
 */
export async function speakWithFreeDeviceTTS({
  text,
  speed,
  pitchPercent,
  voicePresetId,
  onEnd,
}: FreeDeviceTTSParams): Promise<FreeDeviceTTSResult> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error('يرجى كتابة نص قبل التشغيل.');
  }

  const pitch = computeFreeTtsPitch(pitchPercent, voicePresetId);
  const clampedRate = Math.min(2.0, Math.max(0.5, speed));

  if (Capacitor.isNativePlatform()) {
    const candidateLangs = ['ar-DZ', 'ar-SA', 'ar'];
    for (const lang of candidateLangs) {
      try {
        await TextToSpeech.stop().catch(() => {});
        await TextToSpeech.speak({
          text: cleaned,
          lang,
          rate: clampedRate,
          pitch,
          volume: 1.0,
          category: 'ambient',
        });
        onEnd?.();
        return { engine: 'capacitor-tts', lang };
      } catch {
        // Try next Arabic locale fallback
      }
    }
    throw new Error(
      'تعذر تشغيل النطق على الجهاز. تأكد من تفعيل محرك تحويل النص إلى كلام العربي في إعدادات أندرويد.'
    );
  }

  return speakViaWebSpeech(cleaned, clampedRate, pitch, onEnd);
}

export async function stopFreeDeviceTTS(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await TextToSpeech.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function testFreeDeviceTTS(): Promise<{
  ok: boolean;
  latencyMs?: number;
  messageAr: string;
}> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { languages } = await TextToSpeech.getSupportedLanguages();
      const hasArabic = languages.some((l) => l.toLowerCase().startsWith('ar'));
      return {
        ok: true,
        messageAr: hasArabic
          ? 'النطق المجاني على الجهاز جاهز (اللغة العربية مدعومة بدون مفتاح API).'
          : 'محرك النطق المجاني على الجهاز جاهز للاستخدام بدون مفتاح API.',
      };
    } catch {
      return {
        ok: false,
        messageAr:
          'تعذر الوصول لمحرك النطق على الجهاز. تأكد من تفعيل محرك تحويل النص إلى كلام في إعدادات أندرويد.',
      };
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    return {
      ok: true,
      messageAr: 'النطق المجاني في المتصفح (ar-DZ / ar-SA) جاهز للاستخدام بدون مفتاح API.',
    };
  }

  return {
    ok: false,
    messageAr: 'محرك النطق المحلي غير متاح في هذا المتصفح.',
  };
}
