import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { getExtensionForMime, triggerBlobDownload } from '../lib/audio';
import type { AudioClip } from '../types';

export interface SaveToDeviceResult {
  method: 'capacitor-filesystem' | 'browser-download';
  filename: string;
  uri?: string;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('تعذر تحويل الملف الصوتي للحفظ.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة بيانات الملف الصوتي.'));
    reader.readAsDataURL(blob);
  });
}

export function buildClipFilename(clip: Pick<AudioClip, 'id' | 'mode' | 'mimeType'>): string {
  const ext = getExtensionForMime(clip.mimeType);
  return `sawt-dz-${clip.mode}-${clip.id.slice(0, 6)}.${ext}`;
}

/**
 * Saves an audio clip to the phone via @capacitor/filesystem on native Android/iOS,
 * falling back to standard browser <a download> on web preview.
 */
export async function saveAudioToDevice(
  clip: Pick<AudioClip, 'id' | 'mode' | 'mimeType' | 'blob'>
): Promise<SaveToDeviceResult> {
  const filename = buildClipFilename(clip);

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(clip.blob);
    const result = await Filesystem.writeFile({
      path: `SawtDZ/${filename}`,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });
    return {
      method: 'capacitor-filesystem',
      filename,
      uri: result.uri,
    };
  }

  triggerBlobDownload(clip.blob, filename);
  return {
    method: 'browser-download',
    filename,
  };
}
