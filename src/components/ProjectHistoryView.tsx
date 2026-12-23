import { Clock3, History, RotateCcw } from 'lucide-react';
import type { PhotoItem } from '../engine/types';

interface ProjectHistoryViewProps {
  photo: PhotoItem | null;
  onRestore: (index: number) => void;
}

export function ProjectHistoryView({ photo, onRestore }: ProjectHistoryViewProps) {
  if (!photo) {
    return <main className="flex-1 min-w-0 grid place-items-center bg-[#151518] text-center p-8">
      <div><History className="w-10 h-10 mx-auto mb-3 text-[#555560]" /><h2 className="text-sm font-semibold text-white">Belum ada proyek</h2><p className="text-xs text-[#858590] mt-1">Unggah foto untuk mulai membuat riwayat edit.</p></div>
    </main>;
  }

  return (
    <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[#151518] p-5 lg:p-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[#2f80ed]/15 text-[#75b1ff] grid place-items-center"><History className="w-5 h-5" /></div>
          <div><h1 className="text-lg font-semibold text-white">Project History</h1><p className="text-xs text-[#8c8c96]">Riwayat perubahan tersimpan otomatis bersama proyek di perangkat ini.</p></div>
        </div>
        <div className="rounded-xl border border-[#303038] bg-[#1d1d22] p-4 mb-4">
          <div className="text-sm font-medium text-white truncate">{photo.name}</div>
          <div className="text-[11px] text-[#858590] mt-1">{photo.history.length} langkah riwayat · {photo.width} × {photo.height} px</div>
        </div>
        <div className="space-y-2">
          {[...photo.history].map((snapshot, index) => {
            const active = index === photo.historyIndex;
            const previous = photo.history[index - 1];
            const changed = previous
              ? Object.keys(snapshot).filter((key) => snapshot[key as keyof typeof snapshot] !== previous[key as keyof typeof previous])
              : [];
            return (
              <div key={index} className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${active ? 'border-[#2f80ed]/70 bg-[#1b2a3d]' : 'border-[#303038] bg-[#1d1d22] hover:bg-[#24242a]'}`}>
                <div className="w-8 h-8 rounded-lg bg-[#2a2a31] grid place-items-center text-[#a5a5af]"><Clock3 className="w-4 h-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white">{index === 0 ? 'Kondisi awal' : `Langkah edit ${index}`}</div>
                  <div className="text-[10px] text-[#858590] truncate mt-0.5">{changed.length ? changed.join(' · ') : 'Foto asli / tidak ada perubahan adjustment'}</div>
                </div>
                {active ? <span className="text-[10px] text-[#7db7ff] px-2 py-1 rounded bg-[#2f80ed]/15">Aktif</span> : (
                  <button onClick={() => onRestore(index)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#41414b] px-2.5 py-1.5 text-[10px] text-[#c7c7d0] hover:text-white hover:border-[#2f80ed]">
                    <RotateCcw className="w-3 h-3" /> Pulihkan
                  </button>
                )}
              </div>
            );
          }).reverse()}
        </div>
        <p className="text-[10px] text-[#73737d] mt-4">Riwayat adjustment mengikuti batas Undo/Redo aplikasi. Perubahan seleksi AI juga disimpan pada proyek.</p>
      </div>
    </main>
  );
}
