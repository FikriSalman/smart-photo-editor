import { useEffect, useState } from 'react';
import { createSelectionMask } from '../services/selectionService';
import {
  Check,
  Copy,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import {
  DEFAULT_ADJUSTMENTS,
  SLIDER_DEFINITIONS,
  type AdjustmentKey,
  type Adjustments,
  type PhotoItem,
  type SliderMeta,
} from '../engine/types';
import { HistogramChart } from './HistogramChart';

interface InspectorPanelProps {
  photo: PhotoItem | null;
  liveHistogram: number[] | null;
  liveRgbHistogram: { r: number[]; g: number[]; b: number[] } | null;
  totalPhotos: number;
  isProcessing: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onChangeAdjustment: (key: AdjustmentKey, value: number) => void;
  onCommitAdjustment: () => void;
  onResetSingleSlider: (key: AdjustmentKey) => void;
  onAutoBrightness: () => void;
  onApplyPreset: (preset: Adjustments) => void;
  onSelectionMaskChange: (mask: Uint8Array | null, mode: 'object' | 'background' | null) => void;
  onRemoveObject: () => void;
  selectionBrushMode: 'add' | 'erase' | 'off';
  selectionBrushSize: number;
  onSelectionBrushModeChange: (mode: 'add' | 'erase' | 'off') => void;
  onSelectionBrushSizeChange: (size: number) => void;
  onRevertToAuto: () => void;
  onApplyToAll: () => void;
  onReset: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

function getSliderTrackStyle(meta: SliderMeta, value: number): string {
  const pct = ((value - meta.min) / (meta.max - meta.min)) * 100;

  if (meta.trackType === 'temperature') {
    return 'linear-gradient(90deg, #3b82f6 0%, #6b7280 50%, #f59e0b 100%)';
  }
  if (meta.trackType === 'saturation') {
    return 'linear-gradient(90deg, #52525b 0%, #8b9bb0 35%, #e11d48 68%, #f59e0b 100%)';
  }
  if (meta.trackType === 'vibrance') {
    return 'linear-gradient(90deg, #52525b 0%, #2dd4bf 55%, #2f80ed 100%)';
  }

  // Neutral bipolar (-100..100) or unipolar (0..100)
  if (meta.min < 0) {
    const center = 50;
    const start = Math.min(center, pct);
    const end = Math.max(center, pct);
    return `linear-gradient(90deg, #32323a 0%, #32323a ${start}%, #2f80ed ${start}%, #2f80ed ${end}%, #32323a ${end}%, #32323a 100%)`;
  }
  return `linear-gradient(90deg, #2f80ed 0%, #2f80ed ${pct}%, #32323a ${pct}%, #32323a 100%)`;
}

function SliderRow({
  meta,
  value,
  autoValue,
  disabled,
  onChange,
  onCommit,
  onResetSingle,
}: {
  meta: SliderMeta;
  value: number;
  autoValue: number | null;
  disabled: boolean;
  onChange: (v: number) => void;
  onCommit: () => void;
  onResetSingle: () => void;
}) {
  const autoPct =
    autoValue !== null ? ((autoValue - meta.min) / (meta.max - meta.min)) * 100 : null;
  const isModifiedFromAuto = autoValue !== null && value !== autoValue;
  const isNonZero = value !== DEFAULT_ADJUSTMENTS[meta.key];

  return (
    <div className="py-1.5 group">
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          onDoubleClick={onResetSingle}
          className="flex items-center gap-1.5 text-[12px] text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
          title={`${meta.description} (Klik ganda untuk reset)`}
        >
          <span className={meta.key === 'brightness' ? 'font-semibold text-white' : 'font-medium'}>
            {meta.label}
          </span>
          {autoValue !== null && autoValue !== 0 && (
            <span
              className={`text-[9px] px-1 rounded font-mono ${
                isModifiedFromAuto
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
              title={`Nilai Auto Brightness: ${autoValue > 0 ? `+${autoValue}` : autoValue}`}
            >
              Auto {autoValue > 0 ? `+${autoValue}` : autoValue}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          {isNonZero && (
            <button
              type="button"
              onClick={onResetSingle}
              className="opacity-0 group-hover:opacity-100 text-[10px] text-[#8d8d96] hover:text-white transition-opacity cursor-pointer"
              title={`Reset ${meta.label}`}
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <span
            className={`text-[11px] font-mono tabular-nums min-w-[34px] text-right ${
              isNonZero ? 'text-white font-medium' : 'text-[#7e7e88]'
            }`}
          >
            {value > 0 && meta.min < 0 ? `+${value}` : value}
          </span>
        </div>
      </div>

      <div className="relative flex items-center h-4">
        <div
          className="w-full h-[4px] rounded-full relative"
          style={{ background: getSliderTrackStyle(meta, value) }}
        >
          {/* Center zero tick for bipolar sliders */}
          {meta.min < 0 && (
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1px] h-[8px] bg-[#6e6e78] pointer-events-none" />
          )}
          {/* Subtle Auto Brightness target marker */}
          {autoPct !== null && autoValue !== 0 && (
            <span
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[3px] h-[9px] rounded-sm bg-emerald-400/90 pointer-events-none"
              style={{ left: `${autoPct}%` }}
              title={`Posisi Auto: ${autoValue}`}
            />
          )}
        </div>
        <input
          id={`slider-${meta.key}`}
          type="range"
          min={meta.min}
          max={meta.max}
          step={meta.step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          className="studio-slider absolute inset-0"
          aria-label={meta.label}
        />
      </div>
    </div>
  );
}

export function InspectorPanel({
  photo,
  liveHistogram,
  liveRgbHistogram,
  totalPhotos,
  isProcessing,
  mobileOpen,
  onCloseMobile,
  onChangeAdjustment,
  onCommitAdjustment,
  onResetSingleSlider,
  onAutoBrightness,
  onApplyPreset,
  onSelectionMaskChange,
  onRemoveObject,
  selectionBrushMode,
  selectionBrushSize,
  onSelectionBrushModeChange,
  onSelectionBrushSizeChange,
  onRevertToAuto,
  onApplyToAll,
  onReset,
  onUndo,
  onRedo,
}: InspectorPanelProps) {
  const [savedPresets, setSavedPresets] = useState<{ name: string; adjustments: Adjustments }[]>([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [activePresetName, setActivePresetName] = useState<string | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem('smart-photo-editor-wedding-presets');
      if (raw) setSavedPresets(JSON.parse(raw));
    } catch {
      setSavedPresets([]);
    }
  }, []);

  const weddingPresets: { name: string; description: string; adjustments: Adjustments }[] = [
    { name: 'Soft Romantic', description: 'Lembut, hangat, dan pastel', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 9, contrast: -12, saturation: -8, exposure: 7, highlights: -18, shadows: 20, temperature: 13, vibrance: 8, clarity: 10, sharpness: 12 } },
    { name: 'Bright Airy', description: 'Terang, bersih, dan ringan', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 16, contrast: -8, saturation: -5, exposure: 12, highlights: -22, shadows: 24, temperature: 5, vibrance: 10, clarity: 8, sharpness: 10 } },
    { name: 'Warm Golden', description: 'Nuansa keemasan saat senja', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 5, contrast: 8, saturation: 7, exposure: 4, highlights: -12, shadows: 12, temperature: 24, vibrance: 13, clarity: 14, sharpness: 16 } },
    { name: 'Classic Cream', description: 'Netral, creamy, dan elegan', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 7, contrast: -5, saturation: -12, exposure: 5, highlights: -20, shadows: 17, temperature: 9, vibrance: 5, clarity: 7, sharpness: 11 } },
    { name: 'Moody Wedding', description: 'Kontras lembut dan dramatis', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: -4, contrast: 18, saturation: -10, exposure: -3, highlights: -25, shadows: 9, temperature: 7, vibrance: 3, clarity: 22, sharpness: 18 } },
    { name: 'Blush Engagement', description: 'Pink lembut untuk foto lamaran', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 12, contrast: -9, saturation: 4, exposure: 8, highlights: -18, shadows: 18, temperature: 11, vibrance: 14, clarity: 6, sharpness: 10 } },
    { name: 'Sunset Vows', description: 'Hangat romantis bernuansa sunset', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 4, contrast: 10, saturation: 9, exposure: 3, highlights: -20, shadows: 14, temperature: 28, vibrance: 15, clarity: 12, sharpness: 14 } },
    { name: 'Sage Garden', description: 'Hijau natural untuk outdoor', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 8, contrast: -4, saturation: -7, exposure: 6, highlights: -16, shadows: 20, temperature: 3, vibrance: 8, clarity: 12, sharpness: 13 } },
    { name: 'Champagne Glow', description: 'Kilau hangat dan mewah', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 10, contrast: 3, saturation: -3, exposure: 8, highlights: -24, shadows: 16, temperature: 18, vibrance: 11, clarity: 13, sharpness: 15 } },
    { name: 'Vintage Film', description: 'Nuansa film klasik dan pudar', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 5, contrast: -14, saturation: -18, exposure: 4, highlights: -12, shadows: 12, temperature: 8, vibrance: -4, clarity: -2, sharpness: 7 } },
    { name: 'Lavender Dream', description: 'Pastel sejuk dengan sentuhan ungu', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 11, contrast: -10, saturation: -6, exposure: 9, highlights: -20, shadows: 19, temperature: -7, vibrance: 12, clarity: 5, sharpness: 9 } },
    { name: 'Coastal Love', description: 'Cerah segar untuk pantai', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 13, contrast: -3, saturation: 5, exposure: 10, highlights: -25, shadows: 22, temperature: -5, vibrance: 16, clarity: 9, sharpness: 14 } },
    { name: 'Editorial Ivory', description: 'Putih bersih bergaya editorial', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 14, contrast: 5, saturation: -14, exposure: 11, highlights: -28, shadows: 15, temperature: 4, vibrance: 2, clarity: 16, sharpness: 18 } },
    { name: 'Rustic Boho', description: 'Earthy, hangat, dan natural', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 3, contrast: 7, saturation: -8, exposure: 2, highlights: -17, shadows: 13, temperature: 20, vibrance: 7, clarity: 17, sharpness: 13 } },
    { name: 'Night Reception', description: 'Menjaga suasana pesta malam', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 8, contrast: 14, saturation: 3, exposure: 5, highlights: -30, shadows: 25, temperature: 10, vibrance: 10, clarity: 20, sharpness: 20 } },
    { name: 'Peach Blossom', description: 'Peach hangat untuk portrait pasangan', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 10, contrast: -7, saturation: 3, exposure: 8, highlights: -19, shadows: 17, temperature: 16, vibrance: 13, clarity: 7, sharpness: 11 } },
    { name: 'Monochrome Elegance', description: 'Hitam putih klasik dan anggun', adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 6, contrast: 17, saturation: -100, exposure: 3, highlights: -22, shadows: 18, temperature: 0, vibrance: -100, clarity: 19, sharpness: 17 } },
  ];

  const runAiSelection = async (mode: 'object' | 'background') => {
    if (!photo || isSelecting) return;
    setIsSelecting(true);
    setSelectionError(null);
    try {
      const mask = await createSelectionMask(photo.previewUrl, photo.previewWidth, photo.previewHeight, mode);
      onSelectionMaskChange(mask, mode);
    } catch (error) {
      setSelectionError(error instanceof Error ? error.message : 'Seleksi AI gagal dijalankan.');
    } finally {
      setIsSelecting(false);
    }
  };

  const saveCurrentPreset = () => {
    if (!photo) return;
    const name = window.prompt('Nama preset wedding:');
    if (!name?.trim()) return;
    const next = [...savedPresets, { name: name.trim(), adjustments: { ...photo.adjustments } }];
    setSavedPresets(next);
    localStorage.setItem('smart-photo-editor-wedding-presets', JSON.stringify(next));
  };

  const canUndo = photo ? photo.historyIndex > 0 : false;
  const canRedo = photo ? photo.historyIndex < photo.history.length - 1 : false;

  const isAdjustedFromAuto = (() => {
    if (!photo || !photo.isAutoApplied || !photo.autoAdjustments) return false;
    const keys = Object.keys(photo.adjustments) as (keyof Adjustments)[];
    return keys.some((k) => photo.adjustments[k] !== photo.autoAdjustments![k]);
  })();

  const lightSliders = SLIDER_DEFINITIONS.filter((s) => s.group === 'light');
  const colorSliders = SLIDER_DEFINITIONS.filter((s) => s.group === 'color');
  const detailSliders = SLIDER_DEFINITIONS.filter((s) => s.group === 'detail');


  const panelBody = (
    <aside className="flex flex-col h-full bg-[#1c1c1f] border-l border-[#2e2e34] w-[260px] max-w-[82vw] shrink-0 no-select">
      {/* Header */}
      <div className="px-3.5 h-11 border-b border-[#2e2e34] flex items-center justify-between shrink-0">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-[#d4d4dc]">
          Adjustments
        </span>
        <div className="flex items-center gap-1">
          <button
            id="btn-panel-undo"
            onClick={onUndo}
            disabled={!canUndo || isProcessing}
            className="p-1.5 rounded text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] disabled:opacity-30 transition-colors cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-panel-redo"
            onClick={onRedo}
            disabled={!canRedo || isProcessing}
            className="p-1.5 rounded text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] disabled:opacity-30 transition-colors cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onCloseMobile}
            className="xl:hidden p-1.5 rounded text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30]"
            aria-label="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable controls */}
      <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-3">
        {/* Live Histogram */}
        {photo && (
          <HistogramChart
            histogram={liveHistogram ?? photo.analysis?.histogram ?? []}
            rgbHistogram={liveRgbHistogram ?? photo.analysis?.rgbHistogram}
            height={54}
            label="Histogram Cahaya"
          />
        )}

        {/* Primary Smart Auto Brightness & Actions */}
        <div className="space-y-2">
          <button
            id="btn-auto-brightness"
            onClick={onAutoBrightness}
            disabled={!photo || isProcessing}
            className="w-full h-9 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>Auto Brightness</span>
          </button>

          {/* AI Object & Background Selection */}
          <section className="rounded-lg border border-[#343b49] bg-[#202630] p-2 space-y-2">
            <div>
              <div className="text-[11px] font-semibold text-[#dceaff]">AI Object / Background</div>
              <div className="text-[9px] text-[#9ba9bb]">Seleksi otomatis di browser • model di-cache</div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => void runAiSelection('object')} disabled={!photo || isProcessing || isSelecting}
                className="rounded-md bg-[#2f80ed]/20 border border-[#477fbd] px-2 py-1.5 text-[10px] text-[#cfe4ff] hover:bg-[#2f80ed]/30 disabled:opacity-40">
                {isSelecting ? 'Menganalisis…' : 'Pilih Objek'}
              </button>
              <button type="button" onClick={() => void runAiSelection('background')} disabled={!photo || isProcessing || isSelecting}
                className="rounded-md bg-[#2f80ed]/20 border border-[#477fbd] px-2 py-1.5 text-[10px] text-[#cfe4ff] hover:bg-[#2f80ed]/30 disabled:opacity-40">
                {isSelecting ? 'Menganalisis…' : 'Pilih Background'}
              </button>
            </div>
            {photo?.selectionMask && (
              <>
                <div className="flex items-center justify-between gap-2 text-[9px] text-emerald-300">
                  <span>Seleksi {photo.selectionMode === 'object' ? 'objek' : 'background'} aktif</span>
                  <button type="button" onClick={() => { onSelectionMaskChange(null, null); onSelectionBrushModeChange('off'); }} className="text-[#b9c8d8] hover:text-white underline">Hapus seleksi</button>
                </div>
                <div className="border-t border-[#394455] pt-2 space-y-2">
                  <div className="text-[10px] font-semibold text-[#dceaff]">Rapikan Seleksi dengan Brush</div>
                  <div className="grid grid-cols-3 gap-1">
                    <button type="button" onClick={() => onSelectionBrushModeChange('add')}
                      className={`rounded px-1.5 py-1.5 text-[9px] border ${selectionBrushMode === 'add' ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200' : 'bg-[#29313d] border-[#465264] text-[#cbd5e1]'}`}>+ Tambah</button>
                    <button type="button" onClick={() => onSelectionBrushModeChange('erase')}
                      className={`rounded px-1.5 py-1.5 text-[9px] border ${selectionBrushMode === 'erase' ? 'bg-rose-500/25 border-rose-400 text-rose-200' : 'bg-[#29313d] border-[#465264] text-[#cbd5e1]'}`}>− Hapus</button>
                    <button type="button" onClick={() => onSelectionBrushModeChange('off')}
                      className={`rounded px-1.5 py-1.5 text-[9px] border ${selectionBrushMode === 'off' ? 'bg-[#475569] border-[#64748b] text-white' : 'bg-[#29313d] border-[#465264] text-[#cbd5e1]'}`}>Selesai</button>
                  </div>
                  <div className="flex items-center justify-between text-[9px] text-[#b8c4d4]">
                    <label htmlFor="selection-brush-size">Ukuran brush</label><span>{selectionBrushSize}px</span>
                  </div>
                  <input id="selection-brush-size" type="range" min="8" max="120" step="2" value={selectionBrushSize}
                    onChange={(e) => onSelectionBrushSizeChange(Number(e.target.value))} className="w-full accent-[#2f80ed]" />
                  <p className="text-[9px] leading-relaxed text-[#9ba9bb]">
                    {selectionBrushMode === 'off' ? 'Pilih Tambah atau Hapus, lalu sapukan kuas pada foto.' : selectionBrushMode === 'add' ? 'Sapukan pada area yang ingin dimasukkan ke seleksi.' : 'Sapukan pada bagian yang tidak ingin ikut terseleksi.'}
                  </p>
                </div>
              </>
            )}
            {photo?.selectionMask && (
              <button type="button" onClick={onRemoveObject} disabled={!photo || isProcessing || isSelecting}
                className="w-full rounded-md bg-rose-500/20 border border-rose-400/50 px-2 py-2 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-40">
                Hapus Objek dari Foto
              </button>
            )}
            {selectionError && <p className="text-[9px] text-rose-300">{selectionError}</p>}
          </section>

          {/* Wedding color presets */}
        <section className="rounded-lg border border-[#3a3037] bg-[#251f25] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#f4dce7]">Wedding Presets</div>
              <div className="text-[9px] text-[#a99aa2] truncate">
                {activePresetName ? `Aktif: ${activePresetName}` : 'Pilih tampilan, lalu edit manual'}
              </div>
            </div>
            <button type="button" onClick={saveCurrentPreset} disabled={!photo || isProcessing}
              className="shrink-0 text-[9px] px-1.5 py-1 rounded bg-[#44313c] hover:bg-[#59404d] text-[#ffe8f1] disabled:opacity-40">
              + Simpan
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {weddingPresets.map((preset) => {
              const isActive = activePresetName === preset.name;
              return (
                <button key={preset.name} type="button" onClick={() => { onApplyPreset(preset.adjustments); setActivePresetName(preset.name); }}
                  disabled={!photo || isProcessing} title={preset.description}
                  className={`relative min-w-0 text-center rounded border px-1 py-1.5 transition-colors disabled:opacity-40 ${isActive ? 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/40' : 'border-[#493943] bg-[#302630] hover:bg-[#493441]'}`}>
                  <span className="block truncate text-[9px] font-medium text-[#f4e5ec]">{preset.name}</span>
                  {isActive && <Check className="absolute top-0.5 right-0.5 w-3 h-3 text-emerald-300" />}
                </button>
              );
            })}
          </div>
          {savedPresets.length > 0 && (
            <div className="pt-1 border-t border-[#493943] space-y-1">
              <div className="text-[9px] uppercase tracking-wide text-[#b9a9b1]">Preset tersimpan</div>
              {savedPresets.map((preset, index) => {
                const isActive = activePresetName === preset.name;
                return (
                  <div key={index} className={`flex items-center gap-1 rounded px-1 ${isActive ? 'bg-emerald-500/10' : ''}`}>
                    <button type="button" onClick={() => { onApplyPreset(preset.adjustments); setActivePresetName(preset.name); }} disabled={!photo || isProcessing}
                      className="flex-1 min-w-0 text-left text-[9px] text-[#f4e5ec] hover:text-white truncate">{preset.name}</button>
                    {isActive && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                    <button type="button" onClick={() => {
                      const next = savedPresets.filter((_, i) => i !== index);
                      setSavedPresets(next);
                      localStorage.setItem('smart-photo-editor-wedding-presets', JSON.stringify(next));
                    }} className="text-[9px] text-[#b9a9b1] hover:text-red-300 px-1" aria-label={`Hapus preset ${preset.name}`}>×</button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Auto Analysis Diagnostics Pill */}
          {photo?.analysis && (
            <div className="rounded-lg bg-[#232328] border border-[#31313a] p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8d8d96]">Analisis Foto</span>
                <span
                  className={`font-medium px-1.5 py-0.5 rounded text-[10px] ${
                    photo.analysis.condition === 'very_dark' ||
                    photo.analysis.condition === 'dark'
                      ? 'bg-amber-500/20 text-amber-300'
                      : photo.analysis.condition === 'very_bright' ||
                          photo.analysis.condition === 'bright'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {photo.analysis.conditionLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#a1a1aa] font-mono text-[10.5px]">
                <span>Luminance: {photo.analysis.meanLuminance}/255</span>
                <span>
                  Target:{' '}
                  <strong className="text-emerald-300">
                    {photo.analysis.estimatedMeanAfter}
                  </strong>
                </span>
              </div>
              {photo.isAutoApplied && (
                <div className="pt-1 border-t border-[#2f2f38] flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#9898a0]">
                    {isAdjustedFromAuto
                      ? 'Diubah manual dari Auto'
                      : 'Auto aktif — slider tetap bebas'}
                  </span>
                  {isAdjustedFromAuto && (
                    <button
                      id="btn-revert-auto"
                      onClick={onRevertToAuto}
                      className="text-[10px] font-medium text-[#68a9ff] hover:text-white underline cursor-pointer shrink-0"
                    >
                      Ke Auto
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-apply-to-all"
              onClick={onApplyToAll}
              disabled={!photo || totalPhotos < 2 || isProcessing}
              className="h-8 rounded-md bg-[#26262c] hover:bg-[#313139] border border-[#363640] text-[11.5px] font-medium text-[#e4e4e7] flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Salin pengaturan foto ini ke semua foto lain"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Apply to All</span>
            </button>
            <button
              id="btn-reset-photo"
              onClick={onReset}
              disabled={!photo || isProcessing}
              className="h-8 rounded-md bg-[#26262c] hover:bg-[#313139] border border-[#363640] text-[11.5px] font-medium text-[#e4e4e7] flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Kembalikan foto ke kondisi awal"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {!photo ? (
          <div className="py-10 text-center text-[12px] text-[#73737d]">
            Unggah atau pilih foto untuk mulai mengatur pencahayaan dan warna.
          </div>
        ) : (
          <>
            {/* Light Group */}
            <section className="pt-2 border-t border-[#2b2b32]">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8d8d96] mb-1">
                Light &amp; Tone
              </h3>
              {lightSliders.map((meta) => (
                <SliderRow
                  key={meta.key}
                  meta={meta}
                  value={photo.adjustments[meta.key]}
                  autoValue={
                    photo.isAutoApplied && photo.autoAdjustments
                      ? photo.autoAdjustments[meta.key]
                      : null
                  }
                  disabled={isProcessing}
                  onChange={(v) => onChangeAdjustment(meta.key, v)}
                  onCommit={onCommitAdjustment}
                  onResetSingle={() => onResetSingleSlider(meta.key)}
                />
              ))}
            </section>

            {/* Color Group */}
            <section className="pt-2 border-t border-[#2b2b32]">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8d8d96] mb-1">
                Color
              </h3>
              {colorSliders.map((meta) => (
                <SliderRow
                  key={meta.key}
                  meta={meta}
                  value={photo.adjustments[meta.key]}
                  autoValue={
                    photo.isAutoApplied && photo.autoAdjustments
                      ? photo.autoAdjustments[meta.key]
                      : null
                  }
                  disabled={isProcessing}
                  onChange={(v) => onChangeAdjustment(meta.key, v)}
                  onCommit={onCommitAdjustment}
                  onResetSingle={() => onResetSingleSlider(meta.key)}
                />
              ))}
            </section>

            {/* Detail Group */}
            <section className="pt-2 border-t border-[#2b2b32]">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8d8d96] mb-1">
                Detail
              </h3>
              {detailSliders.map((meta) => (
                <SliderRow
                  key={meta.key}
                  meta={meta}
                  value={photo.adjustments[meta.key]}
                  autoValue={
                    photo.isAutoApplied && photo.autoAdjustments
                      ? photo.autoAdjustments[meta.key]
                      : null
                  }
                  disabled={isProcessing}
                  onChange={(v) => onChangeAdjustment(meta.key, v)}
                  onCommit={onCommitAdjustment}
                  onResetSingle={() => onResetSingleSlider(meta.key)}
                />
              ))}
            </section>
          </>
        )}
      </div>

      {/* Subtle footer tip */}
      <div className="px-3.5 py-2 border-t border-[#2b2b32] text-[10px] text-[#73737d] flex items-center justify-between">
        <span>Double-click label untuk reset</span>
        <span className="font-mono">Ctrl+Z</span>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden xl:flex h-full">{panelBody}</div>

      {mobileOpen && (
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full shadow-2xl">{panelBody}</div>
        </div>
      )}
    </>
  );
}
