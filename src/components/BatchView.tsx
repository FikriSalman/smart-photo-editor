import { useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Edit3,
  Loader2,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
} from 'lucide-react';
import type { PhotoItem } from '../engine/types';
import { MAX_PHOTOS } from '../engine/types';

interface BatchViewProps {
  photos: PhotoItem[];
  activePhoto: PhotoItem | null;
  isProcessing: boolean;
  onToggleSelect: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onBatchAutoBrightness: () => void;
  onApplyManualToSelected: (mode: 'all' | 'brightness') => void;
  onBatchReset: () => void;
  onEditPhoto: (id: string) => void;
  onUploadClick: () => void;
}

export function BatchView({
  photos,
  activePhoto,
  isProcessing,
  onToggleSelect,
  onSelectAll,
  onBatchAutoBrightness,
  onApplyManualToSelected,
  onBatchReset,
  onEditPhoto,
  onUploadClick,
}: BatchViewProps) {
  const [applyMode, setApplyMode] = useState<'brightness' | 'all'>('all');
  const [previewOriginalMap, setPreviewOriginalMap] = useState<Record<string, boolean>>({});

  const selectedPhotos = photos.filter((p) => p.selectedForBatch);
  const allSelected = photos.length > 0 && selectedPhotos.length === photos.length;

  return (
    <div className="flex-1 min-w-0 bg-[#141416] overflow-y-auto p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-white tracking-tight">
              Batch Photo Editing
            </h2>
            <p className="text-[12.5px] text-[#9898a2] mt-0.5">
              Edit hingga {MAX_PHOTOS} foto sekaligus. Auto Brightness menganalisis pencahayaan setiap foto secara individual.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onSelectAll(!allSelected)}
              disabled={photos.length === 0 || isProcessing}
              className="h-8 px-3 rounded-md bg-[#232329] hover:bg-[#2d2d35] border border-[#34343e] text-[12px] text-[#e4e4e7] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              {allSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#5ca1ff]" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>{allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}</span>
            </button>
            <span className="text-[12px] font-mono tabular-nums px-2.5 py-1 rounded-md bg-[#1f1f24] border border-[#303038] text-[#b4b4bc] whitespace-nowrap shrink-0">
              {selectedPhotos.length}/{photos.length} dipilih
            </span>
          </div>
        </div>

        {/* Batch Action Controls */}
        <div className="rounded-xl bg-[#1c1c20] border border-[#2f2f37] p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Individual Auto Brightness */}
          <div className="rounded-lg bg-[#232328] border border-[#31313a] p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                <Sparkles className="w-4 h-4 text-[#5ca1ff]" />
                <span>Auto Brightness Individual</span>
              </div>
              <p className="text-[11px] text-[#9898a2] mt-1 leading-relaxed">
                Setiap foto terpilih dianalisis histogramnya sendiri sehingga foto gelap dinaikkan &amp; foto terang diturunkan.
              </p>
            </div>
            <button
              id="btn-batch-auto"
              onClick={onBatchAutoBrightness}
              disabled={selectedPhotos.length === 0 || isProcessing}
              className="w-full h-9 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Auto ke {selectedPhotos.length} Foto</span>
            </button>
          </div>

          {/* Copy Manual Settings */}
          <div className="rounded-lg bg-[#232328] border border-[#31313a] p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                <Copy className="w-4 h-4 text-emerald-400" />
                <span>Salin Pengaturan Manual</span>
              </div>
              <p className="text-[11px] text-[#9898a2] mt-1">
                Sumber:{' '}
                <strong className="text-[#e4e4e7]">
                  {activePhoto ? activePhoto.name : 'Pilih foto dulu'}
                </strong>
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  onClick={() => setApplyMode('brightness')}
                  className={`flex-1 py-1 rounded text-[10.5px] font-medium border cursor-pointer transition-colors ${
                    applyMode === 'brightness'
                      ? 'bg-[#2f80ed]/20 border-[#2f80ed] text-[#80b7ff]'
                      : 'bg-[#1a1a1e] border-[#32323a] text-[#a1a1aa]'
                  }`}
                >
                  Hanya Brightness
                </button>
                <button
                  onClick={() => setApplyMode('all')}
                  className={`flex-1 py-1 rounded text-[10.5px] font-medium border cursor-pointer transition-colors ${
                    applyMode === 'all'
                      ? 'bg-[#2f80ed]/20 border-[#2f80ed] text-[#80b7ff]'
                      : 'bg-[#1a1a1e] border-[#32323a] text-[#a1a1aa]'
                  }`}
                >
                  Semua Slider
                </button>
              </div>
            </div>
            <button
              id="btn-batch-apply-manual"
              onClick={() => onApplyManualToSelected(applyMode)}
              disabled={!activePhoto || selectedPhotos.length === 0 || isProcessing}
              className="w-full h-9 rounded-lg bg-[#2d2d36] hover:bg-[#383843] border border-[#3e3e4a] text-white text-[12px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Terapkan ke {selectedPhotos.length} Foto</span>
            </button>
          </div>

          {/* Reset Selected */}
          <div className="rounded-lg bg-[#232328] border border-[#31313a] p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                <RotateCcw className="w-4 h-4 text-amber-400" />
                <span>Reset Batch</span>
              </div>
              <p className="text-[11px] text-[#9898a2] mt-1 leading-relaxed">
                Kembalikan seluruh foto terpilih ke kondisi awal tanpa menghapus file dari sesi ini.
              </p>
            </div>
            <button
              id="btn-batch-reset"
              onClick={onBatchReset}
              disabled={selectedPhotos.length === 0 || isProcessing}
              className="w-full h-9 rounded-lg bg-[#2d2d36] hover:bg-[#383843] border border-[#3e3e4a] text-[#f0f0f3] text-[12px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset {selectedPhotos.length} Foto</span>
            </button>
          </div>
        </div>

        {/* Photo Cards Grid */}
        {photos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#34343e] bg-[#1a1a1e] p-12 text-center">
            <p className="text-[14px] text-[#c4c4cc] mb-3">
              Belum ada foto untuk diedit secara batch.
            </p>
            <button
              onClick={onUploadClick}
              className="h-9 px-4 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              Upload Foto Sekarang
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo) => {
              const showOrig = previewOriginalMap[photo.id] ?? false;
              const isSelected = photo.selectedForBatch;
              const isActive = activePhoto?.id === photo.id;

              return (
                <div
                  key={photo.id}
                  className={`rounded-xl bg-[#1c1c20] border overflow-hidden transition-all ${
                    isSelected
                      ? 'border-[#2f80ed]/70'
                      : 'border-[#2e2e36] opacity-80'
                  }`}
                >
                  <div className="relative aspect-[3/2] bg-[#111113] overflow-hidden">
                    <img
                      src={showOrig ? photo.originalThumbnailUrl : photo.thumbnailUrl}
                      alt={photo.name}
                      className="w-full h-full object-cover"
                    />

                    {/* Checkbox */}
                    <button
                      onClick={() => onToggleSelect(photo.id)}
                      className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#2f80ed] border-[#2f80ed] text-white'
                          : 'bg-black/60 border-white/40 text-transparent hover:border-white'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </button>

                    {/* Compare toggle */}
                    <button
                      onClick={() =>
                        setPreviewOriginalMap((m) => ({
                          ...m,
                          [photo.id]: !m[photo.id],
                        }))
                      }
                      className="absolute top-2.5 right-2.5 px-2 py-1 rounded-md bg-black/70 hover:bg-black/90 text-[10px] font-medium text-white cursor-pointer"
                    >
                      {showOrig ? 'Before' : 'After'}
                    </button>

                    {photo.status === 'processing' && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 text-white text-[12px]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#5ca1ff]" />
                        <span>Menganalisis...</span>
                      </div>
                    )}

                    {/* Lighting badge */}
                    {photo.analysis && (
                      <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] text-[#e5e5e7] inline-flex items-center gap-1">
                        <Sun className="w-3 h-3 text-amber-300" />
                        <span>{photo.analysis.conditionLabel}</span>
                        <span className="font-mono text-[#9898a2]">
                          ({photo.analysis.meanLuminance})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-white truncate">
                        {photo.name}
                      </span>
                      <span
                        className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium ${
                          photo.status === 'auto'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : photo.status === 'edited'
                              ? 'bg-[#2f80ed]/25 text-[#85bbff]'
                              : 'bg-[#2c2c34] text-[#9898a2]'
                        }`}
                      >
                        {photo.status === 'auto'
                          ? 'Auto'
                          : photo.status === 'edited'
                            ? 'Diedit'
                            : photo.status === 'processing'
                              ? 'Proses'
                              : 'Asli'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono bg-[#151518] rounded-md p-2 text-[#a1a1aa]">
                      <div>
                        <span className="block text-[#6e6e78] font-sans">Bright</span>
                        <strong className="text-white">
                          {photo.adjustments.brightness > 0
                            ? `+${photo.adjustments.brightness}`
                            : photo.adjustments.brightness}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[#6e6e78] font-sans">Shadows</span>
                        <strong className="text-white">
                          {photo.adjustments.shadows > 0
                            ? `+${photo.adjustments.shadows}`
                            : photo.adjustments.shadows}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[#6e6e78] font-sans">Highl</span>
                        <strong className="text-white">
                          {photo.adjustments.highlights > 0
                            ? `+${photo.adjustments.highlights}`
                            : photo.adjustments.highlights}
                        </strong>
                      </div>
                    </div>

                    <button
                      onClick={() => onEditPhoto(photo.id)}
                      className={`w-full h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#2f80ed]/18 border-[#2f80ed]/50 text-[#89beff]'
                          : 'bg-[#26262c] hover:bg-[#31313a] border-[#34343e] text-[#d4d4dc]'
                      }`}
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit di Kanvas</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
