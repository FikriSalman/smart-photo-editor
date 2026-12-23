import type { Adjustments } from './types';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Pure pixel-buffer image adjustment engine.
 * Shared identically between real-time preview, thumbnail generation, Web Worker batch jobs,
 * and full-resolution export so Preview ALWAYS matches Export pixel-for-pixel.
 */
export function applyAdjustmentsToPixels(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  adjustments: Adjustments,
  selectionMask?: Uint8Array | null,
): Uint8ClampedArray {
  const len = src.length;
  const out = new Uint8ClampedArray(len);

  const {
    brightness,
    contrast,
    saturation,
    exposure,
    highlights,
    shadows,
    temperature,
    sharpness,
    vibrance,
    clarity,
    noiseReduction,
    hue = 0,
    tint = 0,
    shadowTint = 0,
    midtoneTint = 0,
    highlightTint = 0,
  } = adjustments;

  const hasExposure = exposure !== 0;
  const hasBrightness = brightness !== 0;
  const hasHighlights = highlights !== 0;
  const hasShadows = shadows !== 0;
  const hasContrast = contrast !== 0;
  const hasTemp = temperature !== 0;
  const hasSat = saturation !== 0;
  const hasVib = vibrance !== 0;
  const hasSharpness = sharpness > 0;
  const hasClarity = clarity > 0;
  const hasNoiseReduction = noiseReduction > 0;
  const hasHue = hue !== 0;
  const hasTint = tint !== 0;
  const hasColorGrading = shadowTint !== 0 || midtoneTint !== 0 || highlightTint !== 0;

  if (
    !hasExposure &&
    !hasBrightness &&
    !hasHighlights &&
    !hasShadows &&
    !hasContrast &&
    !hasTemp &&
    !hasSat &&
    !hasVib &&
    !hasSharpness &&
    !hasClarity &&
    !hasNoiseReduction &&
    !hasHue && !hasTint && !hasColorGrading
  ) {
    out.set(src);
    return out;
  }

  // Precompute parameters outside the tight pixel loop
  const exposureGain = hasExposure ? Math.pow(2, (exposure / 100) * 1.45) : 1;

  // Non-linear gamma brightness + subtle offset preserves blacks, highlights, and color purity
  const brightnessNorm = brightness / 100; // -1..1
  const brightnessGamma = hasBrightness ? Math.pow(2, -brightnessNorm * 0.75) : 1;
  const brightnessOffset = hasBrightness ? brightnessNorm * 0.08 : 0;

  const highlightAmt = highlights / 100; // -1..1
  const shadowAmt = shadows / 100; // -1..1

  // Smooth S-curve contrast factor
  const contrastNorm = contrast / 100; // -1..1
  const contrastFactor = hasContrast ? Math.tan(((contrastNorm * 0.72 + 1) * Math.PI) / 4) : 1;

  // Temperature shift balanced around luminance
  const tempNorm = temperature / 100; // -1..1
  const tempR = tempNorm * 0.14;
  const tempG = tempNorm * 0.015;
  const tempB = -tempNorm * 0.15;
  const hueShift = hue / 360;
  const tintShift = tint / 100 * 0.10;

  const satFactor = 1 + saturation / 100;
  const vibNorm = vibrance / 100;

  // Precompute 256-entry tone LUT for Exposure + Brightness + Contrast?
  // Note: Shadows/Highlights use luminance masks, so we apply tone LUT per channel after mask,
  // or build a clean scalar LUT for Exposure + Brightness for speed!
  const scalarLut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let v = i / 255;

    // 1. Exposure with soft highlight shoulder to prevent harsh clipping
    if (hasExposure) {
      v = v * exposureGain;
      if (v > 0.85 && exposureGain > 1) {
        const excess = v - 0.85;
        v = 0.85 + (0.15 * excess) / (0.15 + excess * 0.9);
      }
      v = clamp01(v);
    }

    // 2. Brightness (smooth gamma curve keeps natural saturation & shadow detail)
    if (hasBrightness) {
      v = clamp01(Math.pow(v, brightnessGamma) + brightnessOffset * (1 - Math.abs(2 * v - 1) * 0.35));
    }

    scalarLut[i] = v;
  }

  // Working float pass or direct byte pass
  const working = (hasSharpness || hasClarity || hasNoiseReduction) ? new Uint8ClampedArray(len) : out;

  for (let i = 0; i < len; i += 4) {
    let r = scalarLut[src[i]];
    let g = scalarLut[src[i + 1]];
    let b = scalarLut[src[i + 2]];
    const a = src[i + 3];

    // 3. Shadows & Highlights using Rec.709 luminance smooth masks
    if (hasShadows || hasHighlights) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let delta = 0;

      if (hasShadows) {
        // Weight peaks in shadows (lum ~0.0-0.5)
        const sMask = Math.pow(1 - lum, 2.1) * (lum < 0.75 ? 1 : 0);
        delta += shadowAmt * sMask * 0.42;
      }

      if (hasHighlights) {
        // Weight peaks in highlights (lum ~0.5-1.0)
        const hMask = Math.pow(lum, 2.0) * (lum > 0.25 ? 1 : 0);
        delta += highlightAmt * hMask * 0.38;
      }

      if (delta !== 0) {
        // Apply luminance-preserving shift so original hues stay accurate
        r = clamp01(r + delta * (0.65 + 0.35 * r));
        g = clamp01(g + delta * (0.65 + 0.35 * g));
        b = clamp01(b + delta * (0.65 + 0.35 * b));
      }
    }

    // 4. Contrast around mid-gray with gentle toe/shoulder
    if (hasContrast) {
      r = clamp01((r - 0.5) * contrastFactor + 0.5);
      g = clamp01((g - 0.5) * contrastFactor + 0.5);
      b = clamp01((b - 0.5) * contrastFactor + 0.5);
    }

    // 5. Color Temperature (warm/cool)
    if (hasTemp) {
      const lumBefore = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      // Preserve slight warmth balance without flat clipping shadows/highlights
      const midWeight = 0.35 + 0.65 * Math.sin(lumBefore * Math.PI);
      r = clamp01(r + tempR * midWeight);
      g = clamp01(g + tempG * midWeight);
      b = clamp01(b + tempB * midWeight);
    }

    // 6. Advanced color grading: luminance-weighted cool/warm color wheels.
    if (hasColorGrading) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shadowWeight = Math.pow(1 - lum, 2.0);
      const highlightWeight = Math.pow(lum, 2.0);
      const midWeight = Math.max(0, 1 - Math.abs(lum - 0.5) * 2);
      const warm = (shadowTint * shadowWeight + midtoneTint * midWeight + highlightTint * highlightWeight) / 100 * 0.12;
      r = clamp01(r + warm);
      g = clamp01(g + warm * 0.08);
      b = clamp01(b - warm);
    }

    // Green-magenta tint control.
    if (hasTint) {
      r = clamp01(r + tintShift * 0.45);
      g = clamp01(g - tintShift);
      b = clamp01(b + tintShift * 0.45);
    }

    // Hue rotation in RGB space using an HSL conversion.
    if (hasHue) {
      const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
      const light = (max + min) / 2;
      if (delta > 0.00001) {
        const sat = delta / (1 - Math.abs(2 * light - 1));
        let h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
        h = ((h / 6 + hueShift) % 1 + 1) % 1;
        const chroma = (1 - Math.abs(2 * light - 1)) * sat;
        const section = h * 6, x = chroma * (1 - Math.abs(section % 2 - 1));
        let rr = 0, gg = 0, bb = 0;
        if (section < 1) { rr = chroma; gg = x; } else if (section < 2) { rr = x; gg = chroma; }
        else if (section < 3) { gg = chroma; bb = x; } else if (section < 4) { gg = x; bb = chroma; }
        else if (section < 5) { rr = x; bb = chroma; } else { rr = chroma; bb = x; }
        const m = light - chroma / 2;
        r = clamp01(rr + m); g = clamp01(gg + m); b = clamp01(bb + m);
      }
    }

    // 7. Selective Vibrance (boosts muted colors more than already-saturated or skin-like hues)
    if (hasVib) {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const satCurrent = maxC - minC;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Subtle protection for warm orange/skin tones when boosting vibrance
      const isWarmSkin = r > g && g > b && (r - b) > 0.08;
      const skinGuard = vibNorm > 0 && isWarmSkin ? 0.58 : 1.0;

      const amt = vibNorm * (1 - satCurrent) * 0.95 * skinGuard;
      r = clamp01(lum + (r - lum) * (1 + amt));
      g = clamp01(lum + (g - lum) * (1 + amt));
      b = clamp01(lum + (b - lum) * (1 + amt));
    }

    // 7. Global Saturation
    if (hasSat) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = clamp01(lum + (r - lum) * satFactor);
      g = clamp01(lum + (g - lum) * satFactor);
      b = clamp01(lum + (b - lum) * satFactor);
    }

    working[i] = clamp255(r * 255);
    working[i + 1] = clamp255(g * 255);
    working[i + 2] = clamp255(b * 255);
    working[i + 3] = a;
  }

  // 8. Local clarity and denoise use a bounded 3x3 neighborhood pass.
  if (hasClarity || hasNoiseReduction) {
    const rowStride = width * 4;
    out.set(working);
    const denoise = noiseReduction / 100;
    const clarityAmount = (clarity / 100) * 0.85;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * rowStride + x * 4;
        const neighbors = [idx - rowStride, idx + rowStride, idx - 4, idx + 4];
        for (let c = 0; c < 3; c++) {
          const center = working[idx + c];
          const average = (working[neighbors[0] + c] + working[neighbors[1] + c] + working[neighbors[2] + c] + working[neighbors[3] + c]) / 4;
          const difference = center - average;
          const smoothed = center - difference * denoise * 0.42;
          out[idx + c] = clamp255(smoothed + difference * clarityAmount);
        }
      }
    }
  }

  // Feed clarity/denoise output into the sharpness pass when both are enabled.
  if ((hasClarity || hasNoiseReduction) && hasSharpness) working.set(out);

  // 9. Sharpness via 3x3 unsharp mask kernel
  if (hasSharpness) {
    const amount = (sharpness / 100) * 1.4;
    const rowStride = width * 4;

    // Copy border pixels unchanged
    out.set(working);

    for (let y = 1; y < height - 1; y++) {
      const yOff = y * rowStride;
      for (let x = 1; x < width - 1; x++) {
        const idx = yOff + x * 4;
        const up = idx - rowStride;
        const down = idx + rowStride;
        const left = idx - 4;
        const right = idx + 4;

        // Soft 4-neighbor Laplacian unsharp mask (reduces harsh ringing noise)
        for (let c = 0; c < 3; c++) {
          const center = working[idx + c];
          const avgNeighbor =
            (working[up + c] + working[down + c] + working[left + c] + working[right + c]) * 0.25;
          const diff = center - avgNeighbor;
          // Threshold micro-noise lightly for clean skies & dark shadows
          const noiseGate = Math.abs(diff) < 2.2 ? diff * 0.25 : diff;
          out[idx + c] = clamp255(center + noiseGate * amount);
        }
        out[idx + 3] = working[idx + 3];
      }
    }
  }

  // Blend processed pixels only where the AI selection mask is opaque.
  // Outside the selected area the original pixels remain unchanged.
  if (selectionMask && selectionMask.length === width * height) {
    for (let pixel = 0; pixel < selectionMask.length; pixel++) {
      const alpha = selectionMask[pixel] / 255;
      const i = pixel * 4;
      if (alpha <= 0) {
        out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2]; out[i + 3] = src[i + 3];
      } else if (alpha < 1) {
        out[i] = clamp255(src[i] * (1 - alpha) + out[i] * alpha);
        out[i + 1] = clamp255(src[i + 1] * (1 - alpha) + out[i + 1] * alpha);
        out[i + 2] = clamp255(src[i + 2] * (1 - alpha) + out[i + 2] * alpha);
      }
    }
  }

  return out;
}

/**
 * Local diffusion inpainting for small selected regions. This is not generative AI;
 * it works best on small objects over smooth or repetitive backgrounds.
 */
export function inpaintPixels(source: Uint8ClampedArray, width: number, height: number, mask: Uint8Array, maxPasses = 48): Uint8ClampedArray {
  if (mask.length !== width * height) return new Uint8ClampedArray(source);
  const output = new Uint8ClampedArray(source);
  const unknown = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) unknown[i] = mask[i] >= 128 ? 1 : 0;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let p = 0; p < mask.length; p++) if (unknown[p]) {
    const x = p % width, y = Math.floor(p / width);
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  if (maxX < 0) return output;
  const offsets = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
  for (let pass = 0; pass < maxPasses; pass++) {
    const previous = new Uint8ClampedArray(output);
    const next = new Uint8Array(unknown);
    let filled = 0;
    for (let y = Math.max(1, minY - 1); y <= Math.min(height - 2, maxY + 1); y++) for (let x = Math.max(1, minX - 1); x <= Math.min(width - 2, maxX + 1); x++) {
      const p = y * width + x;
      if (!unknown[p]) continue;
      let r = 0, g = 0, b = 0, weights = 0;
      for (const offset of offsets) {
        const n = p + offset;
        if (unknown[n]) continue;
        const w = Math.abs(offset) === width || Math.abs(offset) === 1 ? 1 : 0.707;
        r += previous[n * 4] * w; g += previous[n * 4 + 1] * w; b += previous[n * 4 + 2] * w; weights += w;
      }
      if (weights) {
        output[p * 4] = r / weights; output[p * 4 + 1] = g / weights; output[p * 4 + 2] = b / weights;
        next[p] = 0; filled++;
      }
    }
    unknown.set(next);
    if (!filled) break;
    if (!unknown.some(Boolean)) break;
  }
  for (let p = 0; p < mask.length; p++) {
    const alpha = mask[p] / 255;
    if (!alpha) continue;
    const i = p * 4;
    output[i] = clamp255(source[i] * (1 - alpha) + output[i] * alpha);
    output[i + 1] = clamp255(source[i + 1] * (1 - alpha) + output[i + 1] * alpha);
    output[i + 2] = clamp255(source[i + 2] * (1 - alpha) + output[i + 2] * alpha);
  }
  return output;
}

/**
 * Compute normalized luminance & RGB histograms (256 bins each).
 */
export function computeHistograms(data: Uint8ClampedArray): {
  histogram: number[];
  rgbHistogram: { r: number[]; g: number[]; b: number[] };
  rawLum: number[];
  totalPixels: number;
} {
  const rawLum = new Array<number>(256).fill(0);
  const rawR = new Array<number>(256).fill(0);
  const rawG = new Array<number>(256).fill(0);
  const rawB = new Array<number>(256).fill(0);

  let totalPixels = 0;
  // Adaptive stride for very large buffers while staying accurate
  const pixelCount = data.length / 4;
  const stride = pixelCount > 250000 ? 4 : 1;

  for (let p = 0; p < pixelCount; p += stride) {
    const i = p * 4;
    if (data[i + 3] < 20) continue; // ignore fully transparent pixels
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));
    rawLum[lum]++;
    rawR[r]++;
    rawG[g]++;
    rawB[b]++;
    totalPixels++;
  }

  if (totalPixels === 0) totalPixels = 1;

  const maxLum = Math.max(1, ...rawLum);
  const maxRgb = Math.max(1, ...rawR, ...rawG, ...rawB);

  return {
    histogram: rawLum.map((v) => v / maxLum),
    rgbHistogram: {
      r: rawR.map((v) => v / maxRgb),
      g: rawG.map((v) => v / maxRgb),
      b: rawB.map((v) => v / maxRgb),
    },
    rawLum,
    totalPixels,
  };
}
