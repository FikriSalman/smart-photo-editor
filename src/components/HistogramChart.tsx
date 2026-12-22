interface HistogramChartProps {
  histogram: number[];
  rgbHistogram?: {
    r: number[];
    g: number[];
    b: number[];
  };
  height?: number;
  label?: string;
}

function buildAreaPath(bins: number[], width: number, height: number): string {
  if (!bins || bins.length === 0) return '';
  const step = width / (bins.length - 1);
  let d = `M 0 ${height}`;
  for (let i = 0; i < bins.length; i++) {
    const x = i * step;
    const y = height - Math.min(1, Math.max(0, bins[i])) * (height - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

export function HistogramChart({
  histogram,
  rgbHistogram,
  height = 68,
  label,
}: HistogramChartProps) {
  const width = 256;

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#8d8d96]">
            {label}
          </span>
          <div className="flex items-center gap-2 text-[9px] text-[#73737d]">
            <span>Gelap</span>
            <span>Mid</span>
            <span>Terang</span>
          </div>
        </div>
      )}
      <div
        className="relative w-full rounded-md bg-[#141417] border border-[#2d2d34] overflow-hidden"
        style={{ height }}
      >
        {/* Subtle tonal grid lines */}
        <div className="absolute inset-0 pointer-events-none flex">
          <div className="flex-1 border-r border-[#232329]" />
          <div className="flex-1 border-r border-[#232329]" />
          <div className="flex-1 border-r border-[#232329]" />
          <div className="flex-1" />
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          {rgbHistogram && (
            <>
              <path
                d={buildAreaPath(rgbHistogram.r, width, height)}
                fill="rgba(239, 68, 68, 0.28)"
              />
              <path
                d={buildAreaPath(rgbHistogram.g, width, height)}
                fill="rgba(34, 197, 94, 0.25)"
              />
              <path
                d={buildAreaPath(rgbHistogram.b, width, height)}
                fill="rgba(59, 130, 246, 0.30)"
              />
            </>
          )}
          <path
            d={buildAreaPath(histogram, width, height)}
            fill="rgba(229, 229, 235, 0.26)"
            stroke="rgba(244, 244, 248, 0.55)"
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
}
