import React, { useRef } from 'react';
import {
  ReportsDashboardData,
  ReportFilters,
  formatDurationMinutes,
} from './reportsAnalytics';
import { HospitalSettings } from '../../types/admin';
import { Printer, Download, X, FileText } from 'lucide-react';

interface ExecutivePrintReportProps {
  isOpen: boolean;
  mode: 'pdf' | 'print';
  onClose: () => void;
  data: ReportsDashboardData;
  filters: ReportFilters;
  settings: HospitalSettings;
  generatedBy: string;
}

function escapeHtml(text: string | number | null | undefined): string {
  const s = text === null || text === undefined ? '' : String(text);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDepartmentDonutSvg(data: ReportsDashboardData): string {
  const size = 140;
  const strokeWidth = 20;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const total = data.kpis.totalOpd;
  const activeCount = data.patientsByDepartment.filter((s) => s.count > 0).length;
  let offset = 0;

  const circles =
    total > 0
      ? data.patientsByDepartment
          .filter((s) => s.count > 0)
          .map((s) => {
            const frac = s.count / total;
            const dash = Math.max(0, frac * c - (activeCount > 1 ? 2 : 0));
            const out = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${strokeWidth}" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" />`;
            offset += frac * c;
            return out;
          })
          .join('')
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <g transform="rotate(-90 ${size / 2} ${size / 2})">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="${strokeWidth}" />
      ${circles}
    </g>
    <text x="${size / 2}" y="${size / 2 + 2}" text-anchor="middle" font-size="18" font-weight="700" fill="#0f172a">${total}</text>
    <text x="${size / 2}" y="${size / 2 + 16}" text-anchor="middle" font-size="9" fill="#64748b">Total Patients</text>
  </svg>`;
}

export function buildExecutiveReportHtml(
  data: ReportsDashboardData,
  filters: ReportFilters,
  settings: HospitalSettings,
  generatedBy: string
): string {
  const hospitalName = settings.hospitalName || 'NexeraWe EMR Hospital';
  const generatedAt = new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const deptLegendHtml =
    data.patientsByDepartment.length > 0
      ? data.patientsByDepartment
          .map(
            (s) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid #f1f5f9;">
            <span style="display:flex;align-items:center;gap:6px;">
              <span style="width:8px;height:8px;border-radius:9999px;background:${s.color};display:inline-block;"></span>
              <span>${escapeHtml(s.name)}</span>
            </span>
            <strong style="font-variant-numeric:tabular-nums;">${s.percentage.toFixed(1)}% (${s.count})</strong>
          </div>`
          )
          .join('')
      : '<div style="color:#94a3b8;font-size:10.5px;">No departments configured.</div>';

  const deptRowsHtml =
    data.departmentPerformance.length > 0
      ? data.departmentPerformance
          .map(
            (d) => `
          <tr>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(d.name)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${d.totalPatients}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;color:${d.isHighQueue ? '#dc2626' : '#334155'};">${d.waiting}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${d.completed}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">${d.completionRate.toFixed(1)}%</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5" style="padding:10px;text-align:center;color:#94a3b8;">No departments available</td></tr>';

  const docRowsHtml =
    data.doctorPerformance.length > 0
      ? data.doctorPerformance
          .map(
            (doc) => `
          <tr>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(doc.name)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(doc.department)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(doc.room)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${doc.totalPatients}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${doc.waiting}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${doc.completed}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(formatDurationMinutes(doc.avgConsultationMinutes))}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" style="padding:10px;text-align:center;color:#94a3b8;">No doctors available</td></tr>';

  const insightsHtml =
    data.keyInsights.length > 0
      ? data.keyInsights
          .map(
            (ins) => `
          <div style="border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;margin-bottom:6px;background:#f8fafc;">
            <div style="font-weight:700;color:#0f172a;font-size:11px;">${escapeHtml(ins.title)}</div>
            <div style="color:#475569;font-size:10px;margin-top:2px;">${escapeHtml(ins.description)}</div>
          </div>`
          )
          .join('')
      : '<div style="color:#94a3b8;font-size:10.5px;">No automated insights available for the selected filters yet.</div>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(hospitalName)} — Clinical Reports &amp; Analytics</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; font-size: 11px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1d4ed8; padding-bottom: 10px; margin-bottom: 14px; }
    .section { margin-bottom: 14px; page-break-inside: avoid; }
    .section-title { font-size: 12px; font-weight: 700; color: #1e293b; border-left: 3px solid #2563eb; padding-left: 8px; margin-bottom: 8px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .kpi-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px; background: #ffffff; }
    .kpi-label { font-size: 9.5px; color: #64748b; font-weight: 600; }
    .kpi-value { font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 9px; color: #475569; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; font-variant-numeric: tabular-nums; }
    th { background: #f1f5f9; color: #334155; text-align: left; padding: 6px 8px; border-bottom: 1px solid #cbd5e1; font-weight: 700; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; background: #ffffff; }
    .footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;font-size:17px;color:#0f172a;">${escapeHtml(hospitalName)}</h1>
      <div style="font-size:12px;font-weight:600;color:#2563eb;margin-top:2px;">Clinical Reports &amp; Analytics — Management Summary</div>
      <div style="font-size:10px;color:#64748b;margin-top:2px;">
        ${escapeHtml([settings.address, settings.city, settings.state].filter(Boolean).join(', ') || 'Hospital Operations & Performance Report')}
        ${settings.registrationNumber ? ` · Reg: ${escapeHtml(settings.registrationNumber)}` : ''}
      </div>
    </div>
    <div style="text-align:right;font-size:10px;color:#475569;">
      <div><strong>Period:</strong> ${escapeHtml(data.dateBoundsLabel)}</div>
      <div><strong>Filter:</strong> ${escapeHtml(filters.department || 'All Departments')} · ${escapeHtml(filters.doctor || 'All Doctors')}</div>
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
      <div><strong>Prepared By:</strong> ${escapeHtml(generatedBy)}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">1. Overview KPIs</div>
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total OPD Patients</div>
        <div class="kpi-value">${data.kpis.totalOpd}</div>
        <div class="kpi-sub">${escapeHtml(data.dateBoundsLabel)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Patients In Pipeline</div>
        <div class="kpi-value" style="color:#6d28d9;">${data.kpis.inPipeline}</div>
        <div class="kpi-sub">Active OPD workflow</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Completed Visits</div>
        <div class="kpi-value" style="color:#059669;">${data.kpis.completedVisits}</div>
        <div class="kpi-sub">${data.kpis.completedRate.toFixed(1)}% completion rate</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Emergency Patients</div>
        <div class="kpi-value" style="color:${data.kpis.emergencyActiveWaiting > 0 ? '#dc2626' : '#0f172a'};">${data.kpis.emergencyTotal}</div>
        <div class="kpi-sub">${data.kpis.emergencyActiveWaiting} active waiting</div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">2. Patients by Department</div>
    <div class="box" style="display:flex;align-items:center;gap:18px;">
      <div>${buildDepartmentDonutSvg(data)}</div>
      <div style="flex:1;">${deptLegendHtml}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">3. Department Performance</div>
    <table>
      <thead>
        <tr>
          <th>Department</th>
          <th style="text-align:right;">Total Patients</th>
          <th style="text-align:right;">Waiting</th>
          <th style="text-align:right;">Completed</th>
          <th style="text-align:right;">Completion %</th>
        </tr>
      </thead>
      <tbody>${deptRowsHtml}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">4. Doctor Performance</div>
    <table>
      <thead>
        <tr>
          <th>Doctor</th>
          <th>Department</th>
          <th>Room</th>
          <th style="text-align:right;">Total</th>
          <th style="text-align:right;">Waiting</th>
          <th style="text-align:right;">Completed</th>
          <th style="text-align:right;">Avg. Consult</th>
        </tr>
      </thead>
      <tbody>${docRowsHtml}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="grid-2">
      <div>
        <div class="section-title">5. Inpatient Overview</div>
        <div class="box">
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;margin-bottom:8px;">
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:6px;">
              <div style="font-size:14px;font-weight:700;">${data.inpatientOverview.totalBeds}</div>
              <div style="font-size:9px;color:#64748b;">Total Beds</div>
            </div>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:6px;">
              <div style="font-size:14px;font-weight:700;">${data.inpatientOverview.occupiedBeds}</div>
              <div style="font-size:9px;color:#64748b;">Occupied</div>
            </div>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:6px;">
              <div style="font-size:14px;font-weight:700;">${data.inpatientOverview.availableBeds}</div>
              <div style="font-size:9px;color:#64748b;">Available</div>
            </div>
          </div>
          <div style="font-size:10px;color:#475569;">
            <strong>Bed Occupancy:</strong> ${data.inpatientOverview.occupancyPercentage !== null ? `${data.inpatientOverview.occupancyPercentage}%` : 'Not configured (No active Inpatient / Bed module in Phase 1 Outpatient EMR)'}
          </div>
        </div>
      </div>
      <div>
        <div class="section-title">6. Key Insights</div>
        ${insightsHtml}
      </div>
    </div>
  </div>

  <div class="footer">
    <span>${escapeHtml(hospitalName)} · Confidential Administrative Report</span>
    <span>Generated via NexeraWe EMR · ${escapeHtml(generatedAt)}</span>
  </div>
</body>
</html>`;
}

export const ExecutivePrintReport: React.FC<ExecutivePrintReportProps> = ({
  isOpen,
  mode,
  onClose,
  data,
  filters,
  settings,
  generatedBy,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  if (!isOpen) return null;

  const htmlDoc = buildExecutiveReportHtml(data, filters, settings, generatedBy);

  const handlePrintIframe = () => {
    const iframe = iframeRef.current;
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-4 h-4 text-blue-400" />
            <div>
              <div className="text-xs font-bold tracking-wide">
                {mode === 'pdf'
                  ? 'Clinical Reports & Analytics — Download PDF'
                  : 'Clinical Reports & Analytics — Print Preview'}
              </div>
              <div className="text-[11px] text-slate-400">
                {mode === 'pdf'
                  ? 'Click "Save as PDF / Print" and choose "Save as PDF" as your destination.'
                  : 'Formatted A4 hospital report reflecting your active filters.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintIframe}
              className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md flex items-center gap-1.5 transition-colors"
            >
              {mode === 'pdf' ? (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Save as PDF / Print</span>
                </>
              ) : (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Report</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-md transition-colors"
              aria-label="Close report preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 p-4 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="Clinical Reports & Analytics Printable Preview"
            srcDoc={htmlDoc}
            className="w-full h-full bg-white rounded-lg border border-slate-300 shadow-sm"
          />
        </div>
      </div>
    </div>
  );
};
