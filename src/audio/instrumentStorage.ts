/**
 * Browser IndexedDB persistence for imported custom instruments (.sf2, .sfz, .wav).
 * Unlike localStorage (~5MB text limit), IndexedDB stores binary ArrayBuffers/Blobs
 * directly so large SoundFonts survive page reloads cleanly.
 */

export interface StoredSf2Record {
  id: string; // bankId, e.g. "sf2_m4abc12"
  kind: 'sf2';
  fileName: string;
  buffer: ArrayBuffer;
  loadedPresetIndices: number[];
  savedAt: number;
}

export interface StoredSfzRecord {
  id: `custom:${string}`;
  kind: 'sfz';
  fileName: string;
  buffer: ArrayBuffer;
  savedAt: number;
}

export interface StoredWavRecord {
  id: `custom:${string}`;
  kind: 'wav';
  fileName: string;
  rootMidi: number;
  blob: Blob;
  savedAt: number;
}

export type StoredInstrumentRecord = StoredSf2Record | StoredSfzRecord | StoredWavRecord;

const IS_BETA =
  typeof window !== 'undefined' && window.location.pathname.includes('/beta/');
const DB_NAME = IS_BETA ? 'theory_daw_instruments_v1_beta' : 'theory_daw_instruments_v1';
const DB_VERSION = 1;
const STORE_NAME = 'instruments';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function saveStoredInstrumentRecord(record: StoredInstrumentRecord): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function updateStoredSf2PresetIndices(
  bankId: string,
  loadedPresetIndices: number[],
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(bankId);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredSf2Record | undefined;
        if (existing && existing.kind === 'sf2') {
          const merged = Array.from(new Set([...(existing.loadedPresetIndices ?? []), ...loadedPresetIndices]));
          store.put({ ...existing, loadedPresetIndices: merged });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAllStoredInstrumentRecords(): Promise<StoredInstrumentRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise<StoredInstrumentRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredInstrumentRecord[]) ?? [];
        list.sort((a, b) => (a.savedAt ?? 0) - (b.savedAt ?? 0));
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteStoredInstrumentRecord(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
