export const MAX_PHOTOS = 10;

export const SUPPORTED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

export interface Adjustments {
  brightness: number; // -100 to +100
  contrast: number; // -100 to +100
  saturation: number; // -100 to +100
  exposure: number; // -100 to +100
  highlights: number; // -100 to +100
  shadows: number; // -100 to +100
  temperature: number; // -100 to +100
  sharpness: number; // 0 to +100
  vibrance: number; // -100 to +100
  clarity: number; // 0 to +100
  noiseReduction: number; // 0 to +100
  hue: number; // -180 to +180 degrees
  tint: number; // -100 to +100 green-magenta
  shadowTint: number; // -100 to +100 cool-warm
  midtoneTint: number; // -100 to +100 cool-warm
  highlightTint: number; // -100 to +100 cool-warm
}

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  sharpness: 0,
  vibrance: 0,
  clarity: 0,
  noiseReduction: 0,
  hue: 0,
  tint: 0,
  shadowTint: 0,
  midtoneTint: 0,
  highlightTint: 0,
};

export type AdjustmentKey = keyof Adjustments;

export type LightingCondition =
  | 'very_dark'
  | 'dark'
  | 'balanced'
  | 'bright'
  | 'very_bright';

export interface AutoAnalysis {
  meanLuminance: number; // 0-255
  medianLuminance: number; // 0-255
  p05: number; // 5th percentile luminance
  p95: number; // 95th percentile luminance
  dynamicRange: number; // p95 - p05
  darkRatio: number; // fraction of pixels < 40
  brightRatio: number; // fraction of pixels > 218
  condition: LightingCondition;
  conditionLabel: string;
  description: string;
  suggestedAdjustments: Adjustments;
  estimatedMeanAfter: number; // 0-255
  histogram: number[]; // 256 bins normalized 0..1
  rgbHistogram: {
    r: number[];
    g: number[];
    b: number[];
  };
}

export type PhotoStatus = 'original' | 'auto' | 'edited' | 'processing' | 'error';

export type NavSection =
  | 'upload'
  | 'photos'
  | 'batch'
  | 'auto'
  | 'editor'
  | 'export'
  | 'upscale'
  | 'history'
  | 'layers';

export type ExportFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ExportOptions {
  format: ExportFormat;
  quality: number; // 0.1 to 1.0
  filePrefix?: string;
}

export interface PhotoItem {
  id: string;
  name: string;
  fileSize: number;
  mimeType: string;
  width: number;
  height: number;
  originalUrl: string; // Object URL of untouched original
  previewUrl: string; // Downscaled original data URL for fast editing
  previewWidth: number;
  previewHeight: number;
  thumbnailUrl: string; // Live edited thumbnail data URL
  originalThumbnailUrl: string; // Untouched thumbnail for comparison/reset
  adjustments: Adjustments;
  /** 8-bit selection mask at preview resolution (0 = untouched, 255 = selected). */
  selectionMask?: Uint8Array | null;
  selectionMode?: 'object' | 'background' | null;
  /** Mask of pixels to remove and locally inpaint (0 = keep, 255 = remove). */
  objectRemovalMask?: Uint8Array | null;
  objectRemovalQuality?: 'lama' | 'fallback' | null;
  objectRemovalHistory?: (Uint8Array | null)[];
  objectRemovalHistoryIndex?: number;
  /** Per-photo undo/redo snapshots for AI selection and brush edits. */
  selectionHistory?: (Uint8Array | null)[];
  selectionHistoryIndex?: number;
  autoAdjustments: Adjustments | null;
  analysis: AutoAnalysis | null;
  isAutoApplied: boolean;
  status: PhotoStatus;
  statusMessage?: string;
  selectedForBatch: boolean;
  history: Adjustments[];
  historyIndex: number;
  createdAt: number;
}

export interface BatchProgress {
  active: boolean;
  label: string;
  current: number;
  total: number;
}

export interface SliderMeta {
  key: AdjustmentKey;
  label: string;
  min: number;
  max: number;
  step: number;
  group: 'light' | 'color' | 'detail';
  description: string;
  trackType: 'neutral' | 'temperature' | 'saturation' | 'vibrance';
}

export const SLIDER_DEFINITIONS: SliderMeta[] = [
  {
    key: 'brightness',
    label: 'Brightness',
    min: -100,
    max: 100,
    step: 1,
    group: 'light',
    description: 'Mengatur tingkat kecerahan keseluruhan foto secara natural.',
    trackType: 'neutral',
  },
  {
    key: 'exposure',
    label: 'Exposure',
    min: -100,
    max: 100,
    step: 1,
    group: 'light',
    description: 'Mengatur pencahayaan ala EV stop dengan proteksi highlight.',
    trackType: 'neutral',
  },
  {
    key: 'contrast',
    label: 'Contrast',
    min: -100,
    max: 100,
    step: 1,
    group: 'light',
    description: 'Mengatur pemisahan area terang dan gelap.',
    trackType: 'neutral',
  },
  {
    key: 'highlights',
    label: 'Highlights',
    min: -100,
    max: 100,
    step: 1,
    group: 'light',
    description: 'Memulihkan detail pada bagian foto yang sangat terang.',
    trackType: 'neutral',
  },
  {
    key: 'shadows',
    label: 'Shadows',
    min: -100,
    max: 100,
    step: 1,
    group: 'light',
    description: 'Mengangkat detail pada area bayangan gelap.',
    trackType: 'neutral',
  },
  {
    key: 'saturation',
    label: 'Saturation',
    min: -100,
    max: 100,
    step: 1,
    group: 'color',
    description: 'Mengatur intensitas seluruh warna secara merata.',
    trackType: 'saturation',
  },
  {
    key: 'vibrance',
    label: 'Vibrance',
    min: -100,
    max: 100,
    step: 1,
    group: 'color',
    description: 'Meningkatkan warna redup secara selektif tanpa berlebihan.',
    trackType: 'vibrance',
  },
  {
    key: 'temperature',
    label: 'Temperature',
    min: -100,
    max: 100,
    step: 1,
    group: 'color',
    description: 'Menggeser nuansa warna dari sejuk (biru) ke hangat (kuning).',
    trackType: 'temperature',
  },
  {
    key: 'clarity',
    label: 'Clarity',
    min: 0,
    max: 100,
    step: 1,
    group: 'detail',
    description: 'Meningkatkan kontras lokal pada tekstur dan detail menengah.',
    trackType: 'neutral',
  },
  {
    key: 'noiseReduction',
    label: 'Noise Reduction',
    min: 0,
    max: 100,
    step: 1,
    group: 'detail',
    description: 'Mengurangi bintik/noise dengan penghalusan lokal yang terkontrol.',
    trackType: 'neutral',
  },
  {
    key: 'sharpness',
    label: 'Sharpness',
    min: 0,
    max: 100,
    step: 1,
    group: 'detail',
    description: 'Menajamkan detail tepi dan tekstur gambar.',
    trackType: 'neutral',
  },
  { key: 'hue', label: 'Hue', min: -180, max: 180, step: 1, group: 'color', description: 'Memutar rona warna seluruh foto.', trackType: 'neutral' },
  { key: 'tint', label: 'Tint', min: -100, max: 100, step: 1, group: 'color', description: 'Menggeser keseimbangan warna hijau ke magenta.', trackType: 'neutral' },
  { key: 'shadowTint', label: 'Shadows Color', min: -100, max: 100, step: 1, group: 'color', description: 'Memberi nuansa dingin atau hangat pada area gelap.', trackType: 'temperature' },
  { key: 'midtoneTint', label: 'Midtones Color', min: -100, max: 100, step: 1, group: 'color', description: 'Mengatur nuansa warna pada area midtone.', trackType: 'temperature' },
  { key: 'highlightTint', label: 'Highlights Color', min: -100, max: 100, step: 1, group: 'color', description: 'Memberi nuansa dingin atau hangat pada area terang.', trackType: 'temperature' },
];

export function areAdjustmentsEqual(a: Adjustments, b: Adjustments): boolean {
  return (
    a.brightness === b.brightness &&
    a.contrast === b.contrast &&
    a.saturation === b.saturation &&
    a.exposure === b.exposure &&
    a.highlights === b.highlights &&
    a.shadows === b.shadows &&
    a.temperature === b.temperature &&
    a.sharpness === b.sharpness &&
    a.vibrance === b.vibrance &&
    a.clarity === b.clarity &&
    a.noiseReduction === b.noiseReduction &&
    a.hue === b.hue &&
    a.tint === b.tint &&
    a.shadowTint === b.shadowTint &&
    a.midtoneTint === b.midtoneTint &&
    a.highlightTint === b.highlightTint
  );
}

export function isDefaultAdjustments(adj: Adjustments): boolean {
  return areAdjustmentsEqual(adj, DEFAULT_ADJUSTMENTS);
}

export function cloneAdjustments(adj: Adjustments): Adjustments {
  return { ...adj };
}
