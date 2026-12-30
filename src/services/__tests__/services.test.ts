import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyNaturalPauses,
  buildGeminiStylePrompt,
  detectCloudVendor,
  generateCloudTTS,
  preprocessDarjaText,
  testCloudConnection,
} from '../cloudApi';
import {
  generateColabSTS,
  generateColabTTS,
  normalizeColabBaseUrl,
  testColabConnection,
} from '../colabApi';
import { buildClipFilename } from '../fileSaver';
import { computeFreeTtsPitch } from '../freeTts';

describe('Darja text pre-processor & Cloud TTS helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cleans noisy symbols, tatweel, and adds natural pause commas before Darja connectors', () => {
    const input = '***واش راكمـــ خاوتي!!!   بصح اليوم كاين عرض هايل مبعد تشوفو***';
    const output = preprocessDarjaText(input);
    expect(output).not.toContain('*');
    expect(output).not.toContain('ـــ');
    expect(output).not.toContain('!!!');
    expect(output).toContain('، مبعد');
    expect(output.endsWith('.')).toBe(true);
  });

  it('detects Google (AQ. and AIza) vs OpenAI cloud vendors from API key prefix', () => {
    expect(detectCloudVendor('AQ.Ab8RN6TestKey123')).toBe('gemini');
    expect(detectCloudVendor('AIzaSyTestKey123')).toBe('gemini');
    expect(detectCloudVendor('sk-proj-test123')).toBe('openai');
  });

  it('sends Google AQ. API key via x-goog-api-key header in testCloudConnection', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ models: [] }), { status: 200 })
      );

    const res = await testCloudConnection('AQ.Ab8RN6TestKey123');
    expect(res.ok).toBe(true);
    expect(res.vendor).toBe('gemini');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models'
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('AQ.Ab8RN6TestKey123');
  });

  it('calls gemini-2.5-flash-preview-tts with x-goog-api-key and decodes PCM L16 to WAV', async () => {
    const pcmBytes = new Uint8Array([0, 0, 127, 64, 0, 0, 127, 64]);
    const b64 = btoa(String.fromCharCode(...pcmBytes));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/L16;rate=24000',
                      data: b64,
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const blob = await generateCloudTTS({
      apiKey: 'AQ.Ab8RN6TestKey123',
      text: 'سلام خاوتي',
      voice: 'dz-narrator-deep',
      speed: 1.0,
    });

    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + pcmBytes.length);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('gemini-2.5-flash-preview-tts:generateContent');
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('AQ.Ab8RN6TestKey123');
  });

  it('surfaces clear Arabic quota error on Gemini 429 response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 429 })
    );

    await expect(
      generateCloudTTS({
        apiKey: 'AQ.Ab8RN6TestKey123',
        text: 'مرحبا',
        voice: 'dz-narrator-deep',
        speed: 1.0,
      })
    ).rejects.toThrow('429');
  });

  it('rejects empty cloud API key with clear Arabic error', async () => {
    await expect(
      generateCloudTTS({
        apiKey: '   ',
        text: 'مرحبا',
        voice: 'dz-narrator-deep',
        speed: 1,
      })
    ).rejects.toThrow('مفتاح Cloud API');
  });
});

describe('Colab VoiceStudio API connector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes trailing slashes from Colab URLs', () => {
    expect(normalizeColabBaseUrl('https://demo.trycloudflare.com/// ')).toBe(
      'https://demo.trycloudflare.com'
    );
  });

  it('falls back from /health (404) to /v1/models (200) in testColabConnection', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [] }), { status: 200 })
      );

    const res = await testColabConnection('https://demo.trycloudflare.com/');
    expect(res.ok).toBe(true);
    expect(res.endpoint).toBe('/v1/models');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://demo.trycloudflare.com/health'
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://demo.trycloudflare.com/v1/models'
    );
  });

  it('returns clear Arabic error when Colab server is offline/unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    );

    const res = await testColabConnection('https://offline.trycloudflare.com');
    expect(res.ok).toBe(false);
    expect(res.messageAr).toContain('تعذر الوصول');
  });

  it('posts OpenAI-compatible payload to /v1/audio/speech in generateColabTTS', async () => {
    const audioBytes = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(audioBytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        })
      );

    const blob = await generateColabTTS({
      baseUrl: 'https://demo.gradio.live',
      text: 'سلام خاوتي',
      voice: 'dz-narrator-deep',
      speed: 1.1,
    });

    expect(blob.size).toBe(8);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://demo.gradio.live/v1/audio/speech'
    );
  });

  it('sends FormData to Colab STS endpoint and returns audio Blob', async () => {
    const outBytes = new Uint8Array([1, 2, 3, 4, 5]);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(outBytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        })
      );

    const inputBlob = new Blob([new Uint8Array([9, 8, 7])], {
      type: 'audio/webm',
    });
    const result = await generateColabSTS({
      baseUrl: 'https://demo.trycloudflare.com',
      audioBlob: inputBlob,
      targetVoice: 'dz-promo-energetic',
    });

    expect(result.size).toBe(5);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://demo.trycloudflare.com/v1/audio/conversions'
    );
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBeInstanceOf(FormData);
  });
});

describe('fileSaver helpers', () => {
  it('builds MIME-accurate filenames for device saving', () => {
    expect(
      buildClipFilename({
        id: 'abcdef123456',
        mode: 'tts',
        mimeType: 'audio/wav',
      })
    ).toBe('sawt-dz-tts-abcdef.wav');

    expect(
      buildClipFilename({
        id: '9876543210',
        mode: 'sts',
        mimeType: 'audio/webm;codecs=opus',
      })
    ).toBe('sawt-dz-sts-987654.webm');
  });
});

describe('Pro Voice Controls wiring', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('inserts natural micro-pauses around Arabic commas', () => {
    const out = applyNaturalPauses('سلام خاوتي، اليوم عندنا عرض هايل.');
    expect(out).toContain('، ... ');
  });

  it('injects style, rate, pitch, Darija phrasing, and pauses into Gemini prompt', () => {
    const prompt = buildGeminiStylePrompt('مرحبا بيكم، خاوتي', {
      rate: 1.15,
      pitchPercent: 6,
      emotionStyle: 'promo-energetic',
      naturalPauses: true,
      studioWarmth: true,
    });
    expect(prompt).toContain('Algerian Darija');
    expect(prompt).toContain('1.15x');
    expect(prompt).toContain('+6%');
    expect(prompt).toContain('commercial announcer');
    expect(prompt).toContain('، ... ');
  });

  it('passes rate and temperature to Colab TTS JSON body', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'audio/wav' },
      })
    );

    await generateColabTTS({
      baseUrl: 'https://demo.trycloudflare.com',
      text: 'سلام',
      voice: 'dz-narrator-deep',
      speed: 0.9,
      rate: 0.9,
      temperature: 0.78,
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.speed).toBe(0.9);
    expect(body.rate).toBe(0.9);
    expect(body.temperature).toBe(0.78);
  });

  it('maps pitchPercent (-20% to +20%) to Free Device TTS pitch multiplier while preserving preset base pitch', () => {
    expect(computeFreeTtsPitch(-20)).toBe(0.8);
    expect(computeFreeTtsPitch(0)).toBe(1);
    expect(computeFreeTtsPitch(20)).toBe(1.2);
    expect(computeFreeTtsPitch(0, 'dz-narrator-deep')).toBe(0.88);
    expect(computeFreeTtsPitch(0, 'dz-female-warm')).toBe(1.12);
    expect(computeFreeTtsPitch(10, 'dz-narrator-deep')).toBe(0.97);
  });
});
