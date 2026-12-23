import { RawImage, pipeline } from '@huggingface/transformers';

type UpscaleScale = 2 | 4;
type ImageToImagePipeline = (image: unknown) => Promise<unknown>;

let modelPromise: Promise<ImageToImagePipeline> | null = null;

async function getUpscaler(): Promise<ImageToImagePipeline> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const createPipeline = pipeline as unknown as (
        task: string,
        model: string,
        options?: Record<string, unknown>,
      ) => Promise<ImageToImagePipeline>;
      return createPipeline('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', { dtype: 'fp32' });
    })().catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

function outputToCanvas(output: unknown): HTMLCanvasElement {
  const candidate = Array.isArray(output) ? output[0] : output;
  const record = candidate as {
    image?: unknown;
    data?: ArrayLike<number>;
    width?: number;
    height?: number;
    channels?: number;
  };
  const image = (record?.image ?? candidate) as {
    data?: ArrayLike<number>;
    width?: number;
    height?: number;
    channels?: number;
  };
  if (!image?.data || !image.width || !image.height) {
    throw new Error('Model AI tidak mengembalikan gambar yang dapat dibaca.');
  }
  const channels = image.channels ?? 3;
  const rgba = new Uint8ClampedArray(image.width * image.height * 4);
  for (let i = 0; i < image.width * image.height; i++) {
    rgba[i * 4] = Number(image.data[i * channels] ?? 0);
    rgba[i * 4 + 1] = Number(image.data[i * channels + 1] ?? image.data[i * channels] ?? 0);
    rgba[i * 4 + 2] = Number(image.data[i * channels + 2] ?? image.data[i * channels] ?? 0);
    rgba[i * 4 + 3] = channels > 3 ? Number(image.data[i * channels + 3]) : 255;
  }
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas tidak tersedia.');
  context.putImageData(new ImageData(rgba, image.width, image.height), 0, 0);
  return canvas;
}

export async function upscaleImage(sourceUrl: string, scale: UpscaleScale, onProgress?: (message: string) => void): Promise<Blob> {
  onProgress?.('Memuat model AI lokal…');
  const upscaler = await getUpscaler();
  let image = await RawImage.fromURL(sourceUrl);
  const passes = scale === 4 ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    onProgress?.(passes === 1 ? 'Meningkatkan resolusi 2×…' : `Proses AI tahap ${pass + 1} dari 2…`);
    const result = await upscaler(image);
    const canvas = outputToCanvas(result);
    const intermediate = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Gagal menyiapkan tahap upscale berikutnya.')), 'image/png'));
    const intermediateUrl = URL.createObjectURL(intermediate);
    try { image = await RawImage.fromURL(intermediateUrl); } finally { URL.revokeObjectURL(intermediateUrl); }
  }
  const finalCanvas = outputToCanvas(image);
  return new Promise((resolve, reject) => finalCanvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Gagal menyiapkan hasil gambar.'));
  }, 'image/png'));
}
