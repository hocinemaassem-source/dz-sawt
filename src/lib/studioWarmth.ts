import { encodeWavFromAudioBuffer } from './audio';

/**
 * Applies a lightweight, Android WebView-safe Web Audio API "Studio Warmth" chain:
 * 1. Low-shelf warmth EQ (+3 dB @ 180 Hz)
 * 2. Soft high-frequency de-harshing (-2.5 dB @ 6.5 kHz)
 * 3. Gentle DynamicsCompressor (-18 dB threshold, 3:1 ratio)
 *
 * Uses OfflineAudioContext so playback never suffers from WebView MediaElementAudioSource
 * restrictions and the polished audio is also preserved in IndexedDB & phone exports.
 * Falls back cleanly to the original Blob if Web Audio decoding is unavailable.
 */
export async function applyStudioWarmthToBlob(inputBlob: Blob): Promise<Blob> {
  if (typeof window === 'undefined') return inputBlob;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx || typeof OfflineAudioContext === 'undefined') {
    return inputBlob;
  }

  const decodeCtx = new AudioCtx();
  try {
    const arrayBuffer = await inputBlob.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));

    const offlineCtx = new OfflineAudioContext(
      decoded.numberOfChannels,
      decoded.length,
      decoded.sampleRate
    );

    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;

    // 1. Subtle low-shelf warmth EQ
    const lowShelf = offlineCtx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 180;
    lowShelf.gain.value = 3.0;

    // 2. Soft high-frequency de-harshing (tames sibilance)
    const highShelf = offlineCtx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 6500;
    highShelf.gain.value = -2.5;

    // 3. Gentle broadcast dynamics compressor
    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.2;

    source.connect(lowShelf);
    lowShelf.connect(highShelf);
    highShelf.connect(compressor);
    compressor.connect(offlineCtx.destination);

    source.start(0);
    const rendered = await offlineCtx.startRendering();
    return encodeWavFromAudioBuffer(rendered);
  } catch {
    // Graceful fallback if WebView cannot decode a specific container format
    return inputBlob;
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}
