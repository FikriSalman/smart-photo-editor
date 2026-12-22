import { Layers, RotateCcw, Sparkles, Sun, Sliders } from 'lucide-react';
import type { PhotoItem } from '../engine/types';
import { HistogramChart } from './HistogramChart';

interface AutoBrightnessViewProps {
  photo: PhotoItem | null;
  liveHistogram: number[] | null;
  liveRgbHistogram: { r: number[]; g: number[]; b: number[] } | null;
  totalPhotos: number;
  isProcessing: boolean;
  onApplyAuto: () => void;
  onApplyAutoAll: () => void;
  onRevertToAuto: () => void;
  onManualBrightnessChange: (value: number) => void;
  onCommitAdjustment: () => void;
  onReset: () => void;
  onOpenEditor: () => void;
}

export function AutoBrightnessView({
  photo,
  liveHistogram,
  liveRgbHistogram,
  totalPhotos,
  isProcessing,
  onApplyAuto,
  onApplyAutoAll,
  onRevertToAuto,
  onManualBrightnessChange,
  onCommitAdjustment,
  onReset,
  onOpenEditor,
}: AutoBrightnessViewProps) {
  if (!photo || !photo.analysis) {
    return (
      <div className="flex-1 min-w-0 bg-[#141416] flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <Sparkles className="w-10 h-10 text-[#5ca1ff] mx-auto mb-3 opacity-80" />
          <h2 className="text-[18px] font-semibold text-white mb-1">
            Auto Brightness Analysis
          </h2>
          <p className="text-[13px] text-[#9898a2]">
            Unggah atau pilih foto untuk melihat analisis histogram, deteksi pencahayaan, dan koreksi kecerahan otomatis.
          </p>
        </div>
      </div>
    );
  }

  const a = photo.analysis;
  const s = a.suggestedAdjustments;

  return (
    <div className="flex-1 min-w-0 bg-[#141416] overflow-y-auto p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-white tracking-tight">
              Analisis Auto Brightness
            </h2>
            <p className="text-[12.5px] text-[#9898a2] mt-0.5">
              Foto aktif: <strong className="text-[#e4e4e7]">{photo.name}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onApplyAuto}
              disabled={isProcessing}
              className="h-9 px-4 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[12.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Terapkan Auto</span>
            </button>
            {totalPhotos > 1 && (
              <button
                onClick={onApplyAutoAll}
                disabled={isProcessing}
                className="h-9 px-3.5 rounded-lg bg-[#25252c] hover:bg-[#31313a] border border-[#363640] text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#66a7ff]" />
                <span>Auto ke Semua ({totalPhotos})</span>
              </button>
            )}
            <button
              onClick={onOpenEditor}
              className="h-9 px-3.5 rounded-lg bg-[#25252c] hover:bg-[#31313a] border border-[#363640] text-[#d4d4dc] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Buka Kanvas</span>
            </button>
          </div>
        </div>

        {/* Before & After Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#1c1c20] border border-[#2f2f37] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#2b2b32] flex items-center justify-between text-[11.5px]">
              <span className="font-semibold text-[#c4c4cc]">Sebelum (Asli)</span>
              <span className="font-mono text-[#8d8d96]">
                Lum: {a.meanLuminance}/255
              </span>
            </div>
            <div className="aspect-[3/2] bg-[#111113]">
              <img
                src={photo.originalThumbnailUrl}
                alt="Before"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3">
              <HistogramChart
                histogram={a.histogram}
                rgbHistogram={a.rgbHistogram}
                height={58}
                label="Histogram Asli"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#1c1c20] border border-[#2f80ed]/40 overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#2b2b32] flex items-center justify-between text-[11.5px]">
              <span className="font-semibold text-white">Sesudah (Preview Saat Ini)</span>
              <span className="font-mono text-emerald-300">
                Target: {a.estimatedMeanAfter}/255
              </span>
            </div>
            <div className="aspect-[3/2] bg-[#111113]">
              <img
                src={photo.thumbnailUrl}
                alt="After"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3">
              <HistogramChart
                histogram={liveHistogram ?? a.histogram}
                rgbHistogram={liveRgbHistogram ?? a.rgbHistogram}
                height={58}
                label="Histogram Sesudah"
              />
            </div>
          </div>
        </div>

        {/* Lighting Condition Diagnosis & Fine-Tune */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 rounded-xl bg-[#1c1c20] border border-[#2f2f37] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="text-[13.5px] font-semibold text-white">
                  Deteksi: {a.conditionLabel}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#8d8d96]">
                DR: {a.dynamicRange} | P05: {a.p05} | P95: {a.p95}
              </span>
            </div>
            <p className="text-[12.5px] text-[#b4b4bc] leading-relaxed">
              {a.description}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
              {[
                { label: 'Brightness', val: s.brightness },
                { label: 'Exposure', val: s.exposure },
                { label: 'Shadows', val: s.shadows },
                { label: 'Highlights', val: s.highlights },
                { label: 'Contrast', val: s.contrast },
                { label: 'Vibrance', val: s.vibrance },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-[#151518] border border-[#292930] px-3 py-2"
                >
                  <div className="text-[10px] text-[#8d8d96]">{item.label}</div>
                  <div
                    className={`text-[14px] font-mono font-semibold ${
                      item.val > 0
                        ? 'text-emerald-300'
                        : item.val < 0
                          ? 'text-sky-300'
                          : 'text-[#6e6e78]'
                    }`}
                  >
                    {item.val > 0 ? `+${item.val}` : item.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 rounded-xl bg-[#1c1c20] border border-[#2f2f37] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="text-[13.5px] font-semibold text-white">
                Fine-Tune Manual Brightness
              </h3>
              <p className="text-[11.5px] text-[#9898a2] leading-relaxed">
                Setelah Auto Brightness diterapkan, Anda tetap bebas menambah atau mengurangi kecerahan secara manual (-100 sampai +100).
              </p>

              <div className="pt-2">
                <div className="flex items-center justify-between text-[12px] mb-2">
                  <span className="font-medium text-[#d4d4dc]">Brightness</span>
                  <span className="font-mono font-semibold text-white">
                    {photo.adjustments.brightness > 0
                      ? `+${photo.adjustments.brightness}`
                      : photo.adjustments.brightness}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={photo.adjustments.brightness}
                  onChange={(e) => onManualBrightnessChange(Number(e.target.value))}
                  onPointerUp={onCommitAdjustment}
                  className="studio-slider"
                  style={{
                    background: `linear-gradient(90deg, #32323a 0%, #32323a ${Math.min(
                      50,
                      (photo.adjustments.brightness + 100) / 2,
                    )}%, #2f80ed ${Math.min(
                      50,
                      (photo.adjustments.brightness + 100) / 2,
                    )}%, #2f80ed ${Math.max(
                      50,
                      (photo.adjustments.brightness + 100) / 2,
                    )}%, #32323a ${Math.max(
                      50,
                      (photo.adjustments.brightness + 100) / 2,
                    )}%, #32323a 100%)`,
                  }}
                />
                <div className="flex justify-between text-[10px] font-mono text-[#73737d] mt-1">
                  <span>-100</span>
                  <span>0</span>
                  <span>+100</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onRevertToAuto}
                disabled={!photo.autoAdjustments && !photo.analysis}
                className="h-8 rounded-md bg-[#26262d] hover:bg-[#31313a] border border-[#363640] text-[11.5px] font-medium text-[#e4e4e7] cursor-pointer"
              >
                Kembali ke Auto
              </button>
              <button
                onClick={onReset}
                className="h-8 rounded-md bg-[#26262d] hover:bg-[#31313a] border border-[#363640] text-[11.5px] font-medium text-[#e4e4e7] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Awal</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
