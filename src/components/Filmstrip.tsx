import {
  AlertCircle,
  Check,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { BatchProgress, PhotoItem } from '../engine/types';
import { MAX_PHOTOS } from '../engine/types';

interface FilmstripProps {
  photos: PhotoItem[];
  activePhotoId: string | null;
  batchProgress: BatchProgress;
  showBatchChecks?: boolean;
  onSelectPhoto: (id: string) => void;
  onDeletePhoto: (id: string) => void;
  onToggleBatchSelect: (id: string) => void;
  onUploadClick: () => void;
}

const STATUS_META = {
  original: { label: 'Asli', cls: 'bg-[#2c2c33] text-[#b4b4bc]' },
  auto: { label: 'Auto', cls: 'bg-emerald-500/20 text-emerald-300' },
  edited: { label: 'Diedit', cls: 'bg-[#2f80ed]/25 text-[#85bbff]' },
  processing: { label: 'Proses', cls: 'bg-amber-500/20 text-amber-300' },
  error: { label: 'Error', cls: 'bg-red-500/20 text-red-300' },
};

export function Filmstrip({
  photos,
  activePhotoId,
  batchProgress,
  showBatchChecks = false,
  onSelectPhoto,
  onDeletePhoto,
  onToggleBatchSelect,
  onUploadClick,
}: FilmstripProps) {
  const canAddMore = photos.length < MAX_PHOTOS;
  const pct =
    batchProgress.total > 0
      ? Math.round((batchProgress.current / batchProgress.total) * 100)
      : 0;

  return (
    <footer className="shrink-0 bg-[#1a1a1d] border-t border-[#2e2e34] px-3 py-2 flex flex-col gap-1.5 z-20 no-select">
      {/* Top status bar: count + batch progress */}
      <div className="flex items-center justify-between gap-3 text-[11px] min-h-[18px]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-medium text-[#d4d4dc]">
            Galeri Sesi{' '}
            <span className="font-mono tabular-nums text-[#7cb4ff]">
              {photos.length}/{MAX_PHOTOS}
            </span>{' '}
            <span className="text-[#7e7e88]">foto</span>
          </span>

          {photos.length > 0 && (
            <span className="hidden sm:inline text-[#6e6e78]">
              Klik thumbnail untuk mengedit secara terpisah
            </span>
          )}
        </div>

        {batchProgress.active && (
          <div className="flex items-center gap-2 min-w-0 max-w-[340px] flex-1 justify-end">
            <Loader2 className="w-3.5 h-3.5 text-[#5ca1ff] animate-spin shrink-0" />
            <span className="text-[#c4c4cc] truncate text-[11px]">
              {batchProgress.label} ({batchProgress.current}/{batchProgress.total})
            </span>
            <div className="w-24 sm:w-32 h-1.5 rounded-full bg-[#2a2a31] overflow-hidden shrink-0">
              <div
                className="h-full bg-[#2f80ed] transition-all duration-200 rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono tabular-nums text-[10px] text-[#8d8d96] w-8 text-right">
              {pct}%
            </span>
          </div>
        )}
      </div>

      {/* Horizontal Thumbnail Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-h-[76px]">
        {photos.map((photo, index) => {
          const isActive = photo.id === activePhotoId;
          const status = STATUS_META[photo.status];

          return (
            <div
              key={photo.id}
              onClick={() => onSelectPhoto(photo.id)}
              className={`group relative shrink-0 w-[108px] h-[72px] rounded-lg overflow-hidden border transition-all cursor-pointer bg-[#141416] ${
                isActive
                  ? 'border-[#2f80ed] ring-1 ring-[#2f80ed]/60'
                  : 'border-[#303038] hover:border-[#4b4b57]'
              }`}
              title={`${photo.name} (${photo.width}×${photo.height})`}
            >
              <img
                src={photo.thumbnailUrl}
                alt={photo.name}
                className="w-full h-full object-cover block"
                draggable={false}
              />

              {/* Dark bottom gradient for readable label */}
              <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none" />

              {/* Top-left index or batch checkbox */}
              {showBatchChecks ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBatchSelect(photo.id);
                  }}
                  className={`absolute top-1.5 left-1.5 w-4.5 h-4.5 rounded flex items-center justify-center border transition-colors ${
                    photo.selectedForBatch
                      ? 'bg-[#2f80ed] border-[#2f80ed] text-white'
                      : 'bg-black/60 border-white/40 text-transparent hover:border-white'
                  }`}
                  title="Pilih untuk Batch Editing"
                >
                  <Check className="w-3 h-3" strokeWidth={3} />
                </button>
              ) : (
                <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded bg-black/65 text-[9px] font-mono text-[#e4e4e7]">
                  {index + 1}
                </span>
              )}

              {/* Delete button on hover */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeletePhoto(photo.id);
                }}
                className="absolute top-1 right-1 w-5 h-5 rounded bg-black/75 text-[#d4d4dc] hover:bg-red-600 hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all flex items-center justify-center cursor-pointer"
                title="Hapus foto ini"
                aria-label={`Hapus ${photo.name}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>

              {/* Processing overlay */}
              {photo.status === 'processing' && (
                <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-[#5ca1ff] animate-spin" />
                </div>
              )}

              {photo.status === 'error' && (
                <div className="absolute inset-0 bg-red-950/60 flex items-center justify-center">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                </div>
              )}

              {/* Bottom row: filename + status pill */}
              <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between gap-1">
                <span className="text-[9px] text-[#e5e5e7] truncate font-medium">
                  {photo.name}
                </span>
                <span
                  className={`shrink-0 inline-flex items-center gap-0.5 text-[8.5px] font-medium px-1 py-0.2 rounded ${status.cls}`}
                >
                  {photo.status === 'auto' && <Sparkles className="w-2 h-2" />}
                  {status.label}
                </span>
              </div>
            </div>
          );
        })}

        {/* Add photo slot */}
        {canAddMore && (
          <button
            id="btn-filmstrip-add"
            onClick={onUploadClick}
            className="shrink-0 w-[96px] h-[72px] rounded-lg border border-dashed border-[#3b3b45] hover:border-[#2f80ed] bg-[#1f1f24] hover:bg-[#25252d] text-[#8d8d96] hover:text-[#7cb4ff] transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer"
            title={`Tambah foto (${MAX_PHOTOS - photos.length} slot tersisa)`}
          >
            <Plus className="w-4 h-4" />
            <span className="text-[10px] font-medium">Tambah</span>
          </button>
        )}

        {photos.length === 0 && (
          <div className="text-[12px] text-[#73737d] pl-2">
            Belum ada foto. Unggah hingga {MAX_PHOTOS} foto (JPG, JPEG, PNG, WEBP).
          </div>
        )}
      </div>
    </footer>
  );
}
