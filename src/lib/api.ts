import { getExtensionForMime } from './audio';

export function normalizeServerUrl(rawUrl: string): string {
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

export async function testServerConnection(
  serverUrl: string,
  apiKey: string
): Promise<{ ok: true; latencyMs: number } | { ok: false; error: string }> {
  const normalized = normalizeServerUrl(serverUrl);
  if (!normalized) {
    return {
      ok: false,
      error: 'يرجى إدخال رابط خادم Colab أو السحابة أولاً قبل اختبار الاتصال.',
    };
  }
  if (!isValidHttpUrl(normalized)) {
    return {
      ok: false,
      error: 'الرابط غير صالح. يجب أن يبدأ بـ https:// أو http://',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const start = performance.now();

  try {
    const headers: Record<string, string> = {};
    if (apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }

    const res = await fetch(`${normalized}/health`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      return {
        ok: false,
        error: `استجاب الخادم برمز خطأ (${res.status}). تحقق من المفتاح أو حالة الخادم.`,
      };
    }

    return { ok: true, latencyMs };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'انتهت مهلة الاتصال بالخادم (8 ثوانٍ). تأكد من تشغيل خادم Colab.',
      };
    }
    return {
      ok: false,
      error: 'تعذر الوصول إلى الخادم. تحقق من الرابط وإعدادات الشبكة أو CORS.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestRemoteSts(params: {
  serverUrl: string;
  apiKey: string;
  audioBlob: Blob;
  voicePresetId: string;
}): Promise<Blob> {
  const normalized = normalizeServerUrl(params.serverUrl);
  const ext = getExtensionForMime(params.audioBlob.type || 'audio/webm');
  const formData = new FormData();
  formData.append('audio', params.audioBlob, `input.${ext}`);
  formData.append('voice_preset', params.voicePresetId);

  const headers: Record<string, string> = {};
  if (params.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${params.apiKey.trim()}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(`${normalized}/api/sts`, {
      method: 'POST',
      headers,
      body: formData,
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`فشل تحويل الصوت من الخادم (رمز ${res.status}).`);
    }

    return await res.blob();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('انتهت مهلة معالجة الصوت على الخادم. يرجى المحاولة مجدداً.');
    }
    if (err instanceof Error) throw err;
    throw new Error('حدث خطأ أثناء الاتصال بخادم تحويل الصوت.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestRemoteTts(params: {
  serverUrl: string;
  apiKey: string;
  text: string;
  voicePresetId: string;
  toneId: string;
  speed: number;
}): Promise<Blob> {
  const normalized = normalizeServerUrl(params.serverUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${params.apiKey.trim()}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(`${normalized}/api/tts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text: params.text,
        voice_preset: params.voicePresetId,
        tone: params.toneId,
        speed: params.speed,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`فشل توليد الصوت من الخادم (رمز ${res.status}).`);
    }

    return await res.blob();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('انتهت مهلة توليد الصوت على الخادم. يرجى المحاولة مجدداً.');
    }
    if (err instanceof Error) throw err;
    throw new Error('حدث خطأ أثناء الاتصال بخادم توليد الصوت.');
  } finally {
    clearTimeout(timeout);
  }
}
