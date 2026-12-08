import React, { useState } from 'react';
import { DepartmentSlice } from './reportsAnalytics';

// ============================================================================
// 1. Compact KPI Sparkline (Driven by Real Bucketed Counts)
// ============================================================================

interface KpiSparklineProps {
  values: number[];
  strokeColor: string;
}

export const KpiSparkline: React.FC<KpiSparklineProps> = ({ values, strokeColor }) => {
  const safeValues = values.length > 1 ? values : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(1, ...safeValues);
  const hasAny = safeValues.some((v) => v > 0);
  const w = 72;
  const h = 28;
  const padY = 4;

  const points = safeValues
    .map((val, idx) => {
      const x = (idx / (safeValues.length - 1)) * w;
      const y = hasAny ? h - padY - (val / max) * (h - padY * 2) : h - padY;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={hasAny ? strokeColor : '#cbd5e1'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

// ============================================================================
// 2. Interactive Patients by Department Doughnut Chart
// ============================================================================

interface DepartmentDonutChartProps {
  slices: DepartmentSlice[];
  totalPatients: number;
  onSelectDepartment: (slice: DepartmentSlice) => void;
}

export const DepartmentDonutChart: React.FC<DepartmentDonutChartProps> = ({
  slices,
  totalPatients,
  onSelectDepartment,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const size = 188;
  const strokeWidth = 26;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeSlices = slices.filter((s) => s.count > 0);
  let cumulativeOffset = 0;

  const hoveredSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      {/* Doughnut SVG */}
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {totalPatients > 0 &&
            slices.map((slice, idx) => {
              if (slice.count <= 0) return null;
              const fraction = slice.count / totalPatients;
              const gap = activeSlices.length > 1 ? 2.5 : 0;
              const dashLength = Math.max(0, fraction * circumference - gap);
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += fraction * circumference;
              const isHovered = hoveredIdx === idx;

              return (
                <circle
                  key={slice.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-150 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectDepartment(slice)}
                >
                  <title>{`${slice.name}: ${slice.count} patient${slice.count === 1 ? '' : 's'} (${slice.percentage.toFixed(1)}%) — Click to inspect`}</title>
                </circle>
              );
            })}
        </svg>

        {/* Center Total */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
            {hoveredSlice ? hoveredSlice.count.toLocaleString() : totalPatients.toLocaleString()}
          </span>
          <span className="text-[11px] font-medium text-slate-500 mt-1 truncate max-w-[110px]">
            {hoveredSlice ? hoveredSlice.name : 'Total Patients'}
          </span>
        </div>
      </div>

      {/* Clickable Department Legend */}
      <div className="flex-1 w-full min-w-0 space-y-1.5">
        {slices.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            No hospital departments configured yet.
          </div>
        ) : (
          slices.map((slice, idx) => (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectDepartment(slice)}
              className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${
                hoveredIdx === idx ? 'bg-slate-50' : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-medium text-slate-800 truncate">{slice.name}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                <span className="font-bold text-slate-900">{slice.percentage.toFixed(1)}%</span>
                <span className="text-slate-400 text-[11px]">({slice.count})</span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. Bed Occupancy Ring (Section 5 — Inpatient Overview)
// ============================================================================

interface OccupancyRingProps {
  percentage: number | null;
}

export const OccupancyRing: React.FC<OccupancyRingProps> = ({ percentage }) => {
  const size = 122;
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safePct = percentage !== null ? Math.min(100, Math.max(0, percentage)) : 0;
  const dashLength = (safePct / 100) * circumference;

  const ringColor =
    percentage === null
      ? '#e2e8f0'
      : safePct >= 85
      ? '#dc2626'
      : safePct >= 70
      ? '#2563eb'
      : '#10b981';

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
        />
        {percentage !== null && safePct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${dashLength} ${circumference}`}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-xl font-bold text-slate-900 tabular-nums leading-none">
          {percentage !== null ? `${Math.round(percentage)}%` : '—'}
        </span>
        <span className="text-[10px] font-medium text-slate-500 mt-1">Bed Occupancy</span>
      </div>
    </div>
  );
};
