import { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type {
  ExportFormat,
  ExportOptions,
  PhotoItem,
} from '../engine/types';
import { formatFileSize } from '../services/exportService';

interface ExportViewProps {
  photos: PhotoItem[];
  activePhoto: PhotoItem | null;
  isExporting: boolean;
  onExportSingle: (photo: PhotoItem, options: ExportOptions) => void;
  onExportBatchZip: (photos: PhotoItem[], options: ExportOptions) => void;
}

const FORMAT_OPTIONS: { value: ExportFormat; label: string; desc: string }[] = [
  { value: 'image/jpeg', label: 'JPG', desc: 'Ukuran ringkas, cocok untuk web & sosmed' },
  { value: 'image/png', label: 'PNG', desc: 'Lossless, menjaga ketajaman & transparansi' },
  { value: 'image/webp', label: 'WEBP', desc: 'Modern, kompresi efisien kualitas tinggi' },
];

export function ExportView({
  photos,
  activePhoto,
  isExporting,
  onExportSingle,
  onExportBatchZip,
}: ExportViewProps) {
  const [format, setFormat] = useState<ExportFormat>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [scope, setScope] = useState<'all' | 'selected'>('all');

  const targetPhotos =
    scope === 'selected' ? photos.filter((p) => p.selectedForBatch) : photos;

  const options: ExportOptions = {
    format,
    quality: quality / 100,
    filePrefix: 'smart_edit_',
  };

  return (
    <div className="flex-1 min-w-0 bg-[#141416] overflow-y-auto p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div>
          <h2 className="text-[20px] font-semibold text-white tracking-tight">
            Export &amp; Download
          </h2>
          <p className="text-[12.5px] text-[#9898a2] mt-0.5">
            Unduh foto satu per satu atau kemas seluruh foto hasil edit ke dalam satu file ZIP pada resolusi asli.
          </p>
        </div>

        {/* Export Configuration Card */}
        <div className="rounded-xl bg-[#1c1c20] border border-[#2f2f37] p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Format Selection */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8d8d96]">
              Format File
            </label>
            <div className="grid grid-cols-3 gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  id={`btn-export-format-${opt.label.toLowerCase()}`}
                  onClick={() => setFormat(opt.value)}
                  className={`py-2.5 rounded-lg border text-[12.5px] font-semibold transition-colors cursor-pointer ${
                    format === opt.value
                      ? 'bg-[#2f80ed]/20 border-[#2f80ed] text-white'
                      : 'bg-[#151518] border-[#303038] text-[#a1a1aa] hover:border-[#464652]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#8d8d96]">
              {FORMAT_OPTIONS.find((f) => f.value === format)?.desc}
            </p>
          </div>

          {/* Quality Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8d8d96]">
                Kualitas Gambar
              </label>
              <span className="font-mono text-[12px] font-semibold text-white">
                {format === 'image/png' ? 'Lossless' : `${quality}%`}
              </span>
            </div>
            <input
              id="slider-export-quality"
              type="range"
              min={50}
              max={100}
              step={1}
              value={quality}
              disabled={format === 'image/png'}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="studio-slider disabled:opacity-40"
              style={{
                background:
                  format === 'image/png'
                    ? '#32323a'
                    : `linear-gradient(90deg, #2f80ed 0%, #2f80ed ${
                        ((quality - 50) / 50) * 100
                      }%, #32323a ${((quality - 50) / 50) * 100}%, #32323a 100%)`,
              }}
            />
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/90 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Resolusi asli dipertahankan (tanpa resize)</span>
            </div>
          </div>

          {/* Batch Download Action */}
          <div className="space-y-2.5 flex flex-col justify-between">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8d8d96] block mb-2">
                Cakupan Batch ZIP
              </label>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setScope('all')}
                  className={`flex-1 py-1.5 rounded-md text-[11.5px] font-medium border cursor-pointer ${
                    scope === 'all'
                      ? 'bg-[#2f80ed]/20 border-[#2f80ed] text-[#80b7ff]'
                      : 'bg-[#151518] border-[#303038] text-[#a1a1aa]'
                  }`}
                >
                  Semua ({photos.length})
                </button>
                <button
                  onClick={() => setScope('selected')}
                  className={`flex-1 py-1.5 rounded-md text-[11.5px] font-medium border cursor-pointer ${
                    scope === 'selected'
                      ? 'bg-[#2f80ed]/20 border-[#2f80ed] text-[#80b7ff]'
                      : 'bg-[#151518] border-[#303038] text-[#a1a1aa]'
                  }`}
                >
                  Terpilih ({photos.filter((p) => p.selectedForBatch).length})
                </button>
              </div>
            </div>

            <button
              id="btn-download-zip"
              onClick={() => onExportBatchZip(targetPhotos, options)}
              disabled={targetPhotos.length === 0 || isExporting}
              className="w-full h-10 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer transition-colors shadow-sm"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              <span>Download ZIP ({targetPhotos.length} Foto)</span>
            </button>
          </div>
        </div>

        {/* Individual Photo List */}
        <div className="rounded-xl bg-[#1c1c20] border border-[#2f2f37] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2b2b32] flex items-center justify-between">
            <span className="text-[13px] font-semibold text-white">
              Download Satu per Satu
            </span>
            {activePhoto && (
              <button
                onClick={() => onExportSingle(activePhoto, options)}
                disabled={isExporting}
                className="text-[11.5px] font-medium text-[#68a9ff] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Foto Aktif</span>
              </button>
            )}
          </div>

          {photos.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[#8d8d96]">
              Belum ada foto untuk diexport.
            </div>
          ) : (
            <div className="divide-y divide-[#282830]">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#222228] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={photo.thumbnailUrl}
                      alt={photo.name}
                      className="w-14 h-10 rounded object-cover bg-[#111113] shrink-0 border border-[#303038]"
                    />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-white truncate flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-[#7e7e88] shrink-0" />
                        <span className="truncate">{photo.name}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#8d8d96] flex items-center gap-2 mt-0.5">
                        <span>
                          {photo.width} × {photo.height} px
                        </span>
                        <span>•</span>
                        <span>{formatFileSize(photo.fileSize)}</span>
                        {photo.status !== 'original' && (
                          <span className="font-sans inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            {photo.status === 'auto' ? 'Auto' : 'Diedit'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => onExportSingle(photo, options)}
                    disabled={isExporting}
                    className="shrink-0 h-8 px-3 rounded-md bg-[#2a2a33] hover:bg-[#2f80ed] border border-[#383844] hover:border-[#2f80ed] text-[11.5px] font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
