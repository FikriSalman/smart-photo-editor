type OrtTensor = { data: Float32Array; dims: number[] };
type OrtSession = {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
};
type OrtApi = {
  env?: { wasm?: { wasmPaths?: string } };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(model: ArrayBuffer, options: Record<string, unknown>): Promise<OrtSession> };
};

const MODEL_URL = 'https://huggingface.co/othytenk/lama-int4-int8/resolve/b52ebb642126086fe3da1524a3b1d7629ae4c6a9/lama_int4_int8_r4.onnx';
const ORT_SCRIPT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort.webgpu.min.js';
const MODEL_CACHE = 'smart-photo-editor-lama-v1';
let runtimePromise: Promise<OrtApi> | null = null;
let sessionPromise: Promise<OrtSession> | null = null;

function getOrt(): Promise<OrtApi> {
  if (!runtimePromise) runtimePromise = new Promise((resolve, reject) => {
    const existing = (window as unknown as { ort?: OrtApi }).ort;
    if (existing) {
      if (existing.env?.wasm) existing.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/';
      resolve(existing); return;
    }
    const script = document.createElement('script');
    script.src = ORT_SCRIPT;
    script.async = true;
    script.onload = () => {
      const api = (window as unknown as { ort?: OrtApi }).ort;
      if (api) {
        if (api.env?.wasm) api.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/';
        resolve(api);
      }
      else reject(new Error('Runtime AI inpainting tidak berhasil dimuat.'));
    };
    script.onerror = () => reject(new Error('Gagal memuat runtime AI. Periksa koneksi internet.'));
    document.head.appendChild(script);
  });
  return runtimePromise;
}

async function getModelBuffer(): Promise<ArrayBuffer> {
  if ('caches' in window) {
    const cache = await caches.open(MODEL_CACHE);
    const cached = await cache.match(MODEL_URL);
    if (cached) return cached.arrayBuffer();
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error('Model AI inpainting gagal diunduh.');
    await cache.put(MODEL_URL, response.clone());
    return response.arrayBuffer();
  }
  const response = await fetch(MODEL_URL);
  if (!response.ok) throw new Error('Model AI inpainting gagal diunduh.');
  return response.arrayBuffer();
}

async function getSession(): Promise<OrtSession> {
  if (!sessionPromise) sessionPromise = (async () => {
    const ort = await getOrt();
    const model = await getModelBuffer();
    try {
      return await ort.InferenceSession.create(model, {
        executionProviders: ['webgpu'],
        extra: { session: { disable_quant_qdq: '1' } },
      });
    } catch {
      return ort.InferenceSession.create(model, {
        executionProviders: ['wasm'],
        extra: { session: { disable_quant_qdq: '1' } },
      });
    }
  })().catch((error) => {
    sessionPromise = null;
    throw error;
  });
  return sessionPromise;
}

function cropToSquare(image: ImageData, mask: Uint8Array) {
  const width = image.width, height = image.height;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let p = 0; p < mask.length; p++) if (mask[p] > 0) {
    const x = p % width, y = Math.floor(p / width);
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  if (maxX < 0) throw new Error('Area yang akan dihapus kosong.');
  const boxW = maxX - minX + 1, boxH = maxY - minY + 1;
  const side = Math.min(width, height, Math.max(boxW, boxH) * 2.2);
  const size = Math.max(1, Math.round(side));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const sx = Math.max(0, Math.min(width - size, Math.round(cx - size / 2)));
  const sy = Math.max(0, Math.min(height - size, Math.round(cy - size / 2)));
  const sw = Math.min(size, width - sx), sh = Math.min(size, height - sy);
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas AI tidak tersedia.');
  const source = document.createElement('canvas');
  source.width = width; source.height = height;
  source.getContext('2d')?.putImageData(image, 0, 0);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, 512, 512);
  const rgb = ctx.getImageData(0, 0, 512, 512).data;
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width; maskCanvas.height = height;
  const maskRgba = new Uint8ClampedArray(mask.length * 4);
  for (let i = 0; i < mask.length; i++) maskRgba[i * 4 + 3] = mask[i];
  maskCanvas.getContext('2d')?.putImageData(new ImageData(maskRgba, width, height), 0, 0);
  const scaledMask = document.createElement('canvas');
  scaledMask.width = 512; scaledMask.height = 512;
  const maskCtx = scaledMask.getContext('2d', { willReadFrequently: true });
  if (!maskCtx) throw new Error('Mask AI tidak tersedia.');
  maskCtx.drawImage(maskCanvas, sx, sy, sw, sh, 0, 0, 512, 512);
  const maskData = maskCtx.getImageData(0, 0, 512, 512).data;
  const imageTensor = new Float32Array(3 * 512 * 512);
  const maskTensor = new Float32Array(512 * 512);
  for (let i = 0; i < 512 * 512; i++) {
    imageTensor[i] = rgb[i * 4] / 255;
    imageTensor[512 * 512 + i] = rgb[i * 4 + 1] / 255;
    imageTensor[2 * 512 * 512 + i] = rgb[i * 4 + 2] / 255;
    // LaMa expects every non-zero mask pixel to be removed.
    maskTensor[i] = maskData[i * 4 + 3] > 0 ? 1 : 0;
  }
  return { sx, sy, sw, sh, imageTensor, maskTensor };
}

/** Runs LaMa locally in the browser and replaces only the selected region. */
export async function lamaInpaintImageData(image: ImageData, mask: Uint8Array): Promise<Uint8ClampedArray> {
  if (mask.length !== image.width * image.height) throw new Error('Ukuran mask tidak sesuai foto.');
  const { sx, sy, sw, sh, imageTensor, maskTensor } = cropToSquare(image, mask);
  const ort = await getOrt();
  const session = await getSession();
  const result = await session.run({
    image: new ort.Tensor('float32', imageTensor, [1, 3, 512, 512]),
    mask: new ort.Tensor('float32', maskTensor, [1, 1, 512, 512]),
  });
  const output = result[session.outputNames[0]]?.data;
  if (!output || output.length < 3 * 512 * 512) throw new Error('Output AI inpainting tidak valid.');

  const patch = document.createElement('canvas');
  patch.width = 512; patch.height = 512;
  const patchCtx = patch.getContext('2d');
  if (!patchCtx) throw new Error('Gagal membuat hasil AI.');
  const rgba = new Uint8ClampedArray(512 * 512 * 4);
  for (let i = 0; i < 512 * 512; i++) {
    rgba[i * 4] = output[i];
    rgba[i * 4 + 1] = output[512 * 512 + i];
    rgba[i * 4 + 2] = output[2 * 512 * 512 + i];
    rgba[i * 4 + 3] = 255;
  }
  patchCtx.putImageData(new ImageData(rgba, 512, 512), 0, 0);

  const resultCanvas = document.createElement('canvas');
  resultCanvas.width = image.width; resultCanvas.height = image.height;
  const resultCtx = resultCanvas.getContext('2d', { willReadFrequently: true });
  if (!resultCtx) throw new Error('Gagal menggabungkan hasil AI.');
  resultCtx.putImageData(image, 0, 0);
  const resizedPatch = document.createElement('canvas');
  resizedPatch.width = sw; resizedPatch.height = sh;
  resizedPatch.getContext('2d')?.drawImage(patch, 0, 0, sw, sh);
  const patchPixels = resizedPatch.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, sw, sh).data;
  if (!patchPixels) throw new Error('Gagal membaca hasil AI.');
  const outputPixels = resultCtx.getImageData(0, 0, image.width, image.height).data;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const p = (sy + y) * image.width + sx + x;
    // LaMa treats every non-zero mask pixel as a hole. Copy its prediction
    // instead of blending with the original pixel, which can leave a faint
    // silhouette/ghost of the removed object along soft mask edges.
    if (mask[p] === 0) continue;
    const src = (y * sw + x) * 4, dst = p * 4;
    outputPixels[dst] = patchPixels[src];
    outputPixels[dst + 1] = patchPixels[src + 1];
    outputPixels[dst + 2] = patchPixels[src + 2];
  }
  return new Uint8ClampedArray(outputPixels);
}
