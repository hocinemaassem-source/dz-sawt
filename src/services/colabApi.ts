import { getExtensionForMime } from '../lib/audio';

const CONNECTION_TIMEOUT_MS = 10_000;
const GENERATION_TIMEOUT_MS = 60_000;

export interface ColabConnectionResult {
  ok: boolean;
  latencyMs?: number;
  endpoint?: '/health' | '/v1/models';
  messageAr: string;
}

export interface ColabTTSParams {
  baseUrl: string;
  text: string;
  voice: string;
  speed: number;
  rate?: number;
  temperature?: number;
}

export interface ColabSTSParams {
  baseUrl: string;
  audioBlob: Blob;
  targetVoice: string;
}

export function normalizeColabBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      mode: 'cors',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tests connectivity to a Google Colab VoiceStudio OpenAI-compatible server.
 * Probes /health first and falls back to /v1/models within a 10s timeout.
 */
export async function testColabConnection(
  baseUrl: string
): Promise<ColabConnectionResult> {
  const normalized = normalizeColabBaseUrl(baseUrl);
  if (!normalized) {
    return {
      ok: false,
      messageAr:
        'يرجى إدخال رابط خادم Colab (مثل trycloudflare.com أو gradio.live) قبل اختبار الاتصال.',
    };
  }
  if (!isValidHttpUrl(normalized)) {
    return {
      ok: false,
      messageAr: 'الرابط غير صالح. يجب أن يبدأ بـ https:// أو http://',
    };
  }

  const start = performance.now();
  const endpoints: Array<'/health' | '/v1/models'> = ['/health', '/v1/models'];
  let lastStatus: number | null = null;

  for (const endpoint of endpoints) {
    const elapsed = performance.now() - start;
    const remainingMs = Math.max(1000, CONNECTION_TIMEOUT_MS - elapsed);

    try {
      const res = await fetchWithTimeout(
        `${normalized}${endpoint}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json, text/plain, */*' },
        },
        remainingMs
      );

      if (res.ok) {
        const latencyMs = Math.round(performance.now() - start);
        return {
          ok: true,
          latencyMs,
          endpoint,
          messageAr: `تم الاتصال بخادم Colab بنجاح عبر ${endpoint} (${latencyMs} مللي ثانية).`,
        };
      }

      lastStatus = res.status;
      // Only fall back to /v1/models if /health is missing or unsupported
      if (res.status !== 404 && res.status !== 405) {
        break;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          ok: false,
          messageAr:
            'انتهت مهلة الاتصال بخادم Colab (10 ثوانٍ). تأكد من أن جلسة Colab ما زالت شغّالة.',
        };
      }
      return {
        ok: false,
        messageAr:
          'تعذر الوصول إلى خادم Colab. تأكد من صحة الرابط، وتشغيل الخادم، وتفعيل CORS.',
      };
    }
  }

  return {
    ok: false,
    messageAr: lastStatus
      ? `استجاب خادم Colab برمز خطأ (${lastStatus}). تحقق من جاهزية واجهة VoiceStudio.`
      : 'تعذر التحقق من حالة خادم Colab.',
  };
}

/**
 * Generates speech via VoiceStudio OpenAI-compatible POST /v1/audio/speech endpoint.
 */
export async function generateColabTTS({
  baseUrl,
  text,
  voice,
  speed,
  rate,
  temperature,
}: ColabTTSParams): Promise<Blob> {
  const normalized = normalizeColabBaseUrl(baseUrl);
  if (!normalized || !isValidHttpUrl(normalized)) {
    throw new Error('يرجى ضبط رابط خادم Colab صالح في الإعدادات أولاً.');
  }

  const effectiveRate = rate ?? speed;

  try {
    const res = await fetchWithTimeout(
      `${normalized}/v1/audio/speech`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'audio/wav, audio/mpeg, audio/*;q=0.9',
        },
        body: JSON.stringify({
          model: 'voicestudio-tts',
          input: text,
          voice,
          speed: effectiveRate,
          rate: effectiveRate,
          ...(typeof temperature === 'number' ? { temperature } : {}),
          response_format: 'wav',
        }),
      },
      GENERATION_TIMEOUT_MS
    );

    if (!res.ok) {
      throw new Error(
        `فشل توليد الصوت من خادم Colab (رمز الخطأ ${res.status}).`
      );
    }

    const blob = await res.blob();
    if (blob.size === 0) {
      throw new Error('أعاد خادم Colab ملفاً صوتياً فارغاً.');
    }
    return blob;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'انتهت مهلة توليد الصوت على خادم Colab. يرجى تقصير النص أو المحاولة مجدداً.'
      );
    }
    if (err instanceof Error) throw err;
    throw new Error('تعذر الاتصال بخادم Colab لتوليد الصوت.');
  }
}

/**
 * Converts/clones voice via VoiceStudio STS endpoint using FormData.
 * Targets POST /v1/audio/conversions with automatic fallback to /api/sts on 404.
 */
export async function generateColabSTS({
  baseUrl,
  audioBlob,
  targetVoice,
}: ColabSTSParams): Promise<Blob> {
  const normalized = normalizeColabBaseUrl(baseUrl);
  if (!normalized || !isValidHttpUrl(normalized)) {
    throw new Error('يرجى ضبط رابط خادم Colab صالح في الإعدادات أولاً.');
  }

  const ext = getExtensionForMime(audioBlob.type || 'audio/webm');
  const buildForm = () => {
    const formData = new FormData();
    formData.append('audio', audioBlob, `recording.${ext}`);
    formData.append('target_voice', targetVoice);
    formData.append('voice', targetVoice);
    return formData;
  };

  const endpoints = ['/v1/audio/conversions', '/api/sts'];

  try {
    let lastStatus: number | null = null;
    for (const endpoint of endpoints) {
      const res = await fetchWithTimeout(
        `${normalized}${endpoint}`,
        {
          method: 'POST',
          headers: {
            Accept: 'audio/wav, audio/mpeg, audio/*;q=0.9',
          },
          body: buildForm(),
        },
        GENERATION_TIMEOUT_MS
      );

      if (res.ok) {
        const blob = await res.blob();
        if (blob.size === 0) {
          throw new Error('أعاد خادم Colab ملفاً صوتياً فارغاً بعد التحويل.');
        }
        return blob;
      }

      lastStatus = res.status;
      if (res.status !== 404 && res.status !== 405) {
        break;
      }
    }

    throw new Error(
      `فشل تحويل الصوت على خادم Colab (رمز الخطأ ${lastStatus ?? 'غير معروف'}).`
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'انتهت مهلة تحويل الصوت على خادم Colab. يرجى المحاولة بمقطع أقصر.'
      );
    }
    if (err instanceof Error) throw err;
    throw new Error('تعذر الاتصال بخادم Colab لتحويل الصوت.');
  }
}
