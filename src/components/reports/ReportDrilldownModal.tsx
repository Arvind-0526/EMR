import React, { useState, useMemo, useEffect } from 'react';
import { Patient } from '../../types/emr';
import { formatPatientRegisteredDisplay } from './reportsAnalytics';
import {
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  Clock,
  User,
} from 'lucide-react';

export interface DrilldownPayload {
  title: string;
  subtitle?: string;
  patients: Patient[];
}

interface ReportDrilldownModalProps {
  payload: DrilldownPayload | null;
  onClose: () => void;
  onOpenPatientWorkflow?: (patient: Patient) => void;
  canViewPii: boolean;
}

const PAGE_SIZE = 10;

const STATUS_STYLE: Record<string, string> = {
  REGISTERED: 'bg-blue-50 text-blue-700 border-blue-200',
  WAITING_FOR_NURSE: 'bg-blue-50 text-blue-700 border-blue-200',
  TRIAGE_IN_PROGRESS: 'bg-sky-50 text-sky-700 border-sky-200',
  WAITING_FOR_DOCTOR: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_CONSULTATION: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  LAB_ORDERED: 'bg-purple-50 text-purple-700 border-purple-200',
  LAB_PROCESSING: 'bg-purple-50 text-purple-700 border-purple-200',
  LAB_COMPLETED: 'bg-teal-50 text-teal-700 border-teal-200',
  PHARMACY_PENDING: 'bg-rose-50 text-rose-700 border-rose-200',
  PHARMACY_READY: 'bg-rose-50 text-rose-700 border-rose-200',
  FOLLOW_UP_SCHEDULED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  READY_FOR_CHECKOUT: 'bg-blue-50 text-blue-700 border-blue-200',
  DISCHARGED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CHECKED_OUT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export const ReportDrilldownModal: React.FC<ReportDrilldownModalProps> = ({
  payload,
  onClose,
  onOpenPatientWorkflow,
  canViewPii,
}) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSearch('');
    setPage(1);
  }, [payload]);

  const filteredPatients = useMemo(() => {
    if (!payload) return [];
    const q = search.trim().toLowerCase();
    if (!q) return payload.patients;
    return payload.patients.filter(
      (p) =>
        (canViewPii && (p.name || '').toLowerCase().includes(q)) ||
        (p.patientNumber || p.id || '').toLowerCase().includes(q) ||
        (p.token || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q) ||
        (p.doctor || '').toLowerCase().includes(q) ||
        (p.status || '').toLowerCase().includes(q)
    );
  }, [payload, search, canViewPii]);

  if (!payload) return null;

  const totalItems = filteredPatients.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedPatients = filteredPatients.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900 truncate">{payload.title}</h2>
              <span className="text-xs font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded tabular-nums">
                {totalItems} patient{totalItems === 1 ? '' : 's'}
              </span>
            </div>
            {payload.subtitle && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">{payload.subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Close drill-down modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Count */}
        <div className="px-5 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by patient ID, token, name, doctor, department..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Showing {totalItems === 0 ? 0 : startIdx + 1}–
            {Math.min(startIdx + PAGE_SIZE, totalItems)} of {totalItems}
          </div>
        </div>

        {/* Patient Table */}
        <div className="flex-1 overflow-auto">
          {paginatedPatients.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No matching patient records for this filter.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Token / ID</th>
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-4">Department & Doctor</th>
                  <th className="py-2.5 px-4">Visit Type / Priority</th>
                  <th className="py-2.5 px-4">Current Status</th>
                  <th className="py-2.5 px-4">Registered</th>
                  {onOpenPatientWorkflow && <th className="py-2.5 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedPatients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                      <div className="font-bold text-slate-900">{p.token}</div>
                      <div className="text-[11px] text-slate-500">{p.patientNumber || p.id}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{canViewPii ? p.name : `Patient ${p.patientNumber || p.token}`}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {p.age}y · {p.gender}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-800">{p.department}</div>
                      <div className="text-[11px] text-slate-500">{p.doctor}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="text-slate-700 font-medium">{p.appointmentType}</div>
                      <div className="mt-0.5">
                        {p.priority === 'Urgent' || p.appointmentType === 'Emergency' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700">
                            <AlertTriangle className="w-3 h-3" />
                            {p.priority === 'Urgent' ? 'Urgent' : 'Emergency'}
                          </span>
                        ) : p.priority === 'Priority' ? (
                          <span className="text-[10px] font-semibold text-amber-700">Priority</span>
                        ) : (
                          <span className="text-[10px] text-slate-500">Normal</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          STATUS_STYLE[p.status] || 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {p.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {formatPatientRegisteredDisplay(p)}
                      </span>
                    </td>
                    {onOpenPatientWorkflow && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenPatientWorkflow(p)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          <span>Open Queue</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer / Pagination */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            Close
          </button>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-slate-600 font-medium tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                aria-label="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
