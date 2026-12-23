import { useState } from 'react';
import { Download, ImagePlus, LoaderCircle, Sparkles } from 'lucide-react';
import type { PhotoItem } from '../engine/types';
import { upscaleImage } from '../services/upscaleService';

interface UpscaleViewProps {
  photos: PhotoItem[];
  activePhoto: PhotoItem | null;
  onSelectPhoto: (id: string) => void;
}

export function UpscaleView({ photos, activePhoto, onSelectPhoto }: UpscaleViewProps) {
  const [scale, setScale] = useState<2 | 4>(2);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultName, setResultName] = useState('upscaled-photo.png');

  const runUpscale = async () => {
    if (!activePhoto || busy) return;
    setBusy(true);
    setResultUrl((old) => { if (old) URL.revokeObjectURL(old); return null; });
    try {
      const blob = await upscaleImage(activePhoto.originalUrl, scale, setMessage);
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setResultName(`${activePhoto.name.replace(/\.[^.]+$/, '')}-${scale}x.png`);
      setMessage('Selesai. Hasil siap diunduh.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Upscale gagal. Coba lagi di browser yang mendukung WebGPU.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex-1 min-w-0 overflow-y-auto bg-[#171719] p-5 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold uppercase tracking-widest"><Sparkles className="w-4 h-4" /> AI Image Enhancement</div>
          <h1 className="text-2xl font-semibold text-white mt-2">AI Upscale Resolusi Foto</h1>
          <p className="text-sm text-[#9999a3] mt-2">Perbesar foto dengan model AI yang berjalan di browser. Tidak menggunakan API berbayar.</p>
        </header>
        <div className="rounded-xl border border-[#33333b] bg-[#202025] p-4 space-y-3">
          <label className="text-xs text-[#aaaab4]">Pilih foto dari sesi (maksimal 10 foto)</label>
          {photos.length ? <select value={activePhoto?.id ?? ''} onChange={(e) => onSelectPhoto(e.target.value)} className="w-full rounded-lg bg-[#151518] border border-[#393941] px-3 py-2.5 text-sm text-white">
            {photos.map((photo) => <option key={photo.id} value={photo.id}>{photo.name} · {photo.width} × {photo.height}</option>)}
          </select> : <div className="text-sm text-amber-300 flex items-center gap-2"><ImagePlus className="w-4 h-4" /> Unggah foto terlebih dahulu melalui menu Upload Images.</div>}
          {activePhoto && <p className="text-xs text-[#858590]">Resolusi asli: {activePhoto.width.toLocaleString()} × {activePhoto.height.toLocaleString()} px. File asli digunakan sebagai sumber.</p>}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {([2, 4] as const).map((value) => <button key={value} onClick={() => setScale(value)} className={`rounded-xl border p-4 text-left transition-colors ${scale === value ? 'border-blue-500 bg-blue-500/10' : 'border-[#36363e] bg-[#202025] hover:border-[#555560]'}`}>
            <div className="text-lg font-semibold text-white">{value}×</div>
            <div className="text-xs text-[#9999a3] mt-1">{value === 2 ? 'Peningkatan resolusi satu tahap' : 'Peningkatan bertahap dua kali 2×'}</div>
          </button>)}
        </div>
        {activePhoto && <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl overflow-hidden border border-[#36363e] bg-[#202025]">
            <div className="px-3 py-2 text-xs text-[#aaaab4] border-b border-[#36363e]">Foto asli</div>
            <img src={activePhoto.originalUrl} alt="Foto asli" className="w-full max-h-[360px] object-contain bg-[#111113]" />
          </div>
          <div className="rounded-xl overflow-hidden border border-[#36363e] bg-[#202025]">
            <div className="px-3 py-2 text-xs text-[#aaaab4] border-b border-[#36363e]">Hasil AI</div>
            {resultUrl ? <img src={resultUrl} alt="Hasil upscale AI" className="w-full max-h-[360px] object-contain bg-[#111113]" /> : <div className="h-[220px] flex items-center justify-center text-sm text-[#777782]">Hasil upscale akan tampil di sini</div>}
          </div>
        </div>}
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={!activePhoto || busy} onClick={() => void runUpscale()} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white">
            {busy ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? 'Memproses…' : `Mulai AI Upscale ${scale}×`}
          </button>
          {resultUrl && <a href={resultUrl} download={resultName} className="inline-flex items-center gap-2 rounded-lg border border-[#44444d] px-4 py-3 text-sm text-white hover:bg-[#292930]"><Download className="w-4 h-4" /> Unduh PNG</a>}
        </div>
        {message && <p role="status" className="text-xs text-[#a9b7ca]">{message}</p>}
        <p className="text-xs text-[#777782] leading-relaxed">Catatan: model AI diunduh saat pertama kali digunakan dan dapat memerlukan memori/GPU besar. Fitur ini berjalan lokal setelah model tersedia. Hasil 4× diproses melalui dua tahap 2×; periksa hasil sebelum digunakan.</p>
      </div>
    </section>
  );
}
