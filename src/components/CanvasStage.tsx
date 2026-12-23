import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  Maximize2,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MAX_PHOTOS,
  type PhotoItem,
} from '../engine/types';
import { applyAdjustmentsToPixels, computeHistograms, inpaintPixels } from '../engine/imageProcessor';
import { extractImageDataFromImage, loadImageElement } from '../services/exportService';

interface CanvasStageProps {
  photo: PhotoItem | null;
  photoIndex: number;
  totalPhotos: number;
  canGoPrev: boolean;
  canGoNext: boolean;
  isLoadingSamples: boolean;
  onPrev: () => void;
  onNext: () => void;
  onUploadClick: () => void;
  onFilesDropped: (files: FileList | File[]) => void;
  onLoadSamples: () => void;
  onLiveHistogram: (
    lum: number[],
    rgb: { r: number[]; g: number[]; b: number[] },
  ) => void;
  selectionBrushMode: 'add' | 'erase' | 'off';
  selectionBrushSize: number;
  onSelectionMaskEdit: (mask: Uint8Array) => void;
  onObjectRemovalProcessingChange: (processing: boolean, usedFallback?: boolean) => void;
}

export function CanvasStage({
  photo,
  photoIndex,
  totalPhotos,
  canGoPrev,
  canGoNext,
  isLoadingSamples,
  onPrev,
  onNext,
  onUploadClick,
  onFilesDropped,
  onLoadSamples,
  onLiveHistogram,
  selectionBrushMode,
  selectionBrushSize,
  onSelectionMaskEdit,
  onObjectRemovalProcessingChange,
}: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editedCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const selectionCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceDataRef = useRef<{ id: string; imageData: ImageData } | null>(null);
  const histTimerRef = useRef<number | null>(null);
  const brushMaskRef = useRef<Uint8Array | null>(null);
  const brushLastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [compareMode, setCompareMode] = useState<'off' | 'split' | 'before'>('off');
  const [splitPos, setSplitPos] = useState(50); // percentage 0..100
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  const [zoom, setZoom] = useState<number>(1);
  const [fitScale, setFitScale] = useState<number>(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [isFileDragging, setIsFileDragging] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 800, h: 600 });
  const [canvasReadyId, setCanvasReadyId] = useState<string | null>(null);
  const [holdBefore, setHoldBefore] = useState(false);
  const [inpaintedPreviewPixels, setInpaintedPreviewPixels] = useState<Uint8ClampedArray | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = sourceDataRef.current;
    if (!photo || canvasReadyId !== photo.id || !photo.objectRemovalMask || !cached) {
      setInpaintedPreviewPixels(null);
      onObjectRemovalProcessingChange(false);
      return;
    }
    setInpaintedPreviewPixels(null);
    onObjectRemovalProcessingChange(true);
    void import('../services/lamaInpaintingService').then(({ lamaInpaintImageData }) =>
      lamaInpaintImageData(cached.imageData, photo.objectRemovalMask!)
    ).then((pixels) => {
      if (!cancelled) setInpaintedPreviewPixels(pixels);
      if (!cancelled) onObjectRemovalProcessingChange(false);
    }).catch(() => {
      if (!cancelled) setInpaintedPreviewPixels(
        inpaintPixels(cached.imageData.data, cached.imageData.width, cached.imageData.height, photo.objectRemovalMask!)
      );
      if (!cancelled) onObjectRemovalProcessingChange(false, true);
    });
    return () => { cancelled = true; };
  }, [photo?.id, photo?.objectRemovalMask, canvasReadyId, onObjectRemovalProcessingChange]);

  // Track container dimensions for Fit-to-Screen math
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          w: entry.contentRect.width,
          h: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Recompute Fit-to-Screen scale when photo or stage changes
  useEffect(() => {
    if (!photo) return;
    const padding = 48;
    const availW = Math.max(120, stageSize.w - padding);
    const availH = Math.max(120, stageSize.h - padding);
    const sx = availW / photo.previewWidth;
    const sy = availH / photo.previewHeight;
    const computedFit = Math.min(sx, sy, 1);
    setFitScale(computedFit);
  }, [photo?.id, photo?.previewWidth, photo?.previewHeight, stageSize.w, stageSize.h]);

  // Reset zoom/pan when switching photos
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [photo?.id]);

  // Load original preview ImageData once per photo for ultra-fast real-time slider updates
  useEffect(() => {
    let cancelled = false;
    if (!photo) {
      sourceDataRef.current = null;
      setCanvasReadyId(null);
      return;
    }

    if (sourceDataRef.current?.id === photo.id) {
      setCanvasReadyId(photo.id);
      return;
    }

    (async () => {
      try {
        const img = await loadImageElement(photo.previewUrl);
        if (cancelled) return;
        const imgData = extractImageDataFromImage(img);
        sourceDataRef.current = { id: photo.id, imageData: imgData };

        // Paint untouched original onto the comparison canvas
        const origCanvas = originalCanvasRef.current;
        if (origCanvas) {
          origCanvas.width = imgData.width;
          origCanvas.height = imgData.height;
          const oCtx = origCanvas.getContext('2d');
          oCtx?.putImageData(imgData, 0, 0);
        }

        setCanvasReadyId(photo.id);
      } catch {
        // Ignore transient decode failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [photo?.id, photo?.previewUrl]);

  // Show a translucent overlay so the user can inspect the AI-selected region.
  useEffect(() => {
    const canvas = selectionCanvasRef.current;
    if (!canvas || !photo) return;
    const mask = photo.selectionMask;
    if (!mask || mask.length !== photo.previewWidth * photo.previewHeight) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    canvas.width = photo.previewWidth;
    canvas.height = photo.previewHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = new Uint8ClampedArray(mask.length * 4);
    for (let i = 0; i < mask.length; i++) {
      pixels[i * 4] = 48;
      pixels[i * 4 + 1] = 150;
      pixels[i * 4 + 2] = 255;
      pixels[i * 4 + 3] = Math.round(mask[i] * 0.38);
    }
    ctx.putImageData(new ImageData(pixels, photo.previewWidth, photo.previewHeight), 0, 0);
  }, [photo?.id, photo?.selectionMask, photo?.previewWidth, photo?.previewHeight]);

  // Render exact pixel-processed image onto edited canvas whenever adjustments change
  useEffect(() => {
    if (!photo || canvasReadyId !== photo.id) return;
    const cached = sourceDataRef.current;
    const editedCanvas = editedCanvasRef.current;
    const origCanvas = originalCanvasRef.current;
    if (!cached || cached.id !== photo.id || !editedCanvas) return;

    const { imageData } = cached;
    if (editedCanvas.width !== imageData.width || editedCanvas.height !== imageData.height) {
      editedCanvas.width = imageData.width;
      editedCanvas.height = imageData.height;
    }
    if (origCanvas && (origCanvas.width !== imageData.width || origCanvas.height !== imageData.height)) {
      origCanvas.width = imageData.width;
      origCanvas.height = imageData.height;
      origCanvas.getContext('2d')?.putImageData(imageData, 0, 0);
    }

    const basePixels = inpaintedPreviewPixels ?? imageData.data;
    const outPixels = applyAdjustmentsToPixels(
      basePixels,
      imageData.width,
      imageData.height,
      photo.adjustments,
      photo.selectionMask,
    );

    const ctx = editedCanvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(outPixels), imageData.width, imageData.height),
        0,
        0,
      );
    }

    // Throttle live histogram calculation slightly for buttery 60fps dragging
    if (histTimerRef.current) window.clearTimeout(histTimerRef.current);
    histTimerRef.current = window.setTimeout(() => {
      const hist = computeHistograms(outPixels);
      onLiveHistogram(hist.histogram, hist.rgbHistogram);
    }, 60);

    return () => {
      if (histTimerRef.current) window.clearTimeout(histTimerRef.current);
    };
  }, [photo?.id, photo?.adjustments, inpaintedPreviewPixels, canvasReadyId, onLiveHistogram]);

  const handleZoomIn = () => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))));
  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(0.5, Number((z - 0.25).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };
  const handleFit = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const handleActualSize = () => {
    if (!photo) return;
    setZoom(Math.min(4, Number((1 / Math.max(0.2, fitScale)).toFixed(2))));
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!photo) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => {
      const next = Math.max(0.5, Math.min(4, Number((z + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isDraggingSplit || zoom <= 1) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  };

  const handleStagePointerUp = () => {
    setIsPanning(false);
  };

  const paintSelectionBrush = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!photo || selectionBrushMode === 'off' || !photo.selectionMask) return;
    event.preventDefault();
    event.stopPropagation();
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(photo.previewWidth - 1, ((event.clientX - rect.left) / rect.width) * photo.previewWidth));
    const y = Math.max(0, Math.min(photo.previewHeight - 1, ((event.clientY - rect.top) / rect.height) * photo.previewHeight));
    if (!brushMaskRef.current || brushMaskRef.current.length !== photo.selectionMask.length) {
      brushMaskRef.current = new Uint8Array(photo.selectionMask);
    }
    const mask = brushMaskRef.current;
    const radius = Math.max(2, (selectionBrushSize / Math.max(1, rect.width)) * photo.previewWidth / 2);
    const paintAt = (cx: number, cy: number) => {
      const x0 = Math.max(0, Math.floor(cx - radius - 1));
      const x1 = Math.min(photo.previewWidth - 1, Math.ceil(cx + radius + 1));
      const y0 = Math.max(0, Math.floor(cy - radius - 1));
      const y1 = Math.min(photo.previewHeight - 1, Math.ceil(cy + radius + 1));
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const distance = Math.hypot(px - cx, py - cy);
        if (distance > radius + 1) continue;
        const falloff = distance <= radius * 0.78 ? 1 : Math.max(0, Math.min(1, (radius + 1 - distance) / (radius * 0.22 + 1)));
        const index = py * photo.previewWidth + px;
        if (selectionBrushMode === 'add') mask[index] = Math.round(mask[index] + (255 - mask[index]) * falloff);
        else mask[index] = Math.round(mask[index] * (1 - falloff));
      }
    };
    const last = brushLastPointRef.current;
    if (last) {
      const distance = Math.hypot(x - last.x, y - last.y);
      const steps = Math.max(1, Math.ceil(distance / Math.max(1, radius * 0.35)));
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        paintAt(last.x + (x - last.x) * t, last.y + (y - last.y) * t);
      }
    } else paintAt(x, y);
    brushLastPointRef.current = { x, y };
    const overlay = selectionCanvasRef.current?.getContext('2d');
    if (overlay) {
      const pixels = new Uint8ClampedArray(mask.length * 4);
      for (let i = 0; i < mask.length; i++) {
        pixels[i * 4] = 48; pixels[i * 4 + 1] = 150; pixels[i * 4 + 2] = 255;
        pixels[i * 4 + 3] = Math.round(mask[i] * 0.38);
      }
      overlay.putImageData(new ImageData(pixels, photo.previewWidth, photo.previewHeight), 0, 0);
    }
  };

  const handleBrushPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (selectionBrushMode === 'off' || !photo?.selectionMask) return;
    brushMaskRef.current = new Uint8Array(photo.selectionMask);
    brushLastPointRef.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    paintSelectionBrush(event);
  };
  const handleBrushPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.buttons !== 1 || selectionBrushMode === 'off') return;
    paintSelectionBrush(event);
  };
  const handleBrushPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (brushMaskRef.current) onSelectionMaskEdit(new Uint8Array(brushMaskRef.current));
    brushMaskRef.current = null;
    brushLastPointRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();
  };

  const updateSplitFromClientX = useCallback((clientX: number, rect: DOMRect) => {
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPos(Math.max(2, Math.min(98, pct)));
  }, []);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isFileDragging) setIsFileDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsFileDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsFileDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  const displayScale = fitScale * zoom;
  const displayWidth = photo ? Math.round(photo.previewWidth * displayScale) : 0;
  const displayHeight = photo ? Math.round(photo.previewHeight * displayScale) : 0;
  const effectiveZoomPct = photo
    ? Math.round((displayWidth / photo.width) * 100)
    : 100;

  const showOriginalFull = compareMode === 'before' || holdBefore;

  return (
    <div
      className="flex-1 min-w-0 flex flex-col bg-[#141416] relative overflow-hidden no-select"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag-and-Drop Overlay */}
      {isFileDragging && (
        <div className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[#2f80ed] bg-[#141416]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-3 pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-[#2f80ed]/20 text-[#66a7ff] flex items-center justify-center">
            <Upload className="w-7 h-7" />
          </div>
          <p className="text-[16px] font-semibold text-white">Lepaskan foto di sini</p>
          <p className="text-[12px] text-[#a1a1aa]">
            Mendukung JPG, JPEG, PNG, dan WEBP • Maksimal {MAX_PHOTOS} foto per sesi
          </p>
        </div>
      )}

      {/* Top Stage Info Bar */}
      {photo && (
        <div className="h-10 shrink-0 px-3 sm:px-4 bg-[#18181b] border-b border-[#27272d] flex items-center justify-between gap-2 text-[11.5px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[#7cb4ff] bg-[#2f80ed]/15 px-1.5 py-0.5 rounded text-[10.5px]">
              {photoIndex + 1}/{totalPhotos}
            </span>
            <span className="font-medium text-[#e4e4e7] truncate">{photo.name}</span>
            <span className="hidden md:inline font-mono text-[10.5px] text-[#7e7e88]">
              {photo.width} × {photo.height} px
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Before / After Mode Controls */}
            <button
              id="btn-compare-toggle"
              onClick={() =>
                setCompareMode((m) => (m === 'before' ? 'off' : 'before'))
              }
              onPointerDown={() => {
                if (compareMode === 'off') setHoldBefore(true);
              }}
              onPointerUp={() => setHoldBefore(false)}
              onPointerLeave={() => setHoldBefore(false)}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                showOriginalFull
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                  : 'bg-[#232329] border-[#32323b] text-[#d4d4dc] hover:bg-[#2d2d35]'
              }`}
              title="Klik untuk toggle atau tahan untuk melihat foto asli"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {showOriginalFull ? 'Before (Asli)' : 'Before & After'}
              </span>
            </button>

            <button
              id="btn-compare-split"
              onClick={() =>
                setCompareMode((m) => (m === 'split' ? 'off' : 'split'))
              }
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                compareMode === 'split'
                  ? 'bg-[#2f80ed]/25 border-[#2f80ed]/70 text-[#89beff]'
                  : 'bg-[#232329] border-[#32323b] text-[#d4d4dc] hover:bg-[#2d2d35]'
              }`}
              title="Aktifkan garis geser perbandingan Sebelum / Sesudah"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Split</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Canvas Viewport */}
      <div
        ref={containerRef}
        className={`flex-1 relative flex items-center justify-center overflow-hidden ${
          zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        onWheel={handleWheel}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
      >
        {!photo ? (
          /* Empty State Upload Dropzone */
          <div className="max-w-lg w-full mx-6 p-8 sm:p-10 rounded-2xl border border-dashed border-[#383842] bg-[#19191d] text-center shadow-xl">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#2f80ed]/15 border border-[#2f80ed]/30 flex items-center justify-center text-[#5fa4ff]">
              <Upload className="w-7 h-7" strokeWidth={1.8} />
            </div>
            <h2 className="text-[19px] font-semibold text-white tracking-tight mb-1.5">
              Unggah Foto untuk Mulai Mengedit
            </h2>
            <p className="text-[13px] text-[#9898a2] leading-relaxed mb-6">
              Tarik &amp; lepaskan hingga <strong className="text-[#e4e4e7]">{MAX_PHOTOS} foto</strong> sekaligus (JPG, JPEG, PNG, atau WEBP). Setiap foto akan dianalisis kecerahannya secara individual.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                id="btn-empty-upload"
                onClick={onUploadClick}
                className="w-full sm:w-auto h-10 px-5 rounded-lg bg-[#2f80ed] hover:bg-[#4390f5] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Pilih Foto</span>
              </button>
              <button
                id="btn-load-samples"
                onClick={onLoadSamples}
                disabled={isLoadingSamples}
                className="w-full sm:w-auto h-10 px-4 rounded-lg bg-[#25252c] hover:bg-[#303038] border border-[#3a3a44] text-[#e5e5ea] text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#66a7ff]" />
                <span>{isLoadingSamples ? 'Memuat...' : 'Coba 4 Foto Contoh'}</span>
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-[#292930] grid grid-cols-3 gap-3 text-[11px] text-[#8d8d96]">
              <div>
                <div className="font-semibold text-[#d4d4dc]">Auto Brightness</div>
                <div>Analisis histogram</div>
              </div>
              <div>
                <div className="font-semibold text-[#d4d4dc]">Batch 10 Foto</div>
                <div>Koreksi individual</div>
              </div>
              <div>
                <div className="font-semibold text-[#d4d4dc]">Export ZIP</div>
                <div>Resolusi asli</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Navigation Prev / Next buttons */}
            {totalPhotos > 1 && (
              <>
                <button
                  id="btn-canvas-prev"
                  onClick={onPrev}
                  disabled={!canGoPrev}
                  className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#1e1e23]/85 hover:bg-[#2a2a32] border border-[#35353e] text-[#e5e5e7] items-center justify-center disabled:opacity-25 disabled:hover:bg-[#1e1e23]/85 transition-all cursor-pointer shadow-lg"
                  title="Foto Sebelumnya (Panah Kiri)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  id="btn-canvas-next"
                  onClick={onNext}
                  disabled={!canGoNext}
                  className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#1e1e23]/85 hover:bg-[#2a2a32] border border-[#35353e] text-[#e5e5e7] items-center justify-center disabled:opacity-25 disabled:hover:bg-[#1e1e23]/85 transition-all cursor-pointer shadow-lg"
                  title="Foto Berikutnya (Panah Kanan)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Image Display Frame */}
            <div
              className="relative shadow-[0_18px_50px_rgba(0,0,0,0.65)] checkerboard-bg rounded-sm overflow-hidden"
              style={{
                width: displayWidth,
                height: displayHeight,
                transform: `translate(${pan.x}px, ${pan.y}px)`,
              }}
            >
              {/* Edited Canvas (base layer) */}
              <canvas
                ref={editedCanvasRef}
                id="editor-canvas"
                className="block w-full h-full"
                style={{ opacity: showOriginalFull ? 0 : 1 }}
              />

              {/* Original Canvas (overlay for Before & After / Split) */}
              <canvas
                ref={originalCanvasRef}
                className="absolute inset-0 block w-full h-full pointer-events-none"
                style={{
                  opacity: showOriginalFull || compareMode === 'split' ? 1 : 0,
                  clipPath:
                    compareMode === 'split' && !showOriginalFull
                      ? `inset(0 ${100 - splitPos}% 0 0)`
                      : undefined,
                }}
              />

              {/* AI selection preview overlay */}
              <canvas
                ref={selectionCanvasRef}
                className={`absolute inset-0 block w-full h-full ${selectionBrushMode !== 'off' && photo?.selectionMask ? 'pointer-events-auto touch-none' : 'pointer-events-none'}`}
                style={{ opacity: showOriginalFull ? 0 : 1, cursor: selectionBrushMode === 'add' ? 'cell' : selectionBrushMode === 'erase' ? 'crosshair' : 'default' }}
                aria-label="AI selection preview"
                onPointerDown={handleBrushPointerDown}
                onPointerMove={handleBrushPointerMove}
                onPointerUp={handleBrushPointerUp}
                onPointerCancel={handleBrushPointerUp}
              />

              {/* Split Curtain Divider Handle */}
              {compareMode === 'split' && !showOriginalFull && (
                <div
                  className="absolute inset-y-0 z-10 w-0.5 bg-white/90 shadow-[0_0_10px_rgba(0,0,0,0.8)] cursor-ew-resize"
                  style={{ left: `${splitPos}%` }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setIsDraggingSplit(true);
                    const parent = e.currentTarget.parentElement;
                    if (!parent) return;
                    const rect = parent.getBoundingClientRect();
                    updateSplitFromClientX(e.clientX, rect);
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingSplit) return;
                    const parent = e.currentTarget.parentElement;
                    if (!parent) return;
                    updateSplitFromClientX(e.clientX, parent.getBoundingClientRect());
                  }}
                  onPointerUp={() => setIsDraggingSplit(false)}
                >
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#18181b]/95 border-2 border-white shadow-xl flex items-center justify-center text-white text-[10px]">
                    ↔
                  </div>
                </div>
              )}

              {/* Corner labels for Before/After clarity */}
              {compareMode === 'split' && !showOriginalFull && (
                <>
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold tracking-wide text-white uppercase pointer-events-none">
                    Before
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#2f80ed]/90 text-[10px] font-semibold tracking-wide text-white uppercase pointer-events-none">
                    After
                  </span>
                </>
              )}

              {showOriginalFull && (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-amber-500/90 text-[10px] font-semibold tracking-wide text-black uppercase pointer-events-none">
                  Before (Asli)
                </span>
              )}
            </div>

            {/* Bottom Floating Zoom Controls */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1d1d22]/92 border border-[#32323c] backdrop-blur-md shadow-xl text-[11px]">
              <button
                id="btn-zoom-out"
                onClick={handleZoomOut}
                className="p-1.5 rounded text-[#c4c4cc] hover:text-white hover:bg-[#2c2c34] transition-colors cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[#e5e5e7] min-w-[44px] text-center">
                {effectiveZoomPct}%
              </span>
              <button
                id="btn-zoom-in"
                onClick={handleZoomIn}
                className="p-1.5 rounded text-[#c4c4cc] hover:text-white hover:bg-[#2c2c34] transition-colors cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <div className="w-[1px] h-4 bg-[#32323c] mx-0.5" />
              <button
                id="btn-zoom-fit"
                onClick={handleFit}
                className="px-2 py-1 rounded text-[#c4c4cc] hover:text-white hover:bg-[#2c2c34] transition-colors inline-flex items-center gap-1 cursor-pointer"
                title="Fit to Screen"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Fit</span>
              </button>
              <button
                id="btn-zoom-100"
                onClick={handleActualSize}
                className="px-2 py-1 rounded text-[#c4c4cc] hover:text-white hover:bg-[#2c2c34] transition-colors font-mono cursor-pointer"
                title="Ukuran Asli 100%"
              >
                1:1
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
