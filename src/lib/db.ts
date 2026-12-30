import type { AudioClip } from '../types';

const DB_NAME = 'sawt-dz-db';
const DB_VERSION = 1;
const CLIPS_STORE = 'clips';
const SETTINGS_STORE = 'settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('المتصفح لا يدعم التخزين المحلي IndexedDB'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CLIPS_STORE)) {
        const store = db.createObjectStore(CLIPS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
  });
}

export async function listClips(): Promise<AudioClip[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readonly');
    const store = tx.objectStore(CLIPS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const clips = (request.result as AudioClip[]).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      resolve(clips);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error('تعذر قراءة المقاطع المحفوظة'));
    };
    tx.oncomplete = () => db.close();
  });
}

export async function saveClip(clip: AudioClip): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    store.put(clip);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('تعذر حفظ المقطع الصوتي في المكتبة'));
    };
  });
}

export async function deleteClip(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    store.delete(id);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('تعذر حذف المقطع الصوتي'));
    };
  });
}
