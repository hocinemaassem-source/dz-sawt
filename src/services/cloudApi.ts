import { EMOTION_STYLES } from '../constants/presets';
import { encodeWavFromPcm } from '../lib/audio';
import type { ProVoiceControls } from '../types';

const CLOUD_TIMEOUT_MS = 30_000;
const CONNECTION_TIMEOUT_MS = 10_000;

export type CloudVendor = 'gemini' | 'openai';

export interface CloudTTSParams {
  apiKey: string;
  text: string;
  voice: string;
  speed: number;
  preprocessDarja?: boolean;
  proControls?: ProVoiceControls;
}

export interface CloudConnectionResult {
  ok: boolean;
  vendor?: CloudVendor;
  latencyMs?: number;
  messageAr: string;
}

const DARJA_CONNECTORS = [
  'بصح',
  'مبعد',
  'من بعد',
  'يعني',
  'خاطر',
  'على خاطر',
  'مالا',
  'إذن',
  'بالتالي',
];

/**
 * Lightweight client-side Algerian Darja text pre-processor:
 * - Removes markdown symbols, repeated noise characters, and tatweel
 * - Collapses excessive punctuation and whitespace
 * - Inserts natural Arabic pause commas (،) before common Darja connectors
 * - Ensures clean terminal punctuation for natural TTS prosody
 */
export function preprocessDarjaText(rawText: string): string {
  let cleaned = rawText
    // Remove markdown formatting & stray noisy symbols while preserving Arabic/Latin/digits/punctuation
    .replace(/[*_`~#^<>|\\[\]{}]/g, ' ')
    // Remove Arabic tatweel elongation (ـ)
    .replace(/\u0640+/g, '')
    // Collapse repeated exclamation / question / dot marks
    .replace(/!{2,}/g, '!')
    .replace(/[؟?]{2,}/g, '؟')
    .replace(/\.{2,}/g, '.')
    // Normalize ASCII comma to Arabic comma when next to Arabic text
    .replace(/,/g, '،')
    // Collapse extra whitespace
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Add a natural Arabic comma pause before Darja discourse connectors when missing punctuation
  for (const connector of DARJA_CONNECTORS) {
    const pattern = new RegExp(`([^،.!؟:\\s]\\s+)(${connector})(?=\\s)`, 'g');
    cleaned = cleaned.replace(pattern, '$1، $2');
  }

  // Clean duplicate commas and normalize spacing around Arabic comma
  cleaned = cleaned
    .replace(/\s*،\s*/g, '، ')
    .replace(/(،\s*){2,}/g, '، ')
    .trim();

  // Ensure terminal punctuation for clean TTS sentence closure
  if (!/[.!؟]$/.test(cleaned)) {
    cleaned = `${cleaned}.`;
  }

  return cleaned;
}

/**
 * Inserts subtle natural breath micro-pauses at punctuation and commas so TTS delivery
 * sounds human and unhurried.
 */
export function applyNaturalPauses(text: string): string {
  return text
    .replace(/\s*([،؛])\s*/g, '$1 ... ')
    .replace(/\s*([.!؟])\s+(?=[^\s])/g, '$1  ')
    .replace(/(\.\.\.\s*){2,}/g, '... ')
    .trim();
}

/**
 * Builds a concise Gemini 2.5 Flash TTS style prompt injecting Emotion/Style,
 * Rate, Pitch, Algerian Darija phrasing guidance, and Natural Pauses.
 */
export function buildGeminiStylePrompt(
  text: string,
  controls?: ProVoiceControls
): string {
  if (!controls) return text;

  const emotion =
    EMOTION_STYLES.find((e) => e.id === controls.emotionStyle) ??
    EMOTION_STYLES[0];
  const pitchDesc =
    controls.pitchPercent === 0
      ? 'neutral pitch (0%)'
      : controls.pitchPercent > 0
        ? `slightly higher pitch (+${controls.pitchPercent}%)`
        : `deeper pitch (${controls.pitchPercent}%)`;
  const pauseNote = controls.naturalPauses
    ? 'Include subtle natural breath pauses at commas and sentence breaks.'
    : 'Keep pacing continuous with minimal pauses.';

  const speechText = controls.naturalPauses ? applyNaturalPauses(text) : text;

  return `Speak the following Arabic/Algerian Darija text naturally with authentic Algerian phrasing, using a ${emotion.geminiDirective}, speaking rate ${controls.rate.toFixed(2)}x, and ${pitchDesc}. ${pauseNote}\n\n${speechText}`;
}

export function detectCloudVendor(apiKey: string): CloudVendor {
  const trimmed = apiKey.trim();
  if (trimmed.startsWith('AIza') || trimmed.startsWith('AQ.')) {
    return 'gemini';
  }
  return 'openai';
}

function mapPresetToOpenAIVoice(presetId: string): string {
  switch (presetId) {
    case 'dz-narrator-deep':
      return 'onyx';
    case 'dz-promo-energetic':
      return 'echo';
    case 'dz-female-warm':
      return 'nova';
    case 'dz-darja-casual':
    default:
      return 'alloy';
  }
}

function mapPresetToGeminiVoice(presetId: string): string {
  switch (presetId) {
    case 'dz-narrator-deep':
      return 'Charon';
    case 'dz-promo-energetic':
      return 'Puck';
    case 'dz-female-warm':
      return 'Kore';
    case 'dz-darja-casual':
    default:
      return 'Zephyr';
  }
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function pcm16BytesToWavBlob(bytes: Uint8Array, sampleRate = 24000): Blob {
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const pcm = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < sampleCount; i++) {
    pcm[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return encodeWavFromPcm([pcm], sampleRate);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verifies the user-provided Cloud API key (Google AQ./AIza or optional OpenAI sk-) without hardcoding any credentials.
 */
export async function testCloudConnection(
  apiKey: string
): Promise<CloudConnectionResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return {
      ok: false,
      messageAr: 'يرجى إدخال مفتاح Google API (AQ... أو AIza...) أو مفتاح OpenAI أولاً.',
    };
  }

  const vendor = detectCloudVendor(trimmedKey);
  const start = performance.now();

  try {
    const res =
      vendor === 'gemini'
        ? await fetchWithTimeout(
            'https://generativelanguage.googleapis.com/v1beta/models',
            {
              method: 'GET',
              headers: { 'x-goog-api-key': trimmedKey },
            },
            CONNECTION_TIMEOUT_MS
          )
        : await fetchWithTimeout(
            'https://api.openai.com/v1/models',
            {
              method: 'GET',
              headers: { Authorization: `Bearer ${trimmedKey}` },
            },
            CONNECTION_TIMEOUT_MS
          );

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          vendor,
          messageAr:
            'مفتاح API غير صالح أو مقيد الصلاحيات. تحقق من إعدادات المفتاح وحاول مجدداً.',
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          vendor,
          messageAr:
            'تم تجاوز الحصة المسموح بها (Quota). انتظر قليلاً ثم أعد المحاولة أو استخدم الوضع المجاني.',
        };
      }
      return {
        ok: false,
        vendor,
        messageAr: `فشل التحقق من مزود السحابة (رمز الخطأ ${res.status}).`,
      };
    }

    const vendorLabel = vendor === 'gemini' ? 'Google Gemini TTS' : 'OpenAI TTS';
    return {
      ok: true,
      vendor,
      latencyMs,
      messageAr: `تم التحقق من اتصال ${vendorLabel} بنجاح (${latencyMs} مللي ثانية).`,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        vendor,
        messageAr: 'انتهت مهلة الاتصال بمزود السحابة (10 ثوانٍ). تحقق من اتصال الإنترنت.',
      };
    }
    return {
      ok: false,
      vendor,
      messageAr: 'تعذر الاتصال بخدمة السحابة. تحقق من اتصال الإنترنت.',
    };
  }
}

/**
 * Generates TTS audio via Google Gemini TTS (AQ. / AIza via x-goog-api-key) or optional OpenAI-compatible TTS.
 */
export async function generateCloudTTS({
  apiKey,
  text,
  voice,
  speed,
  preprocessDarja = true,
  proControls,
}: CloudTTSParams): Promise<Blob> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('يرجى إدخال مفتاح Cloud API في الإعدادات لاستخدام الوضع السحابي.');
  }

  const baseText = preprocessDarja ? preprocessDarjaText(text) : text.trim();
  if (!baseText) {
    throw new Error('النص فارغ بعد المعالجة. يرجى كتابة نص صالح.');
  }

  const effectiveSpeed = proControls?.rate ?? speed;
  const vendor = detectCloudVendor(trimmedKey);

  try {
    if (vendor === 'gemini') {
      const voiceName = mapPresetToGeminiVoice(voice);
      const geminiText = buildGeminiStylePrompt(baseText, proControls);
      const res = await fetchWithTimeout(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': trimmedKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: geminiText }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        },
        CLOUD_TIMEOUT_MS
      );

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          throw new Error(
            'مفتاح Google API غير صالح أو مقيد (403). تحقق من تفعيل Gemini API في حسابك ثم أعد المحاولة.'
          );
        }
        if (res.status === 429) {
          throw new Error(
            'تم بلوغ حد الاستخدام المجاني لـ Gemini (429 Quota). انتظر قليلاً وأعد المحاولة أو استخدم الوضع المجاني بدون مفتاح.'
          );
        }
        throw new Error(`فشل توليد الصوت عبر Gemini TTS (رمز الخطأ ${res.status}).`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
      };

      const inlineData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        throw new Error('لم يُرجع Gemini TTS بيانات صوتية صالحة.');
      }

      const bytes = decodeBase64ToUint8Array(inlineData.data);
      const mime = (inlineData.mimeType ?? 'audio/L16').toLowerCase();
      if (mime.includes('l16') || mime.includes('pcm')) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        return pcm16BytesToWavBlob(bytes, sampleRate);
      }
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      return new Blob([copy.buffer], { type: inlineData.mimeType || 'audio/wav' });
    }

    // OpenAI-compatible TTS endpoint
    const openAIVoice = mapPresetToOpenAIVoice(voice);
    const openAIText = proControls?.naturalPauses
      ? applyNaturalPauses(baseText)
      : baseText;
    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/audio/speech',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${trimmedKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          input: openAIText,
          voice: openAIVoice,
          speed: Math.min(4, Math.max(0.25, effectiveSpeed)),
          response_format: 'wav',
        }),
      },
      CLOUD_TIMEOUT_MS
    );

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('مفتاح OpenAI API غير صالح أو منتهي الصلاحية.');
      }
      if (res.status === 429) {
        throw new Error('تم تجاوز الحد المسموح به من الطلبات. حاول مرة أخرى لاحقاً.');
      }
      throw new Error(`فشل توليد الصوت عبر Cloud TTS (رمز الخطأ ${res.status}).`);
    }

    const blob = await res.blob();
    if (blob.size === 0) {
      throw new Error('أعاد الخادم السحابي ملفاً صوتياً فارغاً.');
    }
    return blob;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('انتهت مهلة توليد الصوت السحابي. تحقق من الإنترنت وحاول مجدداً.');
    }
    if (err instanceof Error) throw err;
    throw new Error('تعذر الاتصال بخدمة توليد الصوت السحابية.');
  }
}
