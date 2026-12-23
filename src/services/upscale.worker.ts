import { RawImage, pipeline } from '@huggingface/transformers';

type UpscaleMessage = { id: number; blob: Blob; scale: 2 | 4 };
type UpscaleResult = { data: Uint8Array; width: number; height: number; channels: number };

let modelPromise: Promise<(image: unknown) => Promise<unknown>> | null = null;

function notify(id: number, message: string) {
  workerScope.postMessage({ id, type: 'progress', message });
}

async function getModel(id: number) {
  if (!modelPromise) {
    const createPipeline = pipeline as unknown as (
      task: string,
      model: string,
      options?: Record<string, unknown>,
    ) => Promise<(image: unknown) => Promise<unknown>>;
    const device = 'gpu' in navigator ? 'webgpu' : 'wasm';
    modelPromise = createPipeline('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', {
      device,
      dtype: 'q8',
      progress_callback: (progress: { status?: string; file?: string; progress?: number }) => {
        if (progress.status === 'progress') {
          const percent = typeof progress.progress === 'number' ? ` ${Math.round(progress.progress)}%` : '';
          notify(id, `Mengunduh model AI${percent}…`);
        } else if (progress.status) {
          notify(id, 'Menyiapkan model AI lokal…');
        }
      },
    }).catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<UpscaleMessage>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async (event: MessageEvent<UpscaleMessage>) => {
  const { id, blob, scale } = event.data;
  try {
    notify(id, 'Membaca foto…');
    const model = await getModel(id);
    let image = await RawImage.fromBlob(blob);
    const passes = scale === 4 ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      notify(id, passes === 1 ? 'AI sedang meningkatkan resolusi 2×…' : `AI memproses tahap ${pass + 1} dari 2…`);
      const raw = await model(image);
      const candidate = (Array.isArray(raw) ? raw[0] : raw) as UpscaleResult | { image: UpscaleResult };
      image = (candidate as { image?: UpscaleResult }).image
        ? (candidate as { image: UpscaleResult }).image as unknown as typeof image
        : candidate as unknown as typeof image;
    }
    const result = image as unknown as UpscaleResult;
    const pixels = Uint8Array.from(result.data);
    workerScope.postMessage(
      { id, type: 'done', data: pixels.buffer, width: result.width, height: result.height, channels: result.channels ?? 3 },
      [pixels.buffer],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Proses AI Upscale gagal.';
    workerScope.postMessage({ id, type: 'error', message });
  }
};
