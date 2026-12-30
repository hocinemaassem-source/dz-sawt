import { describe, expect, it } from 'vitest';
import { VOICE_PRESETS } from '../../constants/presets';
import {
  encodeWavFromPcm,
  formatDuration,
  formatFileSize,
  synthesizeOfflineTtsWav,
  validateAudioFile,
} from '../audio';
import { isValidHttpUrl, normalizeServerUrl } from '../api';

describe('audio utilities', () => {
  it('formats durations as MM:SS safely', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(5.9)).toBe('00:05');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(-3)).toBe('00:00');
    expect(formatDuration(Number.NaN)).toBe('00:00');
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(500)).toBe('500 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB');
  });

  it('validates supported and unsupported audio files', () => {
    expect(
      validateAudioFile({ name: 'voice.wav', type: 'audio/wav', size: 1024 })
    ).toEqual({ valid: true });

    expect(
      validateAudioFile({ name: 'clip.m4a', type: 'audio/mp4', size: 4096 })
    ).toEqual({ valid: true });

    const badExt = validateAudioFile({
      name: 'notes.txt',
      type: 'text/plain',
      size: 100,
    });
    expect(badExt.valid).toBe(false);

    const unknownEmptyMime = validateAudioFile({
      name: 'payload.bin',
      type: '',
      size: 512,
    });
    expect(unknownEmptyMime.valid).toBe(false);

    const empty = validateAudioFile({
      name: 'empty.mp3',
      type: 'audio/mpeg',
      size: 0,
    });
    expect(empty.valid).toBe(false);
  });

  it('encodes valid RIFF WAVE headers for 16-bit PCM', async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const wav = encodeWavFromPcm([samples], 16000);
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + samples.length * 2);

    const bytes = new Uint8Array(await wav.arrayBuffer());
    const header = String.fromCharCode(...bytes.slice(0, 4));
    const waveTag = String.fromCharCode(...bytes.slice(8, 12));
    expect(header).toBe('RIFF');
    expect(waveTag).toBe('WAVE');
  });

  it('synthesizes non-empty playable WAV for offline TTS', () => {
    const result = synthesizeOfflineTtsWav(
      'واش راكم خاوتي؟ مرحبا بيكم في صوت ديزاد',
      1.0,
      VOICE_PRESETS[0]
    );
    expect(result.blob.type).toBe('audio/wav');
    expect(result.blob.size).toBeGreaterThan(44);
    expect(result.durationSec).toBeGreaterThan(1);
  });
});

describe('api helpers', () => {
  it('normalizes trailing slashes and validates http/https URLs', () => {
    expect(normalizeServerUrl('  https://example.ngrok-free.app/// ')).toBe(
      'https://example.ngrok-free.app'
    );
    expect(isValidHttpUrl('https://example.com')).toBe(true);
    expect(isValidHttpUrl('http://localhost:8000')).toBe(true);
    expect(isValidHttpUrl('ftp://example.com')).toBe(false);
    expect(isValidHttpUrl('not-a-url')).toBe(false);
  });
});
