import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  DEFAULT_ADJUSTMENTS,
  MAX_PHOTOS,
  areAdjustmentsEqual,
  cloneAdjustments,
  isDefaultAdjustments,
  type AdjustmentKey,
  type Adjustments,
  type BatchProgress,
  type ExportOptions,
  type NavSection,
  type PhotoItem,
} from './engine/types';
import {
  createPhotoItemFromFile,
  exportBatchAsZip,
  exportSinglePhoto,
  formatFileSize,
  isSupportedImageFile,
  loadSamplePhotos,
  renderThumbnailFromSource,
} from './services/exportService';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { CanvasStage } from './components/CanvasStage';
import { InspectorPanel } from './components/InspectorPanel';
import { Filmstrip } from './components/Filmstrip';
import { BatchView } from './components/BatchView';
import { AutoBrightnessView } from './components/AutoBrightnessView';
import { PhotosGridView } from './components/PhotosGridView';
import { ExportView } from './components/ExportView';
import { UpscaleView } from './components/UpscaleView';
import { ProjectHistoryView } from './components/ProjectHistoryView';
import { LayersMaskView } from './components/LayersMaskView';
import { loadLocalProject, saveLocalProject, clearLocalProject } from './services/projectStorage';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

function pushHistory(
  photo: PhotoItem,
  nextAdjustments: Adjustments,
): { history: Adjustments[]; historyIndex: number } {
  const current = photo.history[photo.historyIndex];
  if (current && areAdjustmentsEqual(current, nextAdjustments)) {
    return { history: photo.history, historyIndex: photo.historyIndex };
  }
  const sliced = photo.history.slice(0, photo.historyIndex + 1);
  sliced.push(cloneAdjustments(nextAdjustments));
  // Cap history at 40 steps per photo for light memory footprint
  if (sliced.length > 40) {
    sliced.shift();
    return { history: sliced, historyIndex: sliced.length - 1 };
  }
  return { history: sliced, historyIndex: sliced.length - 1 };
}

function deriveStatus(
  adjustments: Adjustments,
  autoAdjustments: Adjustments | null,
  isAutoApplied: boolean,
): PhotoItem['status'] {
  if (isDefaultAdjustments(adjustments)) return 'original';
  if (isAutoApplied && autoAdjustments && areAdjustmentsEqual(adjustments, autoAdjustments)) {
    return 'auto';
  }
  return 'edited';
}

export function App() {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [projectReady, setProjectReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('editor');

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [isLoadingSamples, setIsLoadingSamples] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [selectionBrushMode, setSelectionBrushMode] = useState<'add' | 'erase' | 'off'>('off');
  const [selectionBrushSize, setSelectionBrushSize] = useState(36);
  const [isRemovingObject, setIsRemovingObject] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress>({
    active: false,
    label: '',
    current: 0,
    total: 0,
  });

  const [liveHistogram, setLiveHistogram] = useState<number[] | null>(null);
  const [liveRgbHistogram, setLiveRgbHistogram] = useState<{
    r: number[];
    g: number[];
    b: number[];
  } | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbTimerRef = useRef<number | null>(null);
  const photosRef = useRef<PhotoItem[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.originalUrl));
    };
  }, []);

  const showToast = useCallback(
    (message: string, type: Toast['type'] = 'info') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  // Restore the most recent local project once when the app starts.
  useEffect(() => {
    let cancelled = false;
    void loadLocalProject().then((project) => {
      if (cancelled) return;
      if (project) {
        setPhotos(project.photos);
        setActivePhotoId(project.activePhotoId ?? project.photos[0]?.id ?? null);
        showToast('Proyek terakhir berhasil dipulihkan, termasuk riwayat Undo/Redo.', 'success');
      }
    }).catch((error) => {
      if (!cancelled) showToast(error instanceof Error ? error.message : 'Gagal memulihkan proyek lokal.', 'warning');
    }).finally(() => {
      if (!cancelled) setProjectReady(true);
    });
    return () => { cancelled = true; };
  }, [showToast]);

  // Debounced IndexedDB autosave. Original files and edit histories stay on this device.
  useEffect(() => {
    if (!projectReady) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    setSaveStatus('saving');
    saveTimerRef.current = window.setTimeout(() => {
      const persist = photos.length === 0
        ? clearLocalProject()
        : saveLocalProject(photos, activePhotoId);
      void persist.then(() => setSaveStatus('saved')).catch(() => setSaveStatus('error'));
    }, 1100);
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, [photos, activePhotoId, projectReady]);

  const activePhotoIndex = useMemo(
    () => photos.findIndex((p) => p.id === activePhotoId),
    [photos, activePhotoId],
  );
  const activePhoto = activePhotoIndex >= 0 ? photos[activePhotoIndex] : null;

  // Reset live histogram when switching photos
  useEffect(() => {
    setLiveHistogram(null);
    setLiveRgbHistogram(null);
  }, [activePhotoId]);

  const handleLiveHistogram = useCallback(
    (lum: number[], rgb: { r: number[]; g: number[]; b: number[] }) => {
      setLiveHistogram(lum);
      setLiveRgbHistogram(rgb);
    },
    [],
  );

  // Schedule debounced thumbnail re-render for active photo
  const scheduleThumbnailSync = useCallback((photoId: string, previewUrl: string, adj: Adjustments, selectionMask?: Uint8Array | null, maskWidth?: number, maskHeight?: number) => {
    if (thumbTimerRef.current) window.clearTimeout(thumbTimerRef.current);
    thumbTimerRef.current = window.setTimeout(async () => {
      try {
        const thumb = await renderThumbnailFromSource(previewUrl, adj, 240, selectionMask, maskWidth, maskHeight);
        setPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? { ...p, thumbnailUrl: thumb } : p)),
        );
      } catch {
        // Ignore thumbnail error
      }
    }, 180);
  }, []);

  const refreshPhotoThumbnailNow = useCallback(async (photo: PhotoItem, adj: Adjustments) => {
    try {
      const thumb = await renderThumbnailFromSource(photo.previewUrl, adj, 240, photo.selectionMask, photo.previewWidth, photo.previewHeight);
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, thumbnailUrl: thumb } : p)),
      );
    } catch {
      // Ignore
    }
  }, []);

  // Upload files handler
  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const currentCount = photosRef.current.length;
      const availableSlots = MAX_PHOTOS - currentCount;

      if (availableSlots <= 0) {
        showToast(
          `Kapasitas maksimal ${MAX_PHOTOS} foto sudah penuh. Hapus beberapa foto terlebih dahulu.`,
          'warning',
        );
        return;
      }

      const validFiles = incoming.filter(isSupportedImageFile);
      const invalidCount = incoming.length - validFiles.length;
      if (invalidCount > 0) {
        showToast(
          `${invalidCount} file dilewati karena format tidak didukung (gunakan JPG, JPEG, PNG, WEBP).`,
          'warning',
        );
      }

      if (validFiles.length === 0) return;

      const toProcess = validFiles.slice(0, availableSlots);
      if (validFiles.length > availableSlots) {
        showToast(
          `Hanya ${availableSlots} foto pertama ditambahkan karena batas maksimal ${MAX_PHOTOS} foto.`,
          'warning',
        );
      }

      setBatchProgress({
        active: true,
        label: 'Memuat & menganalisis foto',
        current: 0,
        total: toProcess.length,
      });

      const created: PhotoItem[] = [];
      for (let i = 0; i < toProcess.length; i++) {
        try {
          const item = await createPhotoItemFromFile(toProcess[i]);
          created.push(item);
        } catch {
          showToast(`Gagal membaca file "${toProcess[i].name}".`, 'error');
        }
        setBatchProgress({
          active: true,
          label: 'Memuat & menganalisis foto',
          current: i + 1,
          total: toProcess.length,
        });
      }

      setBatchProgress({ active: false, label: '', current: 0, total: 0 });

      if (created.length > 0) {
        setPhotos((prev) => [...prev, ...created]);
        setActivePhotoId((prevId) => prevId ?? created[0].id);
        if (activeSection === 'upload') {
          setActiveSection('editor');
        }
        showToast(
          `${created.length} foto berhasil diunggah dan dianalisis.`,
          'success',
        );
      }
    },
    [activeSection, showToast],
  );

  const handleUploadClick = useCallback(() => {
    if (photosRef.current.length >= MAX_PHOTOS) {
      showToast(`Maksimal ${MAX_PHOTOS} foto dalam satu sesi.`, 'warning');
      return;
    }
    fileInputRef.current?.click();
  }, [showToast]);

  const handleLoadSamples = useCallback(async () => {
    if (photosRef.current.length >= MAX_PHOTOS) {
      showToast(`Kapasitas maksimal ${MAX_PHOTOS} foto sudah penuh.`, 'warning');
      return;
    }
    setIsLoadingSamples(true);
    try {
      const files = await loadSamplePhotos(photosRef.current.length, MAX_PHOTOS);
      if (files.length === 0) {
        showToast('Foto contoh gagal dimuat.', 'error');
        return;
      }
      await handleFilesAdded(files);
    } finally {
      setIsLoadingSamples(false);
    }
  }, [handleFilesAdded, showToast]);

  // Global drag-and-drop and clipboard image import
  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragActive(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setIsDragActive(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsDragActive(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setIsDragActive(false);
      const files = Array.from(event.dataTransfer?.files ?? []).filter(isSupportedImageFile);
      if (files.length > 0) void handleFilesAdded(files);
      else showToast('Tidak ada file gambar yang didukung. Gunakan JPG, PNG, atau WEBP.', 'warning');
    };
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items ?? []);
      const images = items
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter((file): file is File => file !== null)
        .map((file, index) => {
          if (file.name) return file;
          const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          return new File([file], `paste-${Date.now()}-${index + 1}.${extension}`, { type: file.type });
        });
      if (images.length === 0) return;
      event.preventDefault();
      void handleFilesAdded(images);
    };
    window.addEventListener('dragenter', onDragEnter, true);
    window.addEventListener('dragover', onDragOver, true);
    window.addEventListener('dragleave', onDragLeave, true);
    window.addEventListener('drop', onDrop, true);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onDragEnter, true);
      window.removeEventListener('dragover', onDragOver, true);
      window.removeEventListener('dragleave', onDragLeave, true);
      window.removeEventListener('drop', onDrop, true);
      window.removeEventListener('paste', onPaste);
    };
  }, [handleFilesAdded, showToast]);

  // Delete single photo
  const handleDeletePhoto = useCallback(
    (id: string) => {
      setPhotos((prev) => {
        const target = prev.find((p) => p.id === id);
        if (target) URL.revokeObjectURL(target.originalUrl);
        const next = prev.filter((p) => p.id !== id);
        if (activePhotoId === id) {
          setActivePhotoId(next[0]?.id ?? null);
        }
        return next;
      });
      showToast('Foto dihapus dari sesi.', 'info');
    },
    [activePhotoId, showToast],
  );

  const handleSelectionBrushModeChange = useCallback((mode: 'add' | 'erase' | 'off') => {
    setSelectionBrushMode(mode);
  }, []);
  const handleSelectionBrushSizeChange = useCallback((size: number) => {
    setSelectionBrushSize(size);
  }, []);
  const appendSelectionHistory = (photo: PhotoItem, nextMask: Uint8Array | null) => {
    const existing = photo.selectionHistory ?? [photo.selectionMask ? new Uint8Array(photo.selectionMask) : null];
    const index = photo.selectionHistoryIndex ?? (existing.length - 1);
    const history = existing.slice(0, index + 1);
    history.push(nextMask ? new Uint8Array(nextMask) : null);
    if (history.length > 21) history.shift();
    return { selectionHistory: history, selectionHistoryIndex: history.length - 1 };
  };

  const handleSelectionMaskEdit = useCallback((mask: Uint8Array) => {
    if (!activePhotoId) return;
    setPhotos((prev) => prev.map((photo) => photo.id === activePhotoId
      ? { ...photo, selectionMask: new Uint8Array(mask), ...appendSelectionHistory(photo, mask) }
      : photo));
  }, [activePhotoId]);

  const handleSelectionMaskChange = useCallback((mask: Uint8Array | null, mode: 'object' | 'background' | null) => {
    setSelectionBrushMode('off');
    if (!activePhotoId) return;
    setPhotos((prev) => prev.map((photo) => photo.id === activePhotoId
      ? { ...photo, selectionMask: mask ? new Uint8Array(mask) : null, selectionMode: mode, ...appendSelectionHistory(photo, mask) }
      : photo));
    showToast(mask ? `Seleksi AI ${mode === 'object' ? 'objek' : 'background'} diterapkan. Adjustment berikutnya hanya memengaruhi area terpilih.` : 'Seleksi AI dihapus.', 'success');
  }, [activePhotoId, showToast]);

  const handleRemoveObject = useCallback(() => {
    if (!activePhoto?.selectionMask) {
      showToast('Pilih objek terlebih dahulu menggunakan AI Object Selection.', 'warning');
      return;
    }
    const previous = activePhoto.objectRemovalHistory ?? [null];
    const currentIndex = activePhoto.objectRemovalHistoryIndex ?? (previous.length - 1);
    const history = previous.slice(0, currentIndex + 1);
    history.push(new Uint8Array(activePhoto.selectionMask));
    if (history.length > 21) history.shift();
    setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
      ? { ...p, objectRemovalMask: new Uint8Array(activePhoto.selectionMask!), objectRemovalHistory: history, objectRemovalHistoryIndex: history.length - 1 }
      : p));
    showToast('AI Object Remover LaMa sedang mengisi area yang dipilih. Proses berjalan lokal di browser.', 'info');
  }, [activePhoto, showToast]);

  const handleObjectRemovalProcessingChange = useCallback((processing: boolean, usedFallback = false) => {
    setIsRemovingObject((wasProcessing) => {
      if (usedFallback) showToast('Model AI tidak dapat dijalankan di browser ini. Hasil sementara dibuat dengan metode lokal dasar.', 'warning');
      else if (wasProcessing && !processing) showToast('AI Object Remover selesai. Periksa hasilnya dan gunakan Undo jika perlu.', 'success');
      return processing;
    });
  }, [showToast]);

  // Real-time manual slider change (updates ONLY active photo!)
  const handleChangeAdjustment = useCallback(
    (key: AdjustmentKey, value: number) => {
      if (!activePhotoId) return;
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== activePhotoId) return p;
          const nextAdj = { ...p.adjustments, [key]: value };
          scheduleThumbnailSync(p.id, p.previewUrl, nextAdj, p.selectionMask, p.previewWidth, p.previewHeight);
          return {
            ...p,
            adjustments: nextAdj,
            status: deriveStatus(nextAdj, p.autoAdjustments, p.isAutoApplied),
          };
        }),
      );
    },
    [activePhotoId, scheduleThumbnailSync],
  );

  const handleApplyPreset = useCallback((preset: Adjustments) => {
    if (!activePhotoId) return;
    const target = photosRef.current.find((p) => p.id === activePhotoId);
    if (!target) return;
    const nextAdj = cloneAdjustments(preset);
    const { history, historyIndex } = pushHistory(target, nextAdj);
    setPhotos((prev) => prev.map((p) => p.id === activePhotoId ? {
      ...p,
      adjustments: nextAdj,
      isAutoApplied: false,
      status: isDefaultAdjustments(nextAdj) ? 'original' : 'edited',
      history,
      historyIndex,
    } : p));
    void refreshPhotoThumbnailNow(target, nextAdj);
    showToast('Preset diterapkan. Anda masih bisa mengubah setiap slider.', 'success');
  }, [activePhotoId, refreshPhotoThumbnailNow, showToast]);

  // Commit current adjustments to photo's Undo history on pointer release
  const handleCommitAdjustment = useCallback(() => {
    if (!activePhotoId) return;
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== activePhotoId) return p;
        const { history, historyIndex } = pushHistory(p, p.adjustments);
        return { ...p, history, historyIndex };
      }),
    );
  }, [activePhotoId]);

  const handleResetSingleSlider = useCallback(
    (key: AdjustmentKey) => {
      if (!activePhotoId) return;
      const target = photosRef.current.find((p) => p.id === activePhotoId);
      if (!target) return;
      const nextAdj = { ...target.adjustments, [key]: DEFAULT_ADJUSTMENTS[key] };
      const { history, historyIndex } = pushHistory(target, nextAdj);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === activePhotoId
            ? {
                ...p,
                adjustments: nextAdj,
                status: deriveStatus(nextAdj, p.autoAdjustments, p.isAutoApplied),
                history,
                historyIndex,
              }
            : p,
        ),
      );
      void refreshPhotoThumbnailNow(target, nextAdj);
    },
    [activePhotoId, refreshPhotoThumbnailNow],
  );

  // Auto Brightness for the single active photo
  const handleAutoBrightnessSingle = useCallback(async () => {
    if (!activePhoto || !activePhoto.analysis) return;
    const suggested = cloneAdjustments(activePhoto.analysis.suggestedAdjustments);
    const { history, historyIndex } = pushHistory(activePhoto, suggested);

    setPhotos((prev) =>
      prev.map((p) =>
        p.id === activePhoto.id
          ? {
              ...p,
              adjustments: suggested,
              autoAdjustments: cloneAdjustments(suggested),
              isAutoApplied: true,
              status: 'auto',
              history,
              historyIndex,
            }
          : p,
      ),
    );
    await refreshPhotoThumbnailNow(activePhoto, suggested);

    const b = suggested.brightness;
    showToast(
      `Auto Brightness (${activePhoto.analysis.conditionLabel}): Brightness ${b > 0 ? `+${b}` : b}. Anda tetap bisa mengatur slider manual.`,
      'success',
    );
  }, [activePhoto, refreshPhotoThumbnailNow, showToast]);

  // Revert back to Auto Brightness values after manual tweaking
  const handleRevertToAuto = useCallback(async () => {
    if (!activePhoto) return;
    const autoBase = activePhoto.autoAdjustments ?? activePhoto.analysis?.suggestedAdjustments;
    if (!autoBase) return;
    const nextAdj = cloneAdjustments(autoBase);
    const { history, historyIndex } = pushHistory(activePhoto, nextAdj);

    setPhotos((prev) =>
      prev.map((p) =>
        p.id === activePhoto.id
          ? {
              ...p,
              adjustments: nextAdj,
              autoAdjustments: cloneAdjustments(autoBase),
              isAutoApplied: true,
              status: deriveStatus(nextAdj, autoBase, true),
              history,
              historyIndex,
            }
          : p,
      ),
    );
    await refreshPhotoThumbnailNow(activePhoto, nextAdj);
    showToast('Nilai dikembalikan ke pengaturan Auto Brightness.', 'info');
  }, [activePhoto, refreshPhotoThumbnailNow, showToast]);

  // Reset active photo back to original
  const handleResetActivePhoto = useCallback(async () => {
    if (!activePhoto) return;
    const nextAdj = cloneAdjustments(DEFAULT_ADJUSTMENTS);
    const { history, historyIndex } = pushHistory(activePhoto, nextAdj);

    setPhotos((prev) =>
      prev.map((p) =>
        p.id === activePhoto.id
          ? {
              ...p,
              adjustments: nextAdj,
              isAutoApplied: false,
              status: 'original',
              thumbnailUrl: p.originalThumbnailUrl,
              history,
              historyIndex,
            }
          : p,
      ),
    );
    showToast('Foto dikembalikan ke kondisi awal.', 'info');
  }, [activePhoto, showToast]);

  // Undo / Redo applies to the most recent selection edit first, then adjustments.
  const handleUndo = useCallback(async () => {
    if (!activePhoto) return;
    const removalIndex = activePhoto.objectRemovalHistoryIndex ?? 0;
    const removalHistory = activePhoto.objectRemovalHistory;
    if (removalHistory && removalIndex > 0) {
      const nextIndex = removalIndex - 1;
      const nextMask = removalHistory[nextIndex] ? new Uint8Array(removalHistory[nextIndex]!) : null;
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
        ? { ...p, objectRemovalMask: nextMask, objectRemovalHistoryIndex: nextIndex }
        : p));
      return;
    }
    const selectionIndex = activePhoto.selectionHistoryIndex ?? 0;
    const selectionHistory = activePhoto.selectionHistory;
    if (selectionHistory && selectionIndex > 0) {
      const nextIndex = selectionIndex - 1;
      const nextMask = selectionHistory[nextIndex] ? new Uint8Array(selectionHistory[nextIndex]!) : null;
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
        ? { ...p, selectionMask: nextMask, selectionHistoryIndex: nextIndex }
        : p));
      const thumb = await renderThumbnailFromSource(activePhoto.previewUrl, activePhoto.adjustments, 240, nextMask, activePhoto.previewWidth, activePhoto.previewHeight);
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id ? { ...p, thumbnailUrl: thumb } : p));
      return;
    }
    if (activePhoto.historyIndex <= 0) return;
    const nextIdx = activePhoto.historyIndex - 1;
    const nextAdj = cloneAdjustments(activePhoto.history[nextIdx]);
    setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
      ? { ...p, adjustments: nextAdj, historyIndex: nextIdx, status: deriveStatus(nextAdj, p.autoAdjustments, p.isAutoApplied) }
      : p));
    await refreshPhotoThumbnailNow(activePhoto, nextAdj);
  }, [activePhoto, refreshPhotoThumbnailNow]);

  const handleRedo = useCallback(async () => {
    if (!activePhoto) return;
    const removalIndex = activePhoto.objectRemovalHistoryIndex ?? 0;
    const removalHistory = activePhoto.objectRemovalHistory;
    if (removalHistory && removalIndex < removalHistory.length - 1) {
      const nextIndex = removalIndex + 1;
      const nextMask = removalHistory[nextIndex] ? new Uint8Array(removalHistory[nextIndex]!) : null;
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
        ? { ...p, objectRemovalMask: nextMask, objectRemovalHistoryIndex: nextIndex }
        : p));
      return;
    }
    const selectionIndex = activePhoto.selectionHistoryIndex ?? 0;
    const selectionHistory = activePhoto.selectionHistory;
    if (selectionHistory && selectionIndex < selectionHistory.length - 1) {
      const nextIndex = selectionIndex + 1;
      const nextMask = selectionHistory[nextIndex] ? new Uint8Array(selectionHistory[nextIndex]!) : null;
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
        ? { ...p, selectionMask: nextMask, selectionHistoryIndex: nextIndex }
        : p));
      const thumb = await renderThumbnailFromSource(activePhoto.previewUrl, activePhoto.adjustments, 240, nextMask, activePhoto.previewWidth, activePhoto.previewHeight);
      setPhotos((prev) => prev.map((p) => p.id === activePhoto.id ? { ...p, thumbnailUrl: thumb } : p));
      return;
    }
    if (activePhoto.historyIndex >= activePhoto.history.length - 1) return;
    const nextIdx = activePhoto.historyIndex + 1;
    const nextAdj = cloneAdjustments(activePhoto.history[nextIdx]);
    setPhotos((prev) => prev.map((p) => p.id === activePhoto.id
      ? { ...p, adjustments: nextAdj, historyIndex: nextIdx, status: deriveStatus(nextAdj, p.autoAdjustments, p.isAutoApplied) }
      : p));
    await refreshPhotoThumbnailNow(activePhoto, nextAdj);
  }, [activePhoto, refreshPhotoThumbnailNow]);

  const handleRestoreHistoryStep = useCallback((index: number) => {
    if (!activePhoto) return;
    const target = photosRef.current.find((photo) => photo.id === activePhoto.id);
    if (!target || !target.history[index]) return;
    const nextAdj = cloneAdjustments(target.history[index]);
    setPhotos((prev) => prev.map((photo) => photo.id === target.id
      ? { ...photo, adjustments: nextAdj, historyIndex: index, status: deriveStatus(nextAdj, photo.autoAdjustments, photo.isAutoApplied) }
      : photo));
    void refreshPhotoThumbnailNow(target, nextAdj);
    showToast(`Riwayat langkah ${index + 1} dipulihkan.`, 'success');
  }, [activePhoto, refreshPhotoThumbnailNow, showToast]);

  // Apply active photo's manual settings to ALL other photos
  const handleApplyToAll = useCallback(async () => {
    if (!activePhoto || photos.length < 2) return;
    const sourceAdj = cloneAdjustments(activePhoto.adjustments);

    setBatchProgress({
      active: true,
      label: 'Menerapkan ke semua foto',
      current: 0,
      total: photos.length,
    });

    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      if (p.id !== activePhoto.id) {
        const nextAdj = cloneAdjustments(sourceAdj);
        const { history, historyIndex } = pushHistory(p, nextAdj);
        const thumb = await renderThumbnailFromSource(p.previewUrl, nextAdj, 240, p.selectionMask, p.previewWidth, p.previewHeight);
        setPhotos((prev) =>
          prev.map((item) =>
            item.id === p.id
              ? {
                  ...item,
                  adjustments: nextAdj,
                  isAutoApplied: false,
                  status: isDefaultAdjustments(nextAdj) ? 'original' : 'edited',
                  thumbnailUrl: thumb,
                  history,
                  historyIndex,
                }
              : item,
          ),
        );
      }
      setBatchProgress({
        active: true,
        label: 'Menerapkan ke semua foto',
        current: i + 1,
        total: photos.length,
      });
    }

    setBatchProgress({ active: false, label: '', current: 0, total: 0 });
    showToast(
      `Pengaturan dari "${activePhoto.name}" diterapkan ke seluruh ${photos.length} foto.`,
      'success',
    );
  }, [activePhoto, photos, showToast]);

  // Batch Auto Brightness: INDIVIDUAL analysis per photo!
  const handleBatchAutoBrightness = useCallback(
    async (allOverride = false) => {
      const targets = allOverride
        ? photosRef.current
        : photosRef.current.filter((p) => p.selectedForBatch);

      if (targets.length === 0) return;

      setBatchProgress({
        active: true,
        label: 'Auto Brightness individual',
        current: 0,
        total: targets.length,
      });

      for (let i = 0; i < targets.length; i++) {
        const p = targets[i];
        setPhotos((prev) =>
          prev.map((item) =>
            item.id === p.id ? { ...item, status: 'processing' } : item,
          ),
        );

        // Give UI a breath so progress bar and spinner update crisply
        await new Promise((r) => setTimeout(r, 40));

        const suggested = cloneAdjustments(
          p.analysis?.suggestedAdjustments ?? DEFAULT_ADJUSTMENTS,
        );
        const { history, historyIndex } = pushHistory(p, suggested);
        const thumb = await renderThumbnailFromSource(p.previewUrl, suggested, 240, p.selectionMask, p.previewWidth, p.previewHeight);

        setPhotos((prev) =>
          prev.map((item) =>
            item.id === p.id
              ? {
                  ...item,
                  adjustments: suggested,
                  autoAdjustments: cloneAdjustments(suggested),
                  isAutoApplied: true,
                  status: 'auto',
                  thumbnailUrl: thumb,
                  history,
                  historyIndex,
                }
              : item,
          ),
        );

        setBatchProgress({
          active: true,
          label: 'Auto Brightness individual',
          current: i + 1,
          total: targets.length,
        });
      }

      setBatchProgress({ active: false, label: '', current: 0, total: 0 });
      showToast(
        `Auto Brightness selesai diterapkan secara individual pada ${targets.length} foto.`,
        'success',
      );
    },
    [showToast],
  );

  // Batch Apply Manual (All Sliders OR Brightness Only) to selected photos
  const handleApplyManualToSelected = useCallback(
    async (mode: 'all' | 'brightness') => {
      if (!activePhoto) return;
      const targets = photosRef.current.filter((p) => p.selectedForBatch);
      if (targets.length === 0) return;

      setBatchProgress({
        active: true,
        label: mode === 'brightness' ? 'Menerapkan Brightness' : 'Menerapkan pengaturan',
        current: 0,
        total: targets.length,
      });

      for (let i = 0; i < targets.length; i++) {
        const p = targets[i];
        const nextAdj: Adjustments =
          mode === 'brightness'
            ? { ...p.adjustments, brightness: activePhoto.adjustments.brightness }
            : cloneAdjustments(activePhoto.adjustments);

        const { history, historyIndex } = pushHistory(p, nextAdj);
        const thumb = await renderThumbnailFromSource(p.previewUrl, nextAdj, 240, p.selectionMask, p.previewWidth, p.previewHeight);

        setPhotos((prev) =>
          prev.map((item) =>
            item.id === p.id
              ? {
                  ...item,
                  adjustments: nextAdj,
                  isAutoApplied: mode === 'brightness' ? item.isAutoApplied : false,
                  status: deriveStatus(nextAdj, item.autoAdjustments, mode === 'brightness' ? item.isAutoApplied : false),
                  thumbnailUrl: thumb,
                  history,
                  historyIndex,
                }
              : item,
          ),
        );

        setBatchProgress({
          active: true,
          label: mode === 'brightness' ? 'Menerapkan Brightness' : 'Menerapkan pengaturan',
          current: i + 1,
          total: targets.length,
        });
      }

      setBatchProgress({ active: false, label: '', current: 0, total: 0 });
      showToast(
        mode === 'brightness'
          ? `Brightness (${activePhoto.adjustments.brightness > 0 ? `+${activePhoto.adjustments.brightness}` : activePhoto.adjustments.brightness}) diterapkan ke ${targets.length} foto.`
          : `Seluruh pengaturan manual diterapkan ke ${targets.length} foto.`,
        'success',
      );
    },
    [activePhoto, showToast],
  );

  // Batch Reset selected photos
  const handleBatchReset = useCallback(() => {
    const selectedIds = new Set(
      photosRef.current.filter((p) => p.selectedForBatch).map((p) => p.id),
    );
    if (selectedIds.size === 0) return;

    setPhotos((prev) =>
      prev.map((p) => {
        if (!selectedIds.has(p.id)) return p;
        const nextAdj = cloneAdjustments(DEFAULT_ADJUSTMENTS);
        const { history, historyIndex } = pushHistory(p, nextAdj);
        return {
          ...p,
          adjustments: nextAdj,
          isAutoApplied: false,
          status: 'original',
          thumbnailUrl: p.originalThumbnailUrl,
          history,
          historyIndex,
        };
      }),
    );
    showToast(`${selectedIds.size} foto dikembalikan ke kondisi awal.`, 'info');
  }, [showToast]);

  const handleToggleBatchSelect = useCallback((id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, selectedForBatch: !p.selectedForBatch } : p,
      ),
    );
  }, []);

  const handleSelectAllBatch = useCallback((selected: boolean) => {
    setPhotos((prev) => prev.map((p) => ({ ...p, selectedForBatch: selected })));
  }, []);

  // Export single photo (full resolution!)
  const handleExportSingle = useCallback(
    async (photo: PhotoItem, options: ExportOptions) => {
      setIsExporting(true);
      setBatchProgress({
        active: true,
        label: `Mengexport ${photo.name}`,
        current: 0,
        total: 1,
      });
      try {
        const result = await exportSinglePhoto(photo, options);
        setBatchProgress({
          active: true,
          label: `Selesai`,
          current: 1,
          total: 1,
        });
        showToast(
          `Berhasil mengunduh "${result.filename}" (${formatFileSize(result.size)}).`,
          'success',
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal mengexport foto.',
          'error',
        );
      } finally {
        setIsExporting(false);
        setBatchProgress({ active: false, label: '', current: 0, total: 0 });
      }
    },
    [showToast],
  );

  // Export batch ZIP (full resolution!)
  const handleExportBatchZip = useCallback(
    async (targets: PhotoItem[], options: ExportOptions) => {
      if (targets.length === 0) return;
      setIsExporting(true);
      setBatchProgress({
        active: true,
        label: 'Menyiapkan ZIP',
        current: 0,
        total: targets.length,
      });
      try {
        const result = await exportBatchAsZip(
          targets,
          options,
          (current, total, currentName) => {
            setBatchProgress({
              active: true,
              label: `Memproses ${currentName}`,
              current,
              total,
            });
          },
        );
        showToast(
          `Berhasil mengunduh ${result.count} foto dalam "${result.filename}" (${formatFileSize(result.size)}).`,
          'success',
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal membuat file ZIP.',
          'error',
        );
      } finally {
        setIsExporting(false);
        setBatchProgress({ active: false, label: '', current: 0, total: 0 });
      }
    },
    [showToast],
  );

  // Global keyboard shortcuts: Undo/Redo & Prev/Next photo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) void handleRedo();
        else void handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        void handleRedo();
        return;
      }

      if (!isInput && photos.length > 1 && activeSection === 'editor') {
        if (e.key === 'ArrowLeft' && activePhotoIndex > 0) {
          setActivePhotoId(photos[activePhotoIndex - 1].id);
        } else if (e.key === 'ArrowRight' && activePhotoIndex < photos.length - 1) {
          setActivePhotoId(photos[activePhotoIndex + 1].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhotoIndex, activeSection, handleRedo, handleUndo, photos]);

  const removalHistoryIndex = activePhoto?.objectRemovalHistoryIndex ?? 0;
  const removalHistoryLength = activePhoto?.objectRemovalHistory?.length ?? 0;
  const selectionHistoryIndex = activePhoto?.selectionHistoryIndex ?? 0;
  const selectionHistoryLength = activePhoto?.selectionHistory?.length ?? 0;
  const canUndo = activePhoto
    ? removalHistoryIndex > 0 || selectionHistoryIndex > 0 || activePhoto.historyIndex > 0
    : false;
  const canRedo = activePhoto
    ? removalHistoryIndex < removalHistoryLength - 1 || selectionHistoryIndex < selectionHistoryLength - 1 || activePhoto.historyIndex < activePhoto.history.length - 1
    : false;
  const selectedBatchCount = photos.filter((p) => p.selectedForBatch).length;
  const autoAppliedCount = photos.filter((p) => p.status === 'auto').length;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#141416] text-[#e5e5e7]">
      {isDragActive && (
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center bg-[#101820]/85 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-blue-400 bg-[#172536] px-10 py-12 text-center shadow-2xl">
            <div className="text-4xl mb-3">⬇</div>
            <p className="text-lg font-semibold text-white">Lepaskan foto di sini</p>
            <p className="mt-2 text-sm text-blue-200">JPG, PNG, atau WEBP · Maksimal 10 foto</p>
          </div>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleFilesAdded(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {projectReady && (
        <div className="fixed top-[58px] right-4 z-40 rounded-full border border-[#34343b] bg-[#202025]/95 px-2.5 py-1 text-[10px] text-[#a1a1aa] shadow-lg backdrop-blur">
          {saveStatus === 'saving' ? 'Menyimpan proyek…' : saveStatus === 'saved' ? '✓ Tersimpan di perangkat' : saveStatus === 'error' ? 'Gagal menyimpan' : 'Auto Save aktif'}
        </div>
      )}

      {/* HEADER */}
      <Header
        photoCount={photos.length}
        canUndo={canUndo}
        canRedo={canRedo}
        isProcessing={batchProgress.active || isExporting}
        onUndo={() => void handleUndo()}
        onRedo={() => void handleRedo()}
        onUploadClick={handleUploadClick}
        onExportAllClick={() => setActiveSection('export')}
        onToggleSidebar={() => setMobileSidebarOpen((v) => !v)}
        onToggleInspector={() => setMobileInspectorOpen((v) => !v)}
      />

      {/* MIDDLE 3-COLUMN WORKSPACE */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT SIDEBAR */}
        <Sidebar
          activeSection={activeSection}
          photoCount={photos.length}
          selectedBatchCount={selectedBatchCount}
          autoAppliedCount={autoAppliedCount}
          mobileOpen={mobileSidebarOpen}
          onSelectSection={setActiveSection}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* CENTER AREA (switches cleanly based on selected sidebar item) */}
        {activeSection === 'editor' && (
          <CanvasStage
            photo={activePhoto}
            photoIndex={Math.max(0, activePhotoIndex)}
            totalPhotos={photos.length}
            canGoPrev={activePhotoIndex > 0}
            canGoNext={activePhotoIndex >= 0 && activePhotoIndex < photos.length - 1}
            isLoadingSamples={isLoadingSamples}
            onPrev={() => {
              if (activePhotoIndex > 0) setActivePhotoId(photos[activePhotoIndex - 1].id);
            }}
            onNext={() => {
              if (activePhotoIndex >= 0 && activePhotoIndex < photos.length - 1) {
                setActivePhotoId(photos[activePhotoIndex + 1].id);
              }
            }}
            onUploadClick={handleUploadClick}
            onFilesDropped={(files) => void handleFilesAdded(files)}
            onLoadSamples={() => void handleLoadSamples()}
            onLiveHistogram={handleLiveHistogram}
            selectionBrushMode={selectionBrushMode}
            selectionBrushSize={selectionBrushSize}
            onSelectionMaskEdit={handleSelectionMaskEdit}
            onObjectRemovalProcessingChange={handleObjectRemovalProcessingChange}
          />
        )}

        {(activeSection === 'upload' || activeSection === 'photos') && (
          <PhotosGridView
            photos={photos}
            activePhotoId={activePhotoId}
            mode={activeSection}
            isLoadingSamples={isLoadingSamples}
            onSelectPhoto={(id) => {
              setActivePhotoId(id);
              setActiveSection('editor');
            }}
            onDeletePhoto={handleDeletePhoto}
            onUploadClick={handleUploadClick}
            onFilesDropped={(files) => void handleFilesAdded(files)}
            onLoadSamples={() => void handleLoadSamples()}
          />
        )}

        {activeSection === 'batch' && (
          <BatchView
            photos={photos}
            activePhoto={activePhoto}
            isProcessing={batchProgress.active || isExporting}
            onToggleSelect={handleToggleBatchSelect}
            onSelectAll={handleSelectAllBatch}
            onBatchAutoBrightness={() => void handleBatchAutoBrightness(false)}
            onApplyManualToSelected={(mode) => void handleApplyManualToSelected(mode)}
            onBatchReset={handleBatchReset}
            onEditPhoto={(id) => {
              setActivePhotoId(id);
              setActiveSection('editor');
            }}
            onUploadClick={handleUploadClick}
          />
        )}

        {activeSection === 'auto' && (
          <AutoBrightnessView
            photo={activePhoto}
            liveHistogram={liveHistogram}
            liveRgbHistogram={liveRgbHistogram}
            totalPhotos={photos.length}
            isProcessing={batchProgress.active || isExporting}
            onApplyAuto={() => void handleAutoBrightnessSingle()}
            onApplyAutoAll={() => void handleBatchAutoBrightness(true)}
            onRevertToAuto={() => void handleRevertToAuto()}
            onManualBrightnessChange={(v) => handleChangeAdjustment('brightness', v)}
            onCommitAdjustment={handleCommitAdjustment}
            onReset={() => void handleResetActivePhoto()}
            onOpenEditor={() => setActiveSection('editor')}
          />
        )}

        {activeSection === 'upscale' && (
          <UpscaleView
            photos={photos}
            activePhoto={activePhoto}
            onSelectPhoto={setActivePhotoId}
          />
        )}

        {activeSection === 'history' && (
          <ProjectHistoryView
            photo={activePhoto}
            onRestore={handleRestoreHistoryStep}
          />
        )}

        {activeSection === 'layers' && <LayersMaskView />}

        {activeSection === 'export' && (
          <ExportView
            photos={photos}
            activePhoto={activePhoto}
            isExporting={isExporting || batchProgress.active}
            onExportSingle={(photo, opts) => void handleExportSingle(photo, opts)}
            onExportBatchZip={(targets, opts) => void handleExportBatchZip(targets, opts)}
          />
        )}

        {/* RIGHT INSPECTOR PANEL (persistent on desktop, drawer on tablet/mobile) */}
        <InspectorPanel
          photo={activePhoto}
          liveHistogram={liveHistogram}
          liveRgbHistogram={liveRgbHistogram}
          totalPhotos={photos.length}
          isProcessing={batchProgress.active || isExporting || isRemovingObject}
          mobileOpen={mobileInspectorOpen}
          onCloseMobile={() => setMobileInspectorOpen(false)}
          onChangeAdjustment={handleChangeAdjustment}
          onCommitAdjustment={handleCommitAdjustment}
          onResetSingleSlider={handleResetSingleSlider}
          onAutoBrightness={() => void handleAutoBrightnessSingle()}
          onApplyPreset={handleApplyPreset}
          onSelectionMaskChange={handleSelectionMaskChange}
          onRemoveObject={handleRemoveObject}
          selectionBrushMode={selectionBrushMode}
          selectionBrushSize={selectionBrushSize}
          onSelectionBrushModeChange={handleSelectionBrushModeChange}
          onSelectionBrushSizeChange={handleSelectionBrushSizeChange}
          onRevertToAuto={() => void handleRevertToAuto()}
          onApplyToAll={() => void handleApplyToAll()}
          onReset={() => void handleResetActivePhoto()}
          onUndo={() => void handleUndo()}
          onRedo={() => void handleRedo()}
        />
      </div>

      {/* BOTTOM FILMSTRIP */}
      <Filmstrip
        photos={photos}
        activePhotoId={activePhotoId}
        batchProgress={batchProgress}
        showBatchChecks={activeSection === 'batch'}
        onSelectPhoto={(id) => setActivePhotoId(id)}
        onDeletePhoto={handleDeletePhoto}
        onToggleBatchSelect={handleToggleBatchSelect}
        onUploadClick={handleUploadClick}
      />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-[126px] right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border shadow-2xl text-[12px] leading-snug backdrop-blur-md ${
                toast.type === 'success'
                  ? 'bg-[#17261f]/95 border-emerald-500/45 text-emerald-100'
                  : toast.type === 'warning'
                    ? 'bg-[#2a2216]/95 border-amber-500/45 text-amber-100'
                    : toast.type === 'error'
                      ? 'bg-[#2a1719]/95 border-red-500/45 text-red-100'
                      : 'bg-[#1f222a]/95 border-[#3d4657] text-[#e5e7eb]'
              }`}
            >
              {toast.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              {toast.type === 'warning' && (
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              {toast.type === 'error' && (
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              {toast.type === 'info' && (
                <Info className="w-4 h-4 text-[#68a9ff] shrink-0 mt-0.5" />
              )}
              <span className="flex-1">{toast.message}</span>
              <button
                onClick={() =>
                  setToasts((prev) => prev.filter((t) => t.id !== toast.id))
                }
                className="text-white/50 hover:text-white cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
