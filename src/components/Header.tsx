import {
  Download,
  Menu,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import { MAX_PHOTOS } from '../engine/types';

interface HeaderProps {
  photoCount: number;
  canUndo: boolean;
  canRedo: boolean;
  isProcessing: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUploadClick: () => void;
  onExportAllClick: () => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
}

export function Header({
  photoCount,
  canUndo,
  canRedo,
  isProcessing,
  onUndo,
  onRedo,
  onUploadClick,
  onExportAllClick,
  onToggleSidebar,
  onToggleInspector,
}: HeaderProps) {
  const isFull = photoCount >= MAX_PHOTOS;

  return (
    <header className="h-[52px] shrink-0 bg-[#1a1a1d] border-b border-[#2e2e34] px-3 sm:px-4 flex items-center justify-between gap-2 z-30 no-select">
      {/* Left: Brand & Mobile Nav */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          id="btn-toggle-sidebar"
          onClick={onToggleSidebar}
          className="lg:hidden p-1.5 rounded-md text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] transition-colors"
          title="Menu"
          aria-label="Toggle Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#2f80ed] flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-4 h-4 text-white" strokeWidth={2.2} />
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <h1 className="text-[14px] font-semibold tracking-tight text-white truncate">
              Smart Photo Editor
            </h1>
            <span className="hidden sm:block text-[10px] text-[#8d8d96] tracking-wide uppercase font-medium">
              Multi Photo Studio
            </span>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-1 ml-3 pl-3 border-l border-[#2e2e34]">
          <button
            id="btn-header-undo"
            onClick={onUndo}
            disabled={!canUndo || isProcessing}
            className="p-1.5 rounded-md text-[#b4b4bc] hover:text-white hover:bg-[#2a2a30] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            id="btn-header-redo"
            onClick={onRedo}
            disabled={!canRedo || isProcessing}
            className="p-1.5 rounded-md text-[#b4b4bc] hover:text-white hover:bg-[#2a2a30] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: Counter + Primary Actions */}
      <div className="flex items-center gap-2">
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#242429] border border-[#32323a] text-[12px] font-mono tabular-nums text-[#c4c4cc]"
          title="Jumlah foto dalam sesi ini"
        >
          <span className={isFull ? 'text-amber-400 font-semibold' : 'text-white font-semibold'}>
            {photoCount}
          </span>
          <span className="text-[#6e6e78]">/</span>
          <span>{MAX_PHOTOS}</span>
          <span className="font-sans text-[11px] text-[#8d8d96] ml-0.5">foto</span>
        </div>

        <button
          id="btn-header-upload"
          onClick={onUploadClick}
          disabled={isFull}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#28282e] hover:bg-[#33333b] border border-[#3a3a43] text-[12px] font-medium text-[#f0f0f3] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          title={isFull ? 'Maksimal 10 foto tercapai' : 'Upload foto (JPG, PNG, WEBP)'}
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Upload Photo</span>
        </button>

        <button
          id="btn-header-export-all"
          onClick={onExportAllClick}
          disabled={photoCount === 0 || isProcessing}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#2f80ed] hover:bg-[#4390f5] text-[12px] font-medium text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
          title="Download seluruh foto dalam file ZIP"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export All</span>
        </button>

        <button
          id="btn-toggle-inspector"
          onClick={onToggleInspector}
          className="xl:hidden p-1.5 rounded-md text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] transition-colors"
          title="Panel Pengaturan"
          aria-label="Toggle Settings Panel"
        >
          <SlidersHorizontal className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
