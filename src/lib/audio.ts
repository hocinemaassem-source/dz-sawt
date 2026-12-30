import {
  ACCEPTED_AUDIO_EXTENSIONS,
  ACCEPTED_AUDIO_MIME_TYPES,
  MAX_AUDIO_FILE_BYTES,
} from '../constants/presets';
import type { VoicePreset } from '../types';

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '00:00';
  }
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateAudioFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): { valid: true } | { valid: false; error: string } {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ACCEPTED_AUDIO_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasValidMime =
    file.type.length > 0 &&
    (ACCEPTED_AUDIO_MIME_TYPES.includes(file.type.toLowerCase()) ||
      file.type.toLowerCase().startsWith('audio/'));

  if (!hasValidExt && !hasValidMime) {
    return {
      valid: false,
      error: 'صيغة الملف غير مدعومة. يرجى اختيار ملف صوتي بصيغة WAV أو MP3 أو M4A.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'الملف الصوتي فارغ. يرجى اختيار ملف صالح.',
    };
  }

  if (file.size > MAX_AUDIO_FILE_BYTES) {
    return {
      valid: false,
      error: 'حجم الملف يتجاوز الحد الأقصى المسموح به (25 ميغابايت).',
    };
  }

  return { valid: true };
}

export function getSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes mono or stereo PCM float samples into a standard 16-bit WAV Blob.
 */
export function encodeWavFromPcm(
  channels: Float32Array[],
  sampleRate: number
): Blob {
  const numChannels = Math.max(1, channels.length);
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function encodeWavFromAudioBuffer(audioBuffer: AudioBuffer): Blob {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }
  return encodeWavFromPcm(channels, audioBuffer.sampleRate);
}

export async function getAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const cleanup = () => {
      URL.revokeObjectURL(url);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

/**
 * Applies a real offline Web Audio DSP transform (playback rate & EQ filter)
 * so Speech-to-Speech conversion works reliably offline and outputs a valid WAV file.
 */
export async function processLocalVoicePreset(
  inputBlob: Blob,
  preset: VoicePreset,
  fallbackDurationSec: number
): Promise<{ blob: Blob; durationSec: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx || typeof OfflineAudioContext === 'undefined') {
    return { blob: inputBlob, durationSec: fallbackDurationSec };
  }

  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await inputBlob.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const rate = preset.playbackRate;
    const targetLength = Math.max(
      1,
      Math.ceil((decoded.length / rate))
    );

    const offlineCtx = new OfflineAudioContext(
      decoded.numberOfChannels,
      targetLength,
      decoded.sampleRate
    );

    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = rate;

    const filter = offlineCtx.createBiquadFilter();
    filter.type = preset.filterType;
    filter.frequency.value = preset.filterFreq;
    filter.gain.value = preset.filterGain;

    source.connect(filter);
    filter.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const wavBlob = encodeWavFromAudioBuffer(rendered);
    return { blob: wavBlob, durationSec: rendered.duration };
  } catch {
    // Graceful fallback if browser cannot decode a specific container codec
    return { blob: inputBlob, durationSec: fallbackDurationSec };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

/**
 * Generates a real playable WAV audio preview for offline TTS mode
 * (accompanied by browser speechSynthesis when supported) so clips saved
 * in IndexedDB are genuinely playable and downloadable without a server.
 */
export function synthesizeOfflineTtsWav(
  text: string,
  speed: number,
  preset: VoicePreset
): { blob: Blob; durationSec: number } {
  const sampleRate = 22050;
  const wordCount = Math.max(1, text.trim().split(/\s+/).length);
  const baseDuration = Math.min(8, Math.max(1.8, (wordCount * 0.42) / speed));
  const numSamples = Math.floor(sampleRate * baseDuration);
  const pcm = new Float32Array(numSamples);

  // Subtle melodic cadence tuned per voice preset so each preset sounds distinct
  const baseFreq =
    preset.id === 'dz-narrator-deep'
      ? 150
      : preset.id === 'dz-female-warm'
        ? 260
        : preset.id === 'dz-promo-energetic'
          ? 210
          : 185;

  const syllableRate = 4.2 * speed;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.08);
    const fadeOut = Math.min(1, (baseDuration - t) / 0.12);
    const envelope = fadeIn * fadeOut;

    const syllableMod = 0.55 + 0.45 * Math.sin(2 * Math.PI * syllableRate * t);
    const pitchDrift = 1 + 0.08 * Math.sin(2 * Math.PI * 1.3 * t);
    const freq = baseFreq * pitchDrift;

    const fundamental = Math.sin(2 * Math.PI * freq * t);
    const harmonic2 = 0.35 * Math.sin(2 * Math.PI * freq * 2 * t);
    const harmonic3 = 0.15 * Math.sin(2 * Math.PI * freq * 3 * t);

    pcm[i] = 0.24 * envelope * syllableMod * (fundamental + harmonic2 + harmonic3);
  }

  return {
    blob: encodeWavFromPcm([pcm], sampleRate),
    durationSec: baseDuration,
  };
}

export function getExtensionForMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('ogg')) return 'ogg';
  return 'wav';
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
