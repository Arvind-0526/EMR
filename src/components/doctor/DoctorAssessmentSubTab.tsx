import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FlaskConical,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DIAGNOSES_DATA } from '../../data/diagnoses';
import { useAdmin } from '../../store/adminContext';
import { DiagnosisEntry, LabOrder } from '../../types/emr';

export interface ExamItem {
  label: string;
  checked: boolean;
}

export const DEFAULT_EXAM_ITEMS: string[] = [
  'Heart Beat (S1 S2 Normal)',
  'Throat (Clear / Congested)',
  'Eye / Pupil Check (PERRLA)',
  'Chest Clear',
  'Abdominal Tenderness',
  'Normal ENT',
  'Mild Dehydration',
  'No Pedal Edema',
];

const FAVORITE_DIAGNOSES: { code: string; name: string; label: string }[] = [
  { code: 'B34.9', name: 'Viral infection, unspecified', label: 'Viral Fever, Unspecified' },
  { code: 'I10', name: 'Essential (primary) hypertension', label: 'Essential Hypertension (Stage 1)' },
  { code: 'K29.70', name: 'Gastritis, unspecified', label: 'Acute Gastritis / Acid Peptic Disease' },
  { code: 'J00', name: 'Acute nasopharyngitis [common cold]', label: 'Acute Nasopharyngitis (Viral URI)' },
  { code: 'E11.9', name: 'Type 2 diabetes mellitus without complications', label: 'Type 2 Diabetes Mellitus' },
];

interface DoctorAssessmentSubTabProps {
  examItems: ExamItem[];
  onToggleExamItem: (label: string) => void;
  onAddExamItem: (label: string) => void;
  examNote: string;
  onExamNoteChange: (note: string) => void;
  diagnoses: DiagnosisEntry[];
  onAddDiagnosis: (name: string, code?: string) => void;
  onToggleDiagnosisType: (index: number, nextType: 'Primary' | 'Secondary') => void;
  onToggleDiagnosisStatus: (index: number, nextStatus: 'Suspected' | 'Confirmed') => void;
  onRemoveDiagnosis: (index: number) => void;
  labOrders: LabOrder[];
  onAddLabOrder: (testName: string) => void;
  onRemoveLabOrder: (id: string) => void;
  onOpenLabOrdersTab: () => void;
  onSaveDraft: () => void;
  onCompleteAndSend: () => void;
  onPrintRx: () => void;
  saveFeedback: string | null;
}

export const DoctorAssessmentSubTab: React.FC<DoctorAssessmentSubTabProps> = ({
  examItems,
  onToggleExamItem,
  onAddExamItem,
  examNote,
  onExamNoteChange,
  diagnoses,
  onAddDiagnosis,
  onToggleDiagnosisType,
  onToggleDiagnosisStatus,
  onRemoveDiagnosis,
  labOrders,
  onAddLabOrder,
  onRemoveLabOrder,
  onOpenLabOrdersTab,
  onSaveDraft,
  onCompleteAndSend,
  onPrintRx,
  saveFeedback,
}) => {
  const [newExamText, setNewExamText] = useState('');
  const [diagQuery, setDiagQuery] = useState('');
  const [showDiagDropdown, setShowDiagDropdown] = useState(false);
  const [labQuery, setLabQuery] = useState('');
  const [showLabDropdown, setShowLabDropdown] = useState(false);

  const matchingDiagnoses = useMemo(() => {
    const q = diagQuery.trim().toLowerCase();
    if (!q) return DIAGNOSES_DATA.slice(0, 6);
    return DIAGNOSES_DATA.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.display.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [diagQuery]);

  const { labTests, settings } = useAdmin();
  const activeLabTests = useMemo(() => labTests.filter((lt) => lt.isActive), [labTests]);
  const currencySymbol = settings.currencySymbol || '₹';

  const matchingLabs = useMemo(() => {
    const q = labQuery.trim().toLowerCase();
    if (!q) return activeLabTests.slice(0, 8);
    return activeLabTests
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.testCode.toLowerCase().includes(q) ||
          t.sampleType.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [labQuery, activeLabTests]);

  const handleAddCustomExam = () => {
    const clean = newExamText.trim();
    if (!clean) return;
    onAddExamItem(clean);
    setNewExamText('');
  };

  const handleAddDiagnosisSubmit = () => {
    const clean = diagQuery.trim();
    if (!clean) return;
    const exactMatch = DIAGNOSES_DATA.find(
      (d) =>
        d.name.toLowerCase() === clean.toLowerCase() ||
        d.code.toLowerCase() === clean.toLowerCase() ||
        d.display.toLowerCase() === clean.toLowerCase()
    );
    if (exactMatch) {
      onAddDiagnosis(exactMatch.name, exactMatch.code);
    } else {
      onAddDiagnosis(clean, 'CUSTOM');
    }
    setDiagQuery('');
    setShowDiagDropdown(false);
  };

  const handleAddLabSubmit = () => {
    const clean = labQuery.trim();
    if (!clean) return;
    onAddLabOrder(clean);
    setLabQuery('');
    setShowLabDropdown(false);
  };

  return (
    <div className="space-y-4">
      {saveFeedback && (
        <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* 1. CLINICAL EXAMINATION */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Clinical Examination
          </h3>
          <span className="text-[11px] text-slate-500">
            Tick findings or add new clinical examination items
          </span>
        </div>

        {/* Checkable Examination Chips / Rows */}
        <div className="flex flex-wrap gap-2">
          {examItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onToggleExamItem(item.label)}
              aria-pressed={item.checked}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                item.checked
                  ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {item.checked ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Dynamic Examination Input + Add Button */}
        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={newExamText}
            onChange={(e) => setNewExamText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomExam();
              }
            }}
            placeholder="Type new examination item (e.g. Lymphadenopathy absent, Wheeze)..."
            aria-label="Add clinical examination item"
            className="flex-1 px-3 py-2 text-xs bg-slate-50/70 focus:bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
          />
          <button
            type="button"
            onClick={handleAddCustomExam}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>

        {/* Optional Short Examination Note */}
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            Optional Short Examination Note
          </label>
          <input
            type="text"
            value={examNote}
            onChange={(e) => onExamNoteChange(e.target.value)}
            placeholder="Enter concise examination summary or follow-up observation..."
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
          />
        </div>
      </section>

      {/* 2. DIAGNOSIS SELECTION */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Diagnosis Selection</h3>
          <span className="text-[11px] text-slate-500">
            Tap quick favorites or search ICD / enter custom diagnosis
          </span>
        </div>

        {/* 1-Tap Favorites */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Doctor Favorite / Recent Diagnoses (1-Tap)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FAVORITE_DIAGNOSES.map((fav) => {
              const alreadyAdded = diagnoses.some(
                (d) => d.name.toLowerCase() === fav.name.toLowerCase()
              );
              return (
                <button
                  key={fav.code}
                  type="button"
                  onClick={() => onAddDiagnosis(fav.name, fav.code)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                    alreadyAdded
                      ? 'bg-teal-50 text-teal-800 border-teal-300 font-semibold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {alreadyAdded ? (
                    <Check className="w-3 h-3 text-teal-700" />
                  ) : (
                    <Plus className="w-3 h-3 text-slate-400" />
                  )}
                  <span>{fav.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search / Type Diagnosis + Add Button */}
        <div className="relative">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            Search or Add Diagnosis
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={diagQuery}
                onFocus={() => setShowDiagDropdown(true)}
                onBlur={() => setTimeout(() => setShowDiagDropdown(false), 180)}
                onChange={(e) => {
                  setDiagQuery(e.target.value);
                  setShowDiagDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDiagnosisSubmit();
                  }
                }}
                placeholder="Type diagnosis name or ICD code (e.g. Viral Fever, Hypertension, E11.9)..."
                aria-label="Search or enter diagnosis"
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="button"
              onClick={handleAddDiagnosisSubmit}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {showDiagDropdown && matchingDiagnoses.length > 0 && (
            <div className="absolute left-0 right-16 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-30 divide-y divide-slate-100">
              {matchingDiagnoses.map((d) => (
                <button
                  key={`${d.code}-${d.name}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onAddDiagnosis(d.name, d.code);
                    setDiagQuery('');
                    setShowDiagDropdown(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-teal-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium text-slate-900">{d.name}</span>
                  <span className="font-mono text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                    {d.code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Selected Diagnoses List */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Selected Diagnoses ({diagnoses.length})
          </div>
          {diagnoses.length > 0 ? (
            <div className="space-y-2">
              {diagnoses.map((diag, idx) => {
                const isConfirmed = diag.notes !== 'Suspected';
                return (
                  <div
                    key={`${diag.code}-${diag.name}-${idx}`}
                    className="px-3 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px] font-bold text-slate-700 shrink-0">
                        {diag.code || 'ICD'}
                      </span>
                      <span className="font-bold text-slate-900 truncate">{diag.name}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Primary / Secondary Toggle */}
                      <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
                        {(['Primary', 'Secondary'] as const).map((level) => {
                          const active = diag.type === level;
                          return (
                            <button
                              key={level}
                              type="button"
                              onClick={() => onToggleDiagnosisType(idx, level)}
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                                active
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {level}
                            </button>
                          );
                        })}
                      </div>

                      {/* Suspected / Confirmed Toggle */}
                      <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
                        {(['Suspected', 'Confirmed'] as const).map((statusOpt) => {
                          const active =
                            (statusOpt === 'Confirmed' && isConfirmed) ||
                            (statusOpt === 'Suspected' && !isConfirmed);
                          return (
                            <button
                              key={statusOpt}
                              type="button"
                              onClick={() => onToggleDiagnosisStatus(idx, statusOpt)}
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                                active
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {statusOpt}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveDiagnosis(idx)}
                        className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No diagnoses selected yet. Tap a favorite or search &amp; add above.
            </div>
          )}
        </div>
      </section>

      {/* 3. LAB ORDERS LIVE LIST */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Lab Orders ({labOrders.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenLabOrdersTab}
            className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            Open Full Lab Orders Tab →
          </button>
        </div>

        <div className="relative">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={labQuery}
              onFocus={() => setShowLabDropdown(true)}
              onBlur={() => setTimeout(() => setShowLabDropdown(false), 180)}
              onChange={(e) => {
                setLabQuery(e.target.value);
                setShowLabDropdown(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLabSubmit();
                }
              }}
              placeholder="Quick add lab order (e.g. CBC, HbA1c, Lipid Profile, Urine Routine)..."
              aria-label="Quick add lab order"
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
            />
            <button
              type="button"
              onClick={handleAddLabSubmit}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lab</span>
            </button>
          </div>

          {showLabDropdown && matchingLabs.length > 0 && (
            <div className="absolute left-0 right-20 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30 divide-y divide-slate-100">
              {matchingLabs.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onAddLabOrder(t.name);
                    setLabQuery('');
                    setShowLabDropdown(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-teal-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{t.name}</span>
                    <span className="text-[10px] text-slate-500 ml-1.5">
                      · {t.sampleType}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-teal-700 font-semibold">{t.category}</span>
                    <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                      {currencySymbol}{t.price.toFixed(0)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {labOrders.length > 0 ? (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {labOrders.map((order, idx) => (
              <div
                key={`${order.id || 'lab'}-${idx}`}
                className="px-3 py-2 bg-slate-50/50 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{order.testName}</div>
                    <div className="text-[11px] text-slate-500">
                      {order.category} · Ordered {order.orderedAt}
                      {order.completedAt ? ` · Completed ${order.completedAt}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        order.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-teal-100 text-teal-800'
                      }`}
                    >
                      {order.status === 'Completed' ? 'Completed · Report Ready' : order.status}
                    </span>
                    {order.status !== 'Completed' && (
                      <button
                        type="button"
                        onClick={() => onRemoveLabOrder(order.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        aria-label={`Remove ${order.testName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {order.results && order.results.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {order.results.map((r, rIdx) => (
                      <span
                        key={rIdx}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                          r.status && r.status !== 'Normal'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 font-bold'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {r.name}: {r.value} {r.unit}
                        {r.status && r.status !== 'Normal' ? ` (${r.status})` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            No lab orders queued for this visit.
          </div>
        )}
      </section>

      {/* BOTTOM ACTION FOOTER */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={onPrintRx}
            className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Rx</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onCompleteAndSend}
          className="px-5 py-2.5 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Complete &amp; Send (Lab / Rx / Closure)</span>
        </button>
      </div>
    </div>
  );
};
