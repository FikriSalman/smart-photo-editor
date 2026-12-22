import { applyAdjustmentsToPixels, computeHistograms } from './imageProcessor';
import type { Adjustments, AutoAnalysis, LightingCondition } from './types';
import { DEFAULT_ADJUSTMENTS } from './types';

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Analyzes an individual image's luminance distribution and computes natural,
 * color-preserving Auto Brightness corrections tailored to that specific photo.
 */
export function analyzeImageForAutoBrightness(
  src: Uint8ClampedArray,
  width: number,
  height: number,
): AutoAnalysis {
  const { histogram, rgbHistogram, rawLum, totalPixels } = computeHistograms(src);

  let sum = 0;
  let darkCount = 0;
  let brightCount = 0;
  let midDarkCount = 0;

  for (let i = 0; i < 256; i++) {
    const count = rawLum[i];
    sum += i * count;
    if (i < 42) darkCount += count;
    if (i < 90) midDarkCount += count;
    if (i > 218) brightCount += count;
  }

  const meanLuminance = sum / totalPixels;
  const darkRatio = darkCount / totalPixels;
  const midDarkRatio = midDarkCount / totalPixels;
  const brightRatio = brightCount / totalPixels;

  // Percentiles from CDF
  const p05Target = totalPixels * 0.05;
  const p50Target = totalPixels * 0.5;
  const p95Target = totalPixels * 0.95;

  let cumulative = 0;
  let p05 = 0;
  let medianLuminance = 128;
  let p95 = 255;
  let foundP05 = false;
  let foundP50 = false;
  let foundP95 = false;

  for (let i = 0; i < 256; i++) {
    cumulative += rawLum[i];
    if (!foundP05 && cumulative >= p05Target) {
      p05 = i;
      foundP05 = true;
    }
    if (!foundP50 && cumulative >= p50Target) {
      medianLuminance = i;
      foundP50 = true;
    }
    if (!foundP95 && cumulative >= p95Target) {
      p95 = i;
      foundP95 = true;
    }
  }

  const dynamicRange = p95 - p05;

  // Effective perceived brightness blends mean and median so scenes with small bright lamps
  // (like a night cafe) still get properly detected as dark!
  const effectiveLum = meanLuminance * 0.55 + medianLuminance * 0.45;

  // Detect lighting condition
  let condition: LightingCondition = 'balanced';
  let conditionLabel = 'Seimbang';
  let description =
    'Pencahayaan foto sudah cukup seimbang. Koreksi ringan diberikan untuk memperjelas kontras dan detail alami.';

  if (effectiveLum < 68 || (meanLuminance < 82 && midDarkRatio > 0.62)) {
    condition = 'very_dark';
    conditionLabel = 'Terlalu Gelap';
    description =
      'Foto terdeteksi underexposed dengan dominasi area bayangan gelap. Kecerahan dan shadows diangkat bertahap agar detail muncul tanpa merusak highlight.';
  } else if (effectiveLum < 104) {
    condition = 'dark';
    conditionLabel = 'Agak Gelap';
    description =
      'Pencahayaan berada sedikit di bawah optimal. Kecerahan dinaikkan secara halus untuk menyeimbangkan midtone.';
  } else if (effectiveLum > 192 || (meanLuminance > 182 && brightRatio > 0.35)) {
    condition = 'very_bright';
    conditionLabel = 'Terlalu Terang';
    description =
      'Foto terdeteksi overexposed dengan area highlight mendekati jenuh. Kecerahan diturunkan dan highlight dipulihkan agar tekstur tetap terjaga.';
  } else if (effectiveLum > 162 || brightRatio > 0.25) {
    condition = 'bright';
    conditionLabel = 'Agak Terang';
    description =
      'Pencahayaan sedikit berlebihan pada area terang. Koreksi lembut diterapkan untuk hasil yang lebih nyaman dan natural.';
  }

  // Adaptive target luminance prevents turning atmospheric night shots into washed-out daytime
  // and keeps bright beach shots airy yet detailed.
  let targetLum = 128;
  if (condition === 'very_dark') {
    targetLum = p95 > 210 ? 108 : 118; // Protect bright lamps/lanterns in dark scenes
  } else if (condition === 'dark') {
    targetLum = 126;
  } else if (condition === 'very_bright') {
    targetLum = 148;
  } else if (condition === 'bright') {
    targetLum = 138;
  } else {
    targetLum = effectiveLum;
  }

  const lumError = targetLum - effectiveLum;

  // Compute balanced, natural adjustments
  const suggested: Adjustments = { ...DEFAULT_ADJUSTMENTS };

  // Primary Brightness adjustment (-55 to +58 range keeps results natural and leaves headroom for manual tweaks)
  if (Math.abs(lumError) > 6) {
    suggested.brightness = clampInt(lumError * 0.78, -55, 58);
  } else {
    suggested.brightness = 0;
  }

  // Mild Exposure assist only for strongly under/overexposed scenes
  if (condition === 'very_dark' && p95 < 225) {
    suggested.exposure = clampInt((lumError - 12) * 0.32, 6, 26);
  } else if (condition === 'very_bright') {
    suggested.exposure = clampInt(lumError * 0.28, -24, -6);
  }

  // Shadow recovery for dark regions (without flattening true blacks)
  if (darkRatio > 0.26 || condition === 'very_dark' || condition === 'dark') {
    suggested.shadows = clampInt(
      darkRatio * 68 + (condition === 'very_dark' ? 14 : 4),
      8,
      46,
    );
  }

  // Highlight protection when bright regions risk clipping
  if (brightRatio > 0.14 || condition === 'very_bright' || condition === 'bright') {
    suggested.highlights = clampInt(
      -(brightRatio * 95 + (condition === 'very_bright' ? 14 : 4)),
      -52,
      -8,
    );
  } else if (condition === 'very_dark' && p95 > 215) {
    // Protect lamp bulbs / streetlights while lifting dark scene
    suggested.highlights = -16;
  }

  // Gentle contrast boost if image histogram is compressed / flat
  if (dynamicRange < 135) {
    suggested.contrast = clampInt((150 - dynamicRange) * 0.32, 8, 26);
  } else if (dynamicRange < 175 && condition === 'balanced') {
    suggested.contrast = clampInt((180 - dynamicRange) * 0.22, 4, 14);
  } else if (condition === 'very_dark') {
    // Slightly open contrast when heavily lifting shadows
    suggested.contrast = 6;
  }

  // Very mild vibrance only to keep colors naturally lively after tonal shift (no over-shifting)
  if (condition === 'very_dark' || condition === 'very_bright' || dynamicRange < 140) {
    suggested.vibrance = 8;
  } else if (condition === 'dark' || condition === 'bright') {
    suggested.vibrance = 5;
  }

  // Compute an actual post-adjustment luminance preview estimate on a fast stride
  const sampleMax = 160;
  const scale = Math.min(1, sampleMax / Math.max(width, height));
  const sw = Math.max(8, Math.round(width * scale));
  const sh = Math.max(8, Math.round(height * scale));
  const miniSrc = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    const sy = Math.min(height - 1, Math.floor((y / sh) * height));
    for (let x = 0; x < sw; x++) {
      const sx = Math.min(width - 1, Math.floor((x / sw) * width));
      const si = (sy * width + sx) * 4;
      const di = (y * sw + x) * 4;
      miniSrc[di] = src[si];
      miniSrc[di + 1] = src[si + 1];
      miniSrc[di + 2] = src[si + 2];
      miniSrc[di + 3] = src[si + 3];
    }
  }
  const miniOut = applyAdjustmentsToPixels(miniSrc, sw, sh, suggested);
  let sumAfter = 0;
  let cntAfter = 0;
  for (let i = 0; i < miniOut.length; i += 4) {
    if (miniOut[i + 3] < 20) continue;
    sumAfter += 0.2126 * miniOut[i] + 0.7152 * miniOut[i + 1] + 0.0722 * miniOut[i + 2];
    cntAfter++;
  }
  const estimatedMeanAfter = cntAfter > 0 ? Math.round(sumAfter / cntAfter) : Math.round(meanLuminance);

  return {
    meanLuminance: Math.round(meanLuminance),
    medianLuminance: Math.round(medianLuminance),
    p05,
    p95,
    dynamicRange,
    darkRatio,
    brightRatio,
    condition,
    conditionLabel,
    description,
    suggestedAdjustments: suggested,
    estimatedMeanAfter,
    histogram,
    rgbHistogram,
  };
}
