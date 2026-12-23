import { pipeline, env } from '@huggingface/transformers';

type SegmentationResult = { label?: string; score?: number; mask?: { data: Uint8Array | Float32Array; width: number; height: number } };
type Segmenter = (input: string) => Promise<SegmentationResult[]>;

let segmenterPromise: Promise<Segmenter> | null = null;

async function getSegmenter(): Promise<Segmenter> {
  if (!segmenterPromise) {
    // Model weights are downloaded from the public Hugging Face Hub and cached by the browser.
    // Inference runs locally in WebAssembly/WebGPU; no image is uploaded to an application server.
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    segmenterPromise = pipeline(
      'image-segmentation',
      'Xenova/segformer-b0-finetuned-ade-512-512',
    ) as unknown as Promise<Segmenter>;
  }
  return segmenterPromise;
}

const BACKGROUND_LABELS = new Set([
  'wall', 'floor', 'ceiling', 'sky', 'tree', 'grass', 'earth', 'mountain',
  'sea', 'water', 'river', 'lake', 'field', 'sand', 'road', 'sidewalk',
  'building', 'house', 'fence', 'column', 'windowpane', 'door', 'rock',
  'plant', 'palm', 'flower', 'path', 'bridge', 'streetlight', 'skyscraper',
]);

export async function createSelectionMask(
  imageUrl: string,
  width: number,
  height: number,
  mode: 'object' | 'background',
): Promise<Uint8Array> {
  const run = await getSegmenter();
  const results = await run(imageUrl);
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('AI tidak menemukan area yang dapat diseleksi pada foto ini.');
  }

  const selected = results.filter((item) => {
    const label = (item.label ?? '').toLowerCase().trim();
    return mode === 'object'
      ? !BACKGROUND_LABELS.has(label)
      : BACKGROUND_LABELS.has(label);
  });
  if (selected.length === 0) {
    throw new Error('Model AI tidak menghasilkan area seleksi yang sesuai.');
  }

  const maskCanvas = document.createElement('canvas');
  const first = selected[0].mask;
  if (!first) throw new Error('Mask hasil AI tidak tersedia.');
  maskCanvas.width = first.width;
  maskCanvas.height = first.height;
  const ctx = maskCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas seleksi tidak tersedia.');
  const combined = new Uint8ClampedArray(first.width * first.height * 4);

  for (const item of selected) {
    const mask = item.mask;
    if (!mask || mask.width !== first.width || mask.height !== first.height) continue;
    for (let i = 0; i < mask.data.length; i++) {
      const value = mask.data[i] > 1 ? mask.data[i] : mask.data[i] * 255;
      if (value > combined[(i * 4) + 3]) combined[(i * 4) + 3] = Math.max(0, Math.min(255, value));
    }
  }
  for (let i = 0; i < first.width * first.height; i++) {
    const alpha = combined[i * 4 + 3];
    combined[i * 4] = combined[i * 4 + 1] = combined[i * 4 + 2] = 255;
    combined[i * 4 + 3] = alpha;
  }
  ctx.putImageData(new ImageData(combined, first.width, first.height), 0, 0);

  const resized = document.createElement('canvas');
  resized.width = width;
  resized.height = height;
  const resizedCtx = resized.getContext('2d', { willReadFrequently: true });
  if (!resizedCtx) throw new Error('Gagal menyesuaikan ukuran seleksi.');
  resizedCtx.drawImage(maskCanvas, 0, 0, width, height);
  const rgba = resizedCtx.getImageData(0, 0, width, height).data;
  const output = new Uint8Array(width * height);
  for (let i = 0; i < output.length; i++) output[i] = rgba[i * 4 + 3];

  // Feather jagged segmentation edges so selective adjustments blend naturally.
  const radius = 2;
  const horizontal = new Uint8Array(output.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0; let count = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const sx = Math.max(0, Math.min(width - 1, x + dx));
        sum += output[y * width + sx]; count++;
      }
      horizontal[y * width + x] = Math.round(sum / count);
    }
  }
  const feathered = new Uint8Array(output.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0; let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const sy = Math.max(0, Math.min(height - 1, y + dy));
        sum += horizontal[sy * width + x]; count++;
      }
      feathered[y * width + x] = Math.round(sum / count);
    }
  }
  return feathered;
}
