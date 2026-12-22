import { Edit3, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { MAX_PHOTOS, type PhotoItem } from '../engine/types';
import { formatFileSize } from '../services/exportService';

interface PhotosGridViewProps {
  photos: PhotoItem[];
  activePhotoId: string | null;
  mode: 'upload' | 'photos';
  isLoadingSamples: boolean;
  onSelectPhoto: (id: string) => void;
  onDeletePhoto: (id: string) => void;
  onUploadClick: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSamples: () => void;
}

export function PhotosGridView({
  photos,
  activePhotoId,
  mode,
  isLoadingSamples,
  onSelectPhoto,
  onDeletePhoto,
  onUploadClick,
  onFilesDropped,
  onLoadSamples,
}: PhotosGridViewProps) {
  const canAddMore = photos.length < MAX_PHOTOS;

  return (
    <div
      className="flex-1 min-w-0 bg-[#141416] overflow-y-auto p-4 sm:p-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) onFilesDropped(e.dataTransfer.files);
      }}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-white tracking-tight">
              {mode === 'upload' ? 'Upload Images' : 'My Photos'}
            </h2>
            <p className="text-[12.5px] text-[#9898a2] mt-0.5">
              {photos.length}/{MAX_PHOTOS} foto terunggah • Format JPG, JPEG, PNG, WEBP
            </p>
          </div>
          {photos.length < MAX_PHOTOS && (
            <div className="flex items-center gap-2">
              <button
                onClick={onLoadSamples}
                disabled={isLoadingSamples}
                className="h-9 px-3.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-[#34343e] text-[#e4e4e7] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#66a7ff]" />
                <span>Foto Contoh</span>
              </button>
              <button
                onClick={onUploadClick}
                className="h-9 px-4 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Pilih Foto</span>
              </button>
            </div>
          )}
        </div>

        {/* Dedicated dropzone banner for Upload mode or when empty */}
        {(mode === 'upload' || photos.length === 0) && canAddMore && (
          <div
            onClick={onUploadClick}
            className="rounded-2xl border-2 border-dashed border-[#383844] hover:border-[#2f80ed] bg-[#1a1a1f] hover:bg-[#1e1e26] transition-colors p-8 sm:p-10 text-center cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl bg-[#2f80ed]/18 text-[#66a7ff] mx-auto mb-3 flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-[15px] font-semibold text-white">
              Tarik &amp; lepaskan foto ke sini atau klik untuk memilih
            </p>
            <p className="text-[12px] text-[#9898a2] mt-1">
              Slot tersedia: <strong className="text-white">{MAX_PHOTOS - photos.length}</strong> dari {MAX_PHOTOS} foto • JPG, JPEG, PNG, WEBP
            </p>
          </div>
        )}

        {/* Photos Grid */}
        {photos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo, index) => {
              const active = photo.id === activePhotoId;
              return (
                <div
                  key={photo.id}
                  className={`group rounded-xl bg-[#1c1c20] border overflow-hidden transition-all ${
                    active ? 'border-[#2f80ed]' : 'border-[#2f2f37] hover:border-[#464652]'
                  }`}
                >
                  <div
                    onClick={() => onSelectPhoto(photo.id)}
                    className="relative aspect-[3/2] bg-[#111113] cursor-pointer overflow-hidden"
                  >
                    <img
                      src={photo.thumbnailUrl}
                      alt={photo.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                      #{index + 1}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePhoto(photo.id);
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-md bg-black/75 hover:bg-red-600 text-white opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Hapus foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-white truncate">
                        {photo.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-[#8d8d96] mt-0.5">
                        {photo.width}×{photo.height} • {formatFileSize(photo.fileSize)}
                      </div>
                    </div>
                    <button
                      onClick={() => onSelectPhoto(photo.id)}
                      className="shrink-0 h-7 px-2.5 rounded-md bg-[#282830] hover:bg-[#2f80ed] text-[11px] font-medium text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {canAddMore && (
              <button
                onClick={onUploadClick}
                className="rounded-xl border border-dashed border-[#383844] hover:border-[#2f80ed] bg-[#19191d] hover:bg-[#202028] min-h-[210px] flex flex-col items-center justify-center gap-2 text-[#8d8d96] hover:text-[#7cb4ff] transition-colors cursor-pointer"
              >
                <Plus className="w-7 h-7" />
                <span className="text-[12.5px] font-medium">
                  Tambah Foto ({MAX_PHOTOS - photos.length} slot)
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
