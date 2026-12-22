import { analyzeImageForAutoBrightness } from '../engine/autoBrightness';
import { applyAdjustmentsToPixels, computeHistograms } from '../engine/imageProcessor';
import type { Adjustments, AutoAnalysis } from '../engine/types';

export type WorkerRequest =
  | {
      id: string;
      type: 'ANALYZE';
      pixels: ArrayBuffer;
      width: number;
      height: number;
    }
  | {
      id: string;
      type: 'PROCESS';
      pixels: ArrayBuffer;
      width: number;
      height: number;
      adjustments: Adjustments;
      includeHistogram?: boolean;
    };

export type WorkerResponse =
  | {
      id: string;
      type: 'ANALYZE_DONE';
      analysis: AutoAnalysis;
    }
  | {
      id: string;
      type: 'PROCESS_DONE';
      pixels: ArrayBuffer;
      width: number;
      height: number;
      histogram?: number[];
      rgbHistogram?: { r: number[]; g: number[]; b: number[] };
    }
  | {
      id: string;
      type: 'ERROR';
      error: string;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'ANALYZE') {
      const src = new Uint8ClampedArray(msg.pixels);
      const analysis = analyzeImageForAutoBrightness(src, msg.width, msg.height);
      const response: WorkerResponse = {
        id: msg.id,
        type: 'ANALYZE_DONE',
        analysis,
      };
      self.postMessage(response);
      return;
    }

    if (msg.type === 'PROCESS') {
      const src = new Uint8ClampedArray(msg.pixels);
      const out = applyAdjustmentsToPixels(src, msg.width, msg.height, msg.adjustments);

      let histogram: number[] | undefined;
      let rgbHistogram: { r: number[]; g: number[]; b: number[] } | undefined;

      if (msg.includeHistogram) {
        const hist = computeHistograms(out);
        histogram = hist.histogram;
        rgbHistogram = hist.rgbHistogram;
      }

      const buffer = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      const response: WorkerResponse = {
        id: msg.id,
        type: 'PROCESS_DONE',
        pixels: buffer,
        width: msg.width,
        height: msg.height,
        histogram,
        rgbHistogram,
      };
      self.postMessage(response, { transfer: [buffer] });
    }
  } catch (err) {
    const response: WorkerResponse = {
      id: msg.id,
      type: 'ERROR',
      error: err instanceof Error ? err.message : 'Worker processing failed',
    };
    self.postMessage(response);
  }
};
