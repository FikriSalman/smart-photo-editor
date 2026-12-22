import type { Adjustments, AutoAnalysis } from '../engine/types';
import { analyzeImageForAutoBrightness } from '../engine/autoBrightness';
import { applyAdjustmentsToPixels, computeHistograms } from '../engine/imageProcessor';
import type { WorkerRequest, WorkerResponse } from '../workers/imageWorker';
import ImageWorker from '../workers/imageWorker?worker';

type PendingTask = {
  resolve: (value: WorkerResponse) => void;
  reject: (err: Error) => void;
};

class ImageWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingTask>();
  private counter = 0;

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    try {
      this.worker = new ImageWorker();
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const task = this.pending.get(res.id);
        if (!task) return;
        this.pending.delete(res.id);
        if (res.type === 'ERROR') {
          task.reject(new Error(res.error));
        } else {
          task.resolve(res);
        }
      };
      this.worker.onerror = () => {
        // Fallback gracefully if worker crashes
        this.pending.forEach((task) => task.reject(new Error('Web Worker error')));
        this.pending.clear();
        this.worker = null;
      };
      return this.worker;
    } catch {
      return null;
    }
  }

  private nextId(): string {
    return `job_${++this.counter}_${Date.now()}`;
  }

  async analyzeImage(imageData: ImageData): Promise<AutoAnalysis> {
    const worker = this.ensureWorker();
    if (!worker) {
      return analyzeImageForAutoBrightness(imageData.data, imageData.width, imageData.height);
    }

    const copy = new Uint8ClampedArray(imageData.data);
    const id = this.nextId();
    const payload: WorkerRequest = {
      id,
      type: 'ANALYZE',
      pixels: copy.buffer,
      width: imageData.width,
      height: imageData.height,
    };

    try {
      const res = await new Promise<WorkerResponse>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage(payload, [copy.buffer]);
      });
      if (res.type === 'ANALYZE_DONE') return res.analysis;
      throw new Error('Unexpected worker response');
    } catch {
      // Safe fallback to main thread so user actions never fail silently
      return analyzeImageForAutoBrightness(imageData.data, imageData.width, imageData.height);
    }
  }

  async processImage(
    imageData: ImageData,
    adjustments: Adjustments,
    includeHistogram = false,
  ): Promise<{
    imageData: ImageData;
    histogram?: number[];
    rgbHistogram?: { r: number[]; g: number[]; b: number[] };
  }> {
    const worker = this.ensureWorker();
    if (!worker) {
      const out = applyAdjustmentsToPixels(
        imageData.data,
        imageData.width,
        imageData.height,
        adjustments,
      );
      const hist = includeHistogram ? computeHistograms(out) : undefined;
      return {
        imageData: new ImageData(
          new Uint8ClampedArray(out),
          imageData.width,
          imageData.height,
        ),
        histogram: hist?.histogram,
        rgbHistogram: hist?.rgbHistogram,
      };
    }

    const copy = new Uint8ClampedArray(imageData.data);
    const id = this.nextId();
    const payload: WorkerRequest = {
      id,
      type: 'PROCESS',
      pixels: copy.buffer,
      width: imageData.width,
      height: imageData.height,
      adjustments,
      includeHistogram,
    };

    try {
      const res = await new Promise<WorkerResponse>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage(payload, [copy.buffer]);
      });
      if (res.type === 'PROCESS_DONE') {
        const resultData = new Uint8ClampedArray(res.pixels);
        return {
          imageData: new ImageData(resultData, res.width, res.height),
          histogram: res.histogram,
          rgbHistogram: res.rgbHistogram,
        };
      }
      throw new Error('Unexpected worker response');
    } catch {
      const out = applyAdjustmentsToPixels(
        imageData.data,
        imageData.width,
        imageData.height,
        adjustments,
      );
      const hist = includeHistogram ? computeHistograms(out) : undefined;
      return {
        imageData: new ImageData(
          new Uint8ClampedArray(out),
          imageData.width,
          imageData.height,
        ),
        histogram: hist?.histogram,
        rgbHistogram: hist?.rgbHistogram,
      };
    }
  }
}

export const workerClient = new ImageWorkerClient();
