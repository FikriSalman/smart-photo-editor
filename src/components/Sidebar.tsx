import {
  Download,
  Images,
  History,
  Layers,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { NavSection } from '../engine/types';
import { MAX_PHOTOS } from '../engine/types';

interface SidebarProps {
  activeSection: NavSection;
  photoCount: number;
  selectedBatchCount: number;
  autoAppliedCount: number;
  mobileOpen: boolean;
  onSelectSection: (section: NavSection) => void;
  onCloseMobile: () => void;
}

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof Upload;
  subtitle: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'upload', label: 'Upload Images', icon: Upload, subtitle: 'JPG, PNG, WEBP' },
  { id: 'photos', label: 'My Photos', icon: Images, subtitle: 'Galeri sesi ini' },
  { id: 'batch', label: 'Batch Editing', icon: Layers, subtitle: 'Edit massal' },
  { id: 'auto', label: 'Auto Brightness', icon: Sparkles, subtitle: 'Analisis cahaya' },
  { id: 'editor', label: 'Editing Tools', icon: Sliders, subtitle: 'Kanvas & slider' },
  { id: 'export', label: 'Export', icon: Download, subtitle: 'Single & ZIP' },
  { id: 'upscale', label: 'AI Upscale', icon: Sparkles, subtitle: 'Perbesar resolusi foto' },
  { id: 'history', label: 'Project History', icon: History, subtitle: 'Riwayat & pemulihan edit' },
  { id: 'layers', label: 'Layers & Mask', icon: Layers, subtitle: 'Gabung gambar & mask' },
];

export function Sidebar({
  activeSection,
  photoCount,
  selectedBatchCount,
  autoAppliedCount,
  mobileOpen,
  onSelectSection,
  onCloseMobile,
}: SidebarProps) {
  const content = (
    <nav className="flex flex-col h-full bg-[#1c1c1f] border-r border-[#2e2e34] w-[204px] shrink-0 no-select">
      <div className="lg:hidden flex items-center justify-between px-3 h-12 border-b border-[#2e2e34]">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-[#9898a0]">
          Menu
        </span>
        <button
          onClick={onCloseMobile}
          className="p-1 rounded text-[#9898a0] hover:text-white hover:bg-[#2a2a30]"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-2.5 flex-1 overflow-y-auto space-y-1">
        <div className="px-2.5 pt-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#73737d]">
          Workspace
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;

          let badge: string | null = null;
          if (item.id === 'photos' && photoCount > 0) {
            badge = `${photoCount}/${MAX_PHOTOS}`;
          } else if (item.id === 'batch' && selectedBatchCount > 0) {
            badge = `${selectedBatchCount}`;
          } else if (item.id === 'auto' && autoAppliedCount > 0) {
            badge = `${autoAppliedCount}`;
          }

          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`group relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2a2a32] text-white'
                  : 'text-[#a1a1aa] hover:bg-[#24242a] hover:text-[#f0f0f3]'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#2f80ed]" />
              )}
              <div
                className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                  active
                    ? 'bg-[#2f80ed]/18 text-[#5ca1ff]'
                    : 'bg-[#242429] text-[#8d8d96] group-hover:text-[#d4d4dc]'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.9} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium leading-tight truncate">
                  {item.label}
                </div>
                <div className="text-[10px] text-[#73737d] truncate mt-0.5">
                  {item.subtitle}
                </div>
              </div>
              {badge && (
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                    active
                      ? 'bg-[#2f80ed]/25 text-[#7cb4ff]'
                      : 'bg-[#28282f] text-[#9898a0]'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom session summary card */}
      <div className="p-3 border-t border-[#2b2b31] text-[11px]">
        <div className="flex items-center justify-between text-[#8d8d96] mb-1.5">
          <span>Kapasitas Sesi</span>
          <span className="font-mono tabular-nums text-[#d4d4dc]">
            {photoCount}/{MAX_PHOTOS}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#2a2a31] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              photoCount >= MAX_PHOTOS ? 'bg-amber-500' : 'bg-[#2f80ed]'
            }`}
            style={{ width: `${Math.min(100, (photoCount / MAX_PHOTOS) * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-[10px] text-[#6e6e78] leading-snug">
          Editing bersifat non-destructive. File asli tetap aman hingga export.
        </p>
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:flex h-full">{content}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
}
