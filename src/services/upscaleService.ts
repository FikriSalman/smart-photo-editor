type UpscaleScale = 2 | 4;

interface WorkerResponse {
  id: number;
  type: 'progress' | 'done' | 'error';
  message?: string;
  data?: ArrayBuffer;
  width?: number;
  height?: number;
  channels?: number;
}

let requestId = 0;

function makePng(data: Uint8Array, width: number, height: number, channels: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Canvas tidak tersedia di browser ini.'));

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const offset = i * channels;
    rgba[i * 4] = data[offset] ?? 0;
    rgba[i * 4 + 1] = data[offset + 1] ?? data[offset] ?? 0;
    rgba[i * 4 + 2] = data[offset + 2] ?? data[offset] ?? 0;
    rgba[i * 4 + 3] = channels > 3 ? data[offset + 3] ?? 255 : 255;
  }
  context.putImageData(new ImageData(rgba, width, height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Gagal menyiapkan hasil PNG.')), 'image/png');
  });
}

export async function upscaleImage(
  sourceUrl: string,
  scale: UpscaleScale,
  onProgress?: (message: string) => void,
): Promise<Blob> {
  if (typeof Worker === 'undefined') {
    throw new Error('Browser ini belum mendukung Web Worker. Coba gunakan Chrome atau Edge versi terbaru.');
  }

  onProgress?.('Menyiapkan pemrosesan AI di latar belakang…');
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error('Foto sumber tidak dapat dibaca. Silakan unggah ulang foto.');
  const blob = await response.blob();

  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const worker = new Worker(new URL('./upscale.worker.ts', import.meta.url), { type: 'module' });
    let settled = false;

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback();
    };

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const result = event.data;
      if (result.id !== id) return;
      if (result.type === 'progress') {
        onProgress?.(result.message ?? 'AI sedang memproses foto…');
      } else if (result.type === 'error') {
        finish(() => reject(new Error(result.message ?? 'AI Upscale gagal. Coba foto dengan resolusi lebih kecil.')));
      } else if (result.type === 'done' && result.data && result.width && result.height) {
        onProgress?.('Menyusun hasil gambar…');
        finish(() => {
          makePng(new Uint8Array(result.data!), result.width!, result.height!, result.channels ?? 3)
            .then(resolve)
            .catch(reject);
        });
      }
    };

    worker.onerror = (event) => {
      finish(() => reject(new Error(event.message || 'Worker AI mengalami kendala. Muat ulang halaman lalu coba lagi.')));
    };

    worker.postMessage({ id, blob, scale });
    onProgress?.('Model AI dimuat di latar belakang. Proses pertama dapat memerlukan waktu untuk mengunduh model…');
  });
}
