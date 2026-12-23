import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Download, Eye, EyeOff, ImagePlus, Layers, Minus, Plus, Trash2, ArrowDown, ArrowUp, Paintbrush, Eraser } from 'lucide-react';

type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'soft-light' | 'hard-light';
interface LayerItem {
  id: string; name: string; url: string; image: HTMLImageElement;
  opacity: number; visible: boolean; blend: BlendMode; mask: HTMLCanvasElement;
}
const BLENDS: { value: BlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' }, { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' }, { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' }, { value: 'lighten', label: 'Lighten' },
  { value: 'soft-light', label: 'Soft Light' }, { value: 'hard-light', label: 'Hard Light' },
];
export function LayersMaskView() {
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<'paint' | 'erase'>('erase');
  const [brushSize, setBrushSize] = useState(48);
  const [maskEnabled, setMaskEnabled] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layersRef = useRef<LayerItem[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const active = layers.find((layer) => layer.id === selected) ?? null;

  const renderComposite = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || layers.length === 0) return;
    const width = Math.max(...layers.map((l) => l.image.naturalWidth));
    const height = Math.max(...layers.map((l) => l.image.naturalHeight));
    const scale = Math.min(1, 1800 / Math.max(width, height));
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    [...layers].reverse().forEach((layer) => {
      if (!layer.visible) return;
      const layerCanvas = document.createElement('canvas');
      layerCanvas.width = canvas.width; layerCanvas.height = canvas.height;
      const layerCtx = layerCanvas.getContext('2d');
      if (!layerCtx) return;
      layerCtx.drawImage(layer.image, 0, 0, canvas.width, canvas.height);
      if (maskEnabled) {
        layerCtx.globalCompositeOperation = 'destination-in';
        layerCtx.drawImage(layer.mask, 0, 0, canvas.width, canvas.height);
      }
      ctx.save(); ctx.globalAlpha = layer.opacity / 100; ctx.globalCompositeOperation = layer.blend;
      ctx.drawImage(layerCanvas, 0, 0); ctx.restore();
    });
  }, [layers, maskEnabled]);

  useEffect(() => { renderComposite(); }, [renderComposite]);

  useEffect(() => { layersRef.current = layers; }, [layers]);
  useEffect(() => () => { layersRef.current.forEach((layer) => URL.revokeObjectURL(layer.url)); }, []);

  const addFiles = async (files: FileList | File[]) => {
    const accepted = Array.from(files).filter((file) => file.type.startsWith('image/'));
    for (const file of accepted) {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await new Promise<void>((resolve) => { image.onload = () => resolve(); image.onerror = () => resolve(); });
      if (!image.naturalWidth) { URL.revokeObjectURL(url); continue; }
      const mask = document.createElement('canvas');
      mask.width = image.naturalWidth; mask.height = image.naturalHeight;
      const ctx = mask.getContext('2d');
      if (ctx) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, mask.width, mask.height); }
      const layer: LayerItem = { id: crypto.randomUUID(), name: file.name, url, image, opacity: 100, visible: true, blend: 'source-over', mask };
      setLayers((prev) => [layer, ...prev]);
      setSelected(layer.id);
    }
  };

  const updateLayer = (id: string, patch: Partial<LayerItem>) => setLayers((prev) => prev.map((layer) => layer.id === id ? { ...layer, ...patch } : layer));
  const removeLayer = (id: string) => {
    const target = layers.find((layer) => layer.id === id);
    if (target) URL.revokeObjectURL(target.url);
    const next = layers.filter((layer) => layer.id !== id);
    setLayers(next); if (selected === id) setSelected(next[0]?.id ?? null);
  };
  const moveLayer = (id: string, direction: -1 | 1) => setLayers((prev) => {
    const index = prev.findIndex((layer) => layer.id === id); const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= prev.length) return prev;
    const next = [...prev]; [next[index], next[nextIndex]] = [next[nextIndex], next[index]]; return next;
  });

  const paintMask = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!active || !drawingRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const canvas = event.currentTarget;
    const x = (event.clientX - rect.left) / rect.width * active.mask.width;
    const y = (event.clientY - rect.top) / rect.height * active.mask.height;
    const ctx = active.mask.getContext('2d');
    if (!ctx) return;
    ctx.save(); ctx.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, brushSize / 2 * (active.mask.width / rect.width), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    setLayers((prev) => [...prev]);
  };

  const exportMerged = () => {
    const canvas = canvasRef.current; if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'smart-photo-editor-layers.png'; anchor.click(); URL.revokeObjectURL(url);
    }, 'image/png');
  };

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row bg-[#151518] overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col p-4 gap-3">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold text-white">Layers &amp; Mask</h2><p className="text-xs text-[#888891]">Susun gambar, atur blending, dan edit mask secara non-destruktif.</p></div>
          <div className="flex gap-2">
            <label className="inline-flex items-center gap-2 rounded-lg bg-[#2f80ed] hover:bg-[#2471d7] px-3 py-2 text-xs font-semibold text-white cursor-pointer"><ImagePlus size={15}/> Tambah Layer<input id="layer-add-input" type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.currentTarget.value = ''; }}/></label>
            <button onClick={exportMerged} disabled={!layers.length} className="inline-flex items-center gap-2 rounded-lg bg-[#292930] hover:bg-[#363640] disabled:opacity-40 px-3 py-2 text-xs text-white"><Download size={15}/> Gabungkan &amp; Export</button>
          </div>
        </div>
        <div ref={stageRef} className="relative flex-1 min-h-[260px] rounded-xl border border-[#33333b] bg-[linear-gradient(45deg,#24242a_25%,transparent_25%),linear-gradient(-45deg,#24242a_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#24242a_75%),linear-gradient(-45deg,transparent_75%,#24242a_75%)] [background-size:24px_24px] [background-position:0_0,0_12px,12px_-12px,-12px_0] flex items-center justify-center overflow-hidden">
          {layers.length === 0 ? <div className="text-center text-[#85858f]"><Layers size={36} className="mx-auto mb-3 opacity-50"/><p className="text-sm font-medium">Belum ada layer</p><p className="text-xs mt-1">Tambahkan dua atau lebih gambar untuk mulai menggabungkan.</p></div> : <>
            <canvas ref={canvasRef} className="max-w-full max-h-full object-contain shadow-2xl"/>
            {active && <canvas
              width={canvasRef.current?.width || active.image.naturalWidth} height={canvasRef.current?.height || active.image.naturalHeight}
              className="absolute max-w-full max-h-full object-contain opacity-0 touch-none cursor-crosshair"
              style={{ width: canvasRef.current?.clientWidth, height: canvasRef.current?.clientHeight, top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
              onPointerDown={(e) => { drawingRef.current = true; e.currentTarget.setPointerCapture(e.pointerId); paintMask(e); }}
              onPointerMove={paintMask} onPointerUp={() => { drawingRef.current = false; }} onPointerCancel={() => { drawingRef.current = false; }}
            />}
          </>}
        </div>
        <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-[#888891]">
          <span>{layers.length} layer · Proses lokal di perangkat</span>
          <label className="flex items-center gap-2"><input type="checkbox" checked={maskEnabled} onChange={(e) => setMaskEnabled(e.target.checked)}/> Aktifkan mask pada preview/export</label>
        </div>
      </div>
      <aside className="w-full lg:w-[310px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#303038] bg-[#1b1b20] flex flex-col min-h-0">
        <div className="p-3 border-b border-[#303038] flex items-center justify-between"><span className="text-xs font-semibold text-white">Daftar Layer</span><button onClick={() => document.getElementById('layer-add-input')?.click()} className="text-[#8abaff] text-xs">Tambah</button></div>
        <div className="p-2 flex-1 min-h-[120px] overflow-y-auto space-y-1">
          {layers.map((layer, index) => <div key={layer.id} onClick={() => setSelected(layer.id)} className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer border ${selected === layer.id ? 'bg-[#273449] border-[#397ec9]' : 'bg-[#24242a] border-transparent hover:border-[#45454f]'}`}>
            <button onClick={(e) => { e.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }); }} className="text-[#a0a0aa]"><span className="sr-only">Toggle visibility</span>{layer.visible ? <Eye size={15}/> : <EyeOff size={15}/>}</button>
            <img src={layer.url} className="w-9 h-9 rounded object-cover bg-[#111]" alt=""/>
            <span className="flex-1 min-w-0 text-xs text-[#e3e3e8] truncate">{layer.name}</span>
            <button title="Naikkan layer" onClick={(e) => { e.stopPropagation(); moveLayer(layer.id, -1); }} disabled={index === 0} className="text-[#898994] disabled:opacity-25"><ArrowUp size={13}/></button>
            <button title="Turunkan layer" onClick={(e) => { e.stopPropagation(); moveLayer(layer.id, 1); }} disabled={index === layers.length - 1} className="text-[#898994] disabled:opacity-25"><ArrowDown size={13}/></button>
            <button title="Hapus layer" onClick={(e) => { e.stopPropagation(); removeLayer(layer.id); }} className="text-[#e47b7b]"><Trash2 size={14}/></button>
          </div>)}
        </div>
        {active && <div className="p-3 border-t border-[#303038] space-y-4 overflow-y-auto">
          <div><div className="flex justify-between text-xs mb-2"><label className="text-[#bcbcc5]">Opacity</label><span className="text-white tabular-nums">{active.opacity}%</span></div><input type="range" min="0" max="100" value={active.opacity} onChange={(e) => updateLayer(active.id, { opacity: Number(e.target.value) })} className="w-full accent-[#438fe9]"/></div>
          <div><label className="block text-xs text-[#bcbcc5] mb-2">Blend Mode</label><select value={active.blend} onChange={(e) => updateLayer(active.id, { blend: e.target.value as BlendMode })} className="w-full rounded-lg bg-[#292930] border border-[#41414a] p-2 text-xs text-white">{BLENDS.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></div>
          <div className="border-t border-[#33333b] pt-3 space-y-3">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold text-white">Layer Mask</span><span className="text-[10px] text-[#85858f]">Brush {brushSize}px</span></div>
            <div className="flex gap-2"><button onClick={() => setTool('erase')} className={`flex-1 flex justify-center items-center gap-2 rounded-lg py-2 text-xs ${tool === 'erase' ? 'bg-[#3a4d65] text-white' : 'bg-[#292930] text-[#aaa]'}`}><Eraser size={14}/> Sembunyikan</button><button onClick={() => setTool('paint')} className={`flex-1 flex justify-center items-center gap-2 rounded-lg py-2 text-xs ${tool === 'paint' ? 'bg-[#3a4d65] text-white' : 'bg-[#292930] text-[#aaa]'}`}><Paintbrush size={14}/> Tampilkan</button></div>
            <input aria-label="Ukuran brush mask" type="range" min="5" max="180" value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="w-full accent-[#438fe9]"/>
            <p className="text-[10px] leading-relaxed text-[#85858f]">Pilih layer lalu sapukan brush pada area kanvas untuk menyembunyikan atau menampilkan bagian gambar. Mask tidak menghapus piksel asli.</p>
            <button onClick={() => { const ctx = active.mask.getContext('2d'); if (ctx) { ctx.clearRect(0,0,active.mask.width,active.mask.height); ctx.fillStyle='#fff'; ctx.fillRect(0,0,active.mask.width,active.mask.height); setLayers((prev)=>[...prev]); } }} className="text-[11px] text-[#8abaff] hover:underline">Reset mask layer</button>
          </div>
        </div>}
        <div className="p-3 border-t border-[#303038] text-[10px] text-[#777781]">Urutan daftar: layer paling atas berada di depan. Ekspor menghasilkan satu PNG gabungan.</div>
      </aside>
    </section>
  );
}
