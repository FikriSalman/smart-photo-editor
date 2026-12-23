import { DEFAULT_ADJUSTMENTS, type PhotoItem } from '../engine/types';

const DB_NAME = 'smart-photo-editor-local';
const STORE_NAME = 'projects';
const PROJECT_KEY = 'active-session';

interface StoredPhoto {
  photo: Omit<PhotoItem, 'originalUrl'>;
  originalBlob: Blob;
}
interface StoredProject {
  photos: StoredPhoto[];
  activePhotoId: string | null;
  savedAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Browser ini tidak mendukung penyimpanan lokal IndexedDB.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka penyimpanan lokal.'));
  });
}

export async function saveLocalProject(photos: PhotoItem[], activePhotoId: string | null): Promise<void> {
  const db = await openDatabase();
  try {
    const storedPhotos: StoredPhoto[] = await Promise.all(photos.map(async (photo) => {
      const response = await fetch(photo.originalUrl);
      if (!response.ok) throw new Error(`Tidak dapat menyimpan file asli ${photo.name}.`);
      const originalBlob = await response.blob();
      const safePhoto = Object.fromEntries(
        Object.entries(photo).filter(([key]) => key !== 'originalUrl'),
      ) as Omit<PhotoItem, 'originalUrl'>;
      return { photo: safePhoto, originalBlob };
    }));
    const project: StoredProject = { photos: storedPhotos, activePhotoId, savedAt: Date.now() };
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(project, PROJECT_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Gagal menyimpan proyek.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Penyimpanan proyek dibatalkan.'));
    });
  } finally {
    db.close();
  }
}

export async function loadLocalProject(): Promise<{ photos: PhotoItem[]; activePhotoId: string | null; savedAt: number } | null> {
  const db = await openDatabase();
  try {
    const project = await new Promise<StoredProject | undefined>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(PROJECT_KEY);
      request.onsuccess = () => resolve(request.result as StoredProject | undefined);
      request.onerror = () => reject(request.error ?? new Error('Gagal membaca proyek tersimpan.'));
    });
    if (!project?.photos?.length) return null;
    const photos = project.photos.map(({ photo, originalBlob }) => {
      const adjustments = { ...DEFAULT_ADJUSTMENTS, ...photo.adjustments };
      const history = (photo.history ?? [adjustments]).map((item) => ({ ...DEFAULT_ADJUSTMENTS, ...item }));
      const autoAdjustments = photo.autoAdjustments
        ? { ...DEFAULT_ADJUSTMENTS, ...photo.autoAdjustments }
        : null;
      const analysis = photo.analysis
        ? { ...photo.analysis, suggestedAdjustments: { ...DEFAULT_ADJUSTMENTS, ...photo.analysis.suggestedAdjustments } }
        : null;
      return {
        ...photo,
        adjustments,
        history,
        autoAdjustments,
        analysis,
        originalUrl: URL.createObjectURL(originalBlob),
      };
    }) as PhotoItem[];
    return { photos, activePhotoId: project.activePhotoId, savedAt: project.savedAt };
  } finally {
    db.close();
  }
}

export async function clearLocalProject(): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(PROJECT_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Gagal menghapus proyek lokal.'));
    });
  } finally {
    db.close();
  }
}
