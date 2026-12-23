import JSZip from 'jszip';
import type {
  Adjustments,
  ExportFormat,
  ExportOptions,
  PhotoItem,
} from '../engine/types';
import { DEFAULT_ADJUSTMENTS, SUPPORTED_EXTENSIONS, SUPPORTED_MIME_TYPES } from '../engine/types';
import { applyAdjustmentsToPixels, inpaintPixels } from '../engine/imageProcessor';
import { lamaInpaintImageData } from './lamaInpaintingService';
import { workerClient } from './workerClient';

export function isSupportedImageFile(file: File): boolean {
  if (SUPPORTED_MIME_TYPES.includes(file.type.toLowerCase())) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return SUPPORTED_EXTENSIONS.includes(ext);
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat file gambar.'));
    img.src = src;
  });
}

function getScaledDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  const maxSide = Math.max(width, height);
  if (maxSide <= maxDimension) return { width, height };
  const ratio = maxDimension / maxSide;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function extractImageDataFromImage(
  img: HTMLImageElement,
  maxDimension?: number,
): ImageData {
  const target = maxDimension
    ? getScaledDimensions(img.naturalWidth, img.naturalHeight, maxDimension)
    : { width: img.naturalWidth, height: img.naturalHeight };

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');
  ctx.drawImage(img, 0, 0, target.width, target.height);
  return ctx.getImageData(0, 0, target.width, target.height);
}

export async function renderThumbnailFromSource(
  previewUrl: string,
  adjustments: Adjustments,
  maxSize = 240,
  selectionMask?: Uint8Array | null,
  maskWidth?: number,
  maskHeight?: number,
): Promise<string> {
  const img = await loadImageElement(previewUrl);
  const imgData = extractImageDataFromImage(img, maxSize);
  let scaledMask: Uint8Array | null = null;
  if (selectionMask && maskWidth && maskHeight && selectionMask.length === maskWidth * maskHeight) {
    const sourceMask = document.createElement('canvas');
    sourceMask.width = maskWidth;
    sourceMask.height = maskHeight;
    const sourceCtx = sourceMask.getContext('2d');
    if (sourceCtx) {
      const rgba = new Uint8ClampedArray(selectionMask.length * 4);
      for (let i = 0; i < selectionMask.length; i++) {
        rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255;
        rgba[i * 4 + 3] = selectionMask[i];
      }
      sourceCtx.putImageData(new ImageData(rgba, maskWidth, maskHeight), 0, 0);
      const scaled = document.createElement('canvas');
      scaled.width = imgData.width;
      scaled.height = imgData.height;
      const scaledCtx = scaled.getContext('2d', { willReadFrequently: true });
      if (scaledCtx) {
        scaledCtx.drawImage(sourceMask, 0, 0, imgData.width, imgData.height);
        const alpha = scaledCtx.getImageData(0, 0, imgData.width, imgData.height).data;
        scaledMask = new Uint8Array(imgData.width * imgData.height);
        for (let i = 0; i < scaledMask.length; i++) scaledMask[i] = alpha[i * 4 + 3];
      }
    }
  }
  const processed = applyAdjustmentsToPixels(
    imgData.data, imgData.width, imgData.height, adjustments, scaledMask,
  );
  const canvas = document.createElement('canvas');
  canvas.width = imgData.width;
  canvas.height = imgData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return previewUrl;
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(processed), imgData.width, imgData.height),
    0,
    0,
  );
  return canvas.toDataURL('image/jpeg', 0.85);
}

export async function createPhotoItemFromFile(file: File): Promise<PhotoItem> {
  const originalUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(originalUrl);
    const width = img.naturalWidth;
    const height = img.naturalHeight;

    // Preview buffer capped at 1400px for smooth real-time 60fps canvas editing
    // Original file/URL stays untouched for full-resolution export!
    const previewDims = getScaledDimensions(width, height, 1400);
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = previewDims.width;
    previewCanvas.height = previewDims.height;
    const pCtx = previewCanvas.getContext('2d', { willReadFrequently: true });
    if (!pCtx) throw new Error('Gagal membuat canvas preview.');
    pCtx.drawImage(img, 0, 0, previewDims.width, previewDims.height);
    const previewUrl = previewCanvas.toDataURL(
      file.type === 'image/png' ? 'image/png' : 'image/jpeg',
      0.92,
    );

    // Thumbnail buffer capped at 240px
    const thumbDims = getScaledDimensions(width, height, 240);
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbDims.width;
    thumbCanvas.height = thumbDims.height;
    const tCtx = thumbCanvas.getContext('2d');
    tCtx?.drawImage(img, 0, 0, thumbDims.width, thumbDims.height);
    const originalThumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.86);

    // Run real initial luminance analysis on a fast 400px copy in the Web Worker
    const analysisData = extractImageDataFromImage(img, 420);
    const analysis = await workerClient.analyzeImage(analysisData);

    const id = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    return {
      id,
      name: file.name,
      fileSize: file.size,
      mimeType: file.type || 'image/jpeg',
      width,
      height,
      originalUrl,
      previewUrl,
      previewWidth: previewDims.width,
      previewHeight: previewDims.height,
      thumbnailUrl: originalThumbnailUrl,
      originalThumbnailUrl,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      autoAdjustments: null,
      analysis,
      isAutoApplied: false,
      status: 'original',
      selectedForBatch: true,
      history: [{ ...DEFAULT_ADJUSTMENTS }],
      historyIndex: 0,
      createdAt: Date.now(),
    };
  } catch (err) {
    URL.revokeObjectURL(originalUrl);
    throw err;
  }
}

export async function renderFullResolutionBlob(
  photo: PhotoItem,
  options: ExportOptions,
): Promise<Blob> {
  const img = await loadImageElement(photo.originalUrl);
  const fullData = extractImageDataFromImage(img);
  let imageData: ImageData;
  let basePixels = new Uint8ClampedArray(fullData.data);
  if (photo.objectRemovalMask && photo.objectRemovalMask.length === photo.previewWidth * photo.previewHeight) {
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = photo.previewWidth; maskCanvas.height = photo.previewHeight;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) throw new Error('Gagal menyiapkan mask penghapusan objek.');
    const rgbaMask = new Uint8ClampedArray(photo.objectRemovalMask.length * 4);
    for (let i = 0; i < photo.objectRemovalMask.length; i++) rgbaMask[i * 4 + 3] = photo.objectRemovalMask[i];
    maskCtx.putImageData(new ImageData(rgbaMask, photo.previewWidth, photo.previewHeight), 0, 0);
    const fullMaskCanvas = document.createElement('canvas');
    fullMaskCanvas.width = photo.width; fullMaskCanvas.height = photo.height;
    const fullMaskCtx = fullMaskCanvas.getContext('2d', { willReadFrequently: true });
    if (!fullMaskCtx) throw new Error('Gagal memperbesar mask penghapusan objek.');
    fullMaskCtx.drawImage(maskCanvas, 0, 0, photo.width, photo.height);
    const alpha = fullMaskCtx.getImageData(0, 0, photo.width, photo.height).data;
    const fullMask = new Uint8Array(photo.width * photo.height);
    for (let i = 0; i < fullMask.length; i++) fullMask[i] = alpha[i * 4 + 3];
    try {
      basePixels = new Uint8ClampedArray(await lamaInpaintImageData(fullData, fullMask));
    } catch {
      // Keep export available on browsers without a compatible WebGPU/WASM runtime.
      basePixels = new Uint8ClampedArray(inpaintPixels(fullData.data, photo.width, photo.height, fullMask, 48));
    }
  }
  if (photo.selectionMask && photo.selectionMask.length === photo.previewWidth * photo.previewHeight) {
    // Resize the preview-resolution AI mask to the original export dimensions.
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = photo.previewWidth;
    maskCanvas.height = photo.previewHeight;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) throw new Error('Gagal menyiapkan mask seleksi untuk export.');
    const maskPixels = new Uint8ClampedArray(photo.selectionMask.length * 4);
    for (let i = 0; i < photo.selectionMask.length; i++) {
      maskPixels[i * 4] = maskPixels[i * 4 + 1] = maskPixels[i * 4 + 2] = 255;
      maskPixels[i * 4 + 3] = photo.selectionMask[i];
    }
    maskCtx.putImageData(new ImageData(maskPixels, photo.previewWidth, photo.previewHeight), 0, 0);
    const fullMaskCanvas = document.createElement('canvas');
    fullMaskCanvas.width = photo.width;
    fullMaskCanvas.height = photo.height;
    const fullMaskCtx = fullMaskCanvas.getContext('2d', { willReadFrequently: true });
    if (!fullMaskCtx) throw new Error('Gagal memperbesar mask seleksi.');
    fullMaskCtx.drawImage(maskCanvas, 0, 0, photo.width, photo.height);
    const rgba = fullMaskCtx.getImageData(0, 0, photo.width, photo.height).data;
    const fullMask = new Uint8Array(photo.width * photo.height);
    for (let i = 0; i < fullMask.length; i++) fullMask[i] = rgba[i * 4 + 3];
    const processed = applyAdjustmentsToPixels(basePixels, fullData.width, fullData.height, photo.adjustments, fullMask);
    const safePixels = new Uint8ClampedArray(processed.length);
    safePixels.set(processed);
    imageData = new ImageData(safePixels, photo.width, photo.height);
  } else {
    const result = await workerClient.processImage(new ImageData(new Uint8ClampedArray(basePixels), photo.width, photo.height), photo.adjustments, false);
    imageData = result.imageData;
  }

  const canvas = document.createElement('canvas');
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context gagal dibuat untuk export.');

  // For JPEG, fill white background behind transparent PNGs
  if (options.format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.putImageData(imageData, 0, 0);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal menghasilkan file export.'));
      },
      options.format,
      options.format === 'image/png' ? undefined : options.quality,
    );
  });
}

export function getExtensionForFormat(format: ExportFormat): string {
  switch (format) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}

export function getExportFileName(
  originalName: string,
  format: ExportFormat,
  prefix = 'edited_',
): string {
  const baseName = originalName.replace(/\.[^/.]+$/, '');
  const safeBase = baseName.trim().replace(/[^\w\- ]+/g, '_') || 'photo';
  const ext = getExtensionForFormat(format);
  return `${prefix}${safeBase}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportSinglePhoto(
  photo: PhotoItem,
  options: ExportOptions,
): Promise<{ filename: string; size: number }> {
  const blob = await renderFullResolutionBlob(photo, options);
  const filename = getExportFileName(
    photo.name,
    options.format,
    options.filePrefix ?? 'smart_edit_',
  );
  triggerBlobDownload(blob, filename);
  return { filename, size: blob.size };
}

export async function exportBatchAsZip(
  photos: PhotoItem[],
  options: ExportOptions,
  onProgress?: (current: number, total: number, currentName: string) => void,
): Promise<{ filename: string; size: number; count: number }> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    onProgress?.(i, photos.length, photo.name);
    const blob = await renderFullResolutionBlob(photo, options);
    let fname = getExportFileName(
      photo.name,
      options.format,
      options.filePrefix ?? 'smart_edit_',
    );

    // Prevent filename collisions inside the ZIP
    if (usedNames.has(fname)) {
      const dot = fname.lastIndexOf('.');
      const base = dot >= 0 ? fname.slice(0, dot) : fname;
      const ext = dot >= 0 ? fname.slice(dot) : '';
      let suffix = 2;
      while (usedNames.has(`${base}_${suffix}${ext}`)) suffix++;
      fname = `${base}_${suffix}${ext}`;
    }
    usedNames.add(fname);

    zip.file(fname, blob);
    onProgress?.(i + 1, photos.length, photo.name);
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 5 },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const zipFilename = `smart-photo-editor-batch-${photos.length}photos-${stamp}.zip`;
  triggerBlobDownload(zipBlob, zipFilename);

  return { filename: zipFilename, size: zipBlob.size, count: photos.length };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const SAMPLES_BASE = `${import.meta.env.BASE_URL}samples/`;

export const SAMPLE_PHOTOS = [
  {
    url: `${SAMPLES_BASE}cafe-dusk.jpg`,
    name: 'kafe-senja-gelap.jpg',
    label: 'Kafe Senja (Gelap)',
  },
  {
    url: `${SAMPLES_BASE}beach-bright.jpg`,
    name: 'pantai-siang-terang.jpg',
    label: 'Pantai Siang (Terang)',
  },
  {
    url: `${SAMPLES_BASE}mountain-mist.jpg`,
    name: 'lembah-kabut-flat.jpg',
    label: 'Lembah Kabut (Flat)',
  },
  {
    url: `${SAMPLES_BASE}kyoto-night.jpg`,
    name: 'jalan-malam-kyoto.jpg',
    label: 'Malam Kyoto (Sangat Gelap)',
  },
];

export async function loadSamplePhotos(existingCount: number, maxPhotos: number): Promise<File[]> {
  const remaining = Math.max(0, maxPhotos - existingCount);
  const toLoad = SAMPLE_PHOTOS.slice(0, remaining);
  const files: File[] = [];

  for (const sample of toLoad) {
    const res = await fetch(sample.url);
    if (!res.ok) continue;
    const blob = await res.blob();
    files.push(new File([blob], sample.name, { type: blob.type || 'image/jpeg' }));
  }
  return files;
}
