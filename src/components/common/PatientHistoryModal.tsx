import React, { useState, useMemo } from 'react';
import { Patient, PatientEncounter } from '../../types/emr';
import { useEMR } from '../../store/emrContext';
import {
  X,
  History,
  FileText,
  Stethoscope,
  Activity,
  Pill,
  FlaskConical,
  Calendar,
  User,
  Clock,
  Search,
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
  Printer,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { formatTime12h, getTimezoneShortLabel } from '../../utils/timezone';

interface PatientHistoryModalProps {
  patient: Patient;
  isOpen: boolean;
  onClose: () => void;
  onCopyPrescriptions?: (prescriptions: any[]) => void;
}

export const PatientHistoryModal: React.FC<PatientHistoryModalProps> = ({
  patient: initialPatient,
  isOpen,
  onClose,
  onCopyPrescriptions,
}) => {
  const { patients, setSelectedPatientId, setPrintDoc } = useEMR();
  const [activePatientId, setActivePatientId] = useState<string>(initialPatient.id);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'encounters' | 'vitals' | 'prescriptions' | 'labs'>('encounters');
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);

  // Sync active patient if initialPatient changes
  React.useEffect(() => {
    setActivePatientId(initialPatient.id);
    setSelectedEncounterId(null);
  }, [initialPatient.id]);

  const currentPatient =
    patients.find((p) => p.id === activePatientId || p.patientNumber === activePatientId) || initialPatient;

  // Search filtered patients for global patient ID quick switch
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return patients.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        (p.patientNumber && p.patientNumber.toLowerCase().includes(q)) ||
        p.name.toLowerCase().includes(q) ||
        p.phone.replace(/\s+/g, '').includes(q)
    );
  }, [searchQuery, patients]);

  // Unified list of encounters (derived from encounters array or pastVisits)
  const allEncounters: PatientEncounter[] = useMemo(() => {
    if (currentPatient.encounters && currentPatient.encounters.length > 0) {
      return [...currentPatient.encounters].sort((a, b) => a.visitNumber - b.visitNumber);
    }

    // Bridge from pastVisits if encounters array not yet formed
    const pastBridge: PatientEncounter[] = (currentPatient.pastVisits || []).map((pv, idx) => ({
      id: pv.id || `ENC-${currentPatient.id}-${String(idx + 1).padStart(2, '0')}`,
      patientId: currentPatient.id,
      visitNumber: idx + 1,
      visitDate: pv.date,
      visitTime: '10:00 AM',
      doctorName: pv.doctor,
      department: pv.department,
      chiefComplaint: pv.chiefComplaint || 'Consultation',
      historyOfPresentIllness: pv.hpi || '',
      nurseTriageHPI: pv.hpi || '',
      clinicalExamination: '',
      diagnoses: [{ code: 'R50.9', name: pv.diagnosis, type: 'Primary' }],
      doctorNotes: pv.summary,
      treatmentPlan: '',
      generalAdvice: [],
      prescriptions: [],
      labOrders: [],
      disposition: 'COMPLETED',
      createdAt: `${pv.date} 10:00 AM`,
    }));

    // If current patient has an active consultation, append as current encounter
    if (currentPatient.consultation && currentPatient.consultation.chiefComplaint) {
      pastBridge.push({
        id: `ENC-${currentPatient.id}-CURRENT`,
        patientId: currentPatient.id,
        visitNumber: pastBridge.length + 1,
        visitDate: currentPatient.consultation.consultedAt?.split(' ')[0] || 'Today',
        visitTime: currentPatient.consultation.consultedAt?.split(' ')[1] || 'Active',
        doctorName: currentPatient.consultation.consultedBy || currentPatient.doctor,
        department: currentPatient.department,
        chiefComplaint: currentPatient.consultation.chiefComplaint,
        historyOfPresentIllness: currentPatient.consultation.historyOfPresentIllness || '',
        nurseTriageHPI: currentPatient.hpi || '',
        clinicalExamination: currentPatient.consultation.clinicalExamination || '',
        vitals: currentPatient.vitals,
        diagnoses: currentPatient.consultation.diagnoses || [],
        doctorNotes: currentPatient.consultation.doctorNotes || '',
        treatmentPlan: currentPatient.consultation.treatmentPlan || '',
        generalAdvice: currentPatient.consultation.generalAdvice || [],
        prescriptions: currentPatient.consultation.prescriptions || [],
        labOrders: currentPatient.consultation.labOrders || [],
        disposition: 'IN_CONSULTATION',
        followUp: currentPatient.consultation.followUp || null,
        discharge: currentPatient.consultation.discharge || null,
        createdAt: currentPatient.consultation.consultedAt || 'Active Today',
      });
    }

    return pastBridge;
  }, [currentPatient]);

  // Active highlighted encounter (default to latest or selected)
  const activeEncounter =
    allEncounters.find((e) => e.id === selectedEncounterId) ||
    allEncounters[allEncounters.length - 1] ||
    null;

  // Aggregate all prescriptions across lifetime encounters
  const allLifetimePrescriptions = useMemo(() => {
    const list: { prescription: any; visitDate: string; doctorName: string; visitNumber: number }[] = [];
    allEncounters.forEach((enc) => {
      (enc.prescriptions || []).forEach((rx) => {
        list.push({
          prescription: rx,
          visitDate: enc.visitDate,
          doctorName: enc.doctorName,
          visitNumber: enc.visitNumber,
        });
      });
    });
    return list;
  }, [allEncounters]);

  // Aggregate all lab orders across lifetime encounters
  const allLifetimeLabs = useMemo(() => {
    const list: { labOrder: any; visitDate: string; doctorName: string; visitNumber: number }[] = [];
    allEncounters.forEach((enc) => {
      (enc.labOrders || []).forEach((lo) => {
        list.push({
          labOrder: lo,
          visitDate: enc.visitDate,
          doctorName: enc.doctorName,
          visitNumber: enc.visitNumber,
        });
      });
    });
    return list;
  }, [allEncounters]);

  if (!isOpen) return null;

  const handleCopyMeds = (meds: any[]) => {
    if (!meds || meds.length === 0) return;
    if (onCopyPrescriptions) {
      onCopyPrescriptions(meds);
    }
    setCopiedNotification(`Copied ${meds.length} medication(s) to current consultation form.`);
    setTimeout(() => setCopiedNotification(null), 3000);
  };

  const handleSelectPatient = (p: Patient) => {
    setActivePatientId(p.id);
    setSelectedPatientId(p.id);
    setSearchQuery('');
    setSelectedEncounterId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Header & Patient ID Context Banner */}
        <div className="bg-slate-900 text-white px-5 py-4 border-b border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Left: Patient ID Identification */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/30 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold text-base font-mono shrink-0">
                {(currentPatient.name || 'P')[0]?.toUpperCase()}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-blue-600/40 text-blue-200 px-2.5 py-0.5 rounded border border-blue-400/50">
                    ID: {currentPatient.patientNumber || currentPatient.id}
                  </span>
                  <h3 className="font-bold text-base text-white tracking-tight">
                    {currentPatient.name}
                  </h3>
                  <span className="text-xs text-slate-400">
                    {currentPatient.age}y / {currentPatient.gender} · {currentPatient.bloodGroup || 'Blood Group N/A'}
                  </span>
                  <span className="text-xs font-mono font-bold bg-slate-800 text-purple-300 px-2 py-0.5 rounded border border-purple-900/60">
                    {allEncounters.length} Total Visits
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2 font-mono">
                  <span>Phone: {currentPatient.phone}</span>
                  {currentPatient.emergencyContact && (
                    <>
                      <span>•</span>
                      <span>Emergency: {currentPatient.emergencyContact}</span>
                    </>
                  )}
                  {currentPatient.address && (
                    <>
                      <span>•</span>
                      <span>Address: {currentPatient.address}</span>
                    </>
                  )}
                  <span>•</span>
                  <span>First Registered: {currentPatient.registeredAt}</span>
                  <span>•</span>
                  <span>Attending: {currentPatient.doctor}</span>
                  {currentPatient.appointmentType === 'Appointment' &&
                    currentPatient.appointmentDate &&
                    currentPatient.appointmentTime && (
                      <>
                        <span>•</span>
                        <span className="text-amber-300 font-semibold">
                          Scheduled: {currentPatient.appointmentDate} at{' '}
                          {formatTime12h(currentPatient.appointmentTime)} (
                          {getTimezoneShortLabel(currentPatient.appointmentTimezone)})
                          {currentPatient.appointmentStatus ? ` · ${currentPatient.appointmentStatus}` : ''}
                        </span>
                      </>
                    )}
                </div>
              </div>
            </div>

            {/* Right: Quick Global Search & Modal Actions */}
            <div className="flex items-center gap-2">
              {/* Patient ID Search Input */}
              <div className="relative w-52 sm:w-64">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Look up Patient ID..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-800 text-slate-100 placeholder-slate-400 border border-slate-700 rounded-lg outline-none focus:border-blue-500 focus:bg-slate-900 font-mono"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />

                {/* Dropdown Results for Global Search */}
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white text-slate-900 border border-slate-200 rounded-lg shadow-xl py-1 z-50 max-h-48 overflow-y-auto">
                    {searchResults.map((p, idx) => (
                      <div
                        key={`${p.id}-${idx}`}
                        onClick={() => handleSelectPatient(p)}
                        className="px-3 py-2 text-xs hover:bg-blue-50 cursor-pointer border-b border-slate-100 last:border-none flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold font-mono text-blue-700">
                            {p.patientNumber || p.id} - {p.name}
                          </div>
                          <div className="text-[10px] text-slate-500">{p.phone}</div>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {p.encounters?.length || 1} Visits →
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Print Summary */}
              <button
                type="button"
                onClick={() => setPrintDoc({ type: 'dischargeSummary', patientId: currentPatient.id })}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
                title="Print Consolidated Medical Records Summary"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print Records</span>
              </button>

              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors ml-1"
                title="Close Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Copied Feedback Notification */}
        {copiedNotification && (
          <div className="bg-emerald-50 text-emerald-800 px-4 py-2 text-xs border-b border-emerald-200 flex items-center justify-between">
            <span className="font-semibold">{copiedNotification}</span>
            <button onClick={() => setCopiedNotification(null)} className="text-emerald-600 hover:text-emerald-900">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Secondary Subnav Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 gap-2 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('encounters')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === 'encounters'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            <span>Multi-Visit Encounters ({allEncounters.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prescriptions')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === 'prescriptions'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Pill className="w-4 h-4" />
            <span>All Prescriptions ({allLifetimePrescriptions.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('labs')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === 'labs'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>Diagnostics & Labs ({allLifetimeLabs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vitals')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === 'vitals'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Baseline Vitals & Allergies</span>
          </button>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: Longitudinal Multi-Visit Encounters */}
          {activeTab === 'encounters' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Chronological Encounters Timeline (Col 4) */}
              <div className="lg:col-span-4 space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Visit History Timeline
                  </span>
                  <span className="font-mono text-[11px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {allEncounters.length} Visits
                  </span>
                </div>

                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {allEncounters.map((enc, idx) => {
                    const isSelected = activeEncounter?.id === enc.id;
                    const isLatest = idx === allEncounters.length - 1;

                    return (
                      <div
                        key={`${enc.id}-${idx}`}
                        onClick={() => setSelectedEncounterId(enc.id)}
                        className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-50/80 border-blue-600 shadow-sm ring-1 ring-blue-500/30'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                              Visit {enc.visitNumber}
                            </span>
                            {isLatest && (
                              <span className="font-bold text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                Latest
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 font-semibold">
                            {enc.visitDate}
                          </span>
                        </div>

                        <div className="font-bold text-slate-900 mt-1 line-clamp-1">
                          {enc.chiefComplaint || 'Routine Examination'}
                        </div>

                        <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                          <span>{enc.doctorName}</span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {enc.prescriptions?.length || 0} Rx · {enc.labOrders?.length || 0} Labs
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: In-Depth Encounter Details Panel (Col 8) */}
              <div className="lg:col-span-8 bg-slate-50/60 border border-slate-200 rounded-xl p-4 sm:p-5">
                {activeEncounter ? (
                  <div className="space-y-4">
                    {/* Encounter Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 bg-white p-3.5 rounded-lg border">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold bg-blue-100 text-blue-900 px-2 py-0.5 rounded">
                            Visit #{activeEncounter.visitNumber} Encounter Record
                          </span>
                          <span className="font-mono text-xs text-slate-600 font-bold">
                            {activeEncounter.visitDate} {activeEncounter.visitTime ? `at ${activeEncounter.visitTime}` : ''}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          Attending Physician: <strong className="text-slate-800">{activeEncounter.doctorName}</strong> ({activeEncounter.department})
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {activeEncounter.prescriptions && activeEncounter.prescriptions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopyMeds(activeEncounter.prescriptions)}
                            className="px-2.5 py-1 text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md hover:bg-emerald-100 flex items-center gap-1.5 transition-colors"
                          >
                            <Pill className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Copy Meds to New Rx</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Chief Complaint & HPI Card */}
                    <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-2 text-xs">
                      <div>
                        <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block">
                          Reason for Visit / Chief Complaint:
                        </span>
                        <div className="font-bold text-slate-900 text-sm mt-0.5">
                          {activeEncounter.chiefComplaint}
                        </div>
                      </div>

                      {(activeEncounter.historyOfPresentIllness || activeEncounter.nurseTriageHPI) && (
                        <div className="mt-2 pt-2 border-t border-slate-100">
                          <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block">
                            History of Present Illness (HPI):
                          </span>
                          <p className="text-slate-700 mt-0.5 leading-relaxed font-sans">
                            {activeEncounter.historyOfPresentIllness || activeEncounter.nurseTriageHPI}
                          </p>
                        </div>
                      )}

                      {activeEncounter.clinicalExamination && (
                        <div className="mt-2 pt-2 border-t border-slate-100">
                          <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block">
                            Clinical Examination:
                          </span>
                          <p className="text-slate-700 mt-0.5 leading-relaxed font-sans">
                            {activeEncounter.clinicalExamination}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Diagnoses with ICD Codes */}
                    {activeEncounter.diagnoses && activeEncounter.diagnoses.length > 0 && (
                      <div className="p-3.5 bg-white rounded-lg border border-slate-200 text-xs">
                        <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block mb-2">
                          Diagnoses & Clinical Findings:
                        </span>
                        <div className="space-y-1.5">
                          {activeEncounter.diagnoses.map((diag, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                                {diag.code}
                              </span>
                              <span className="font-semibold text-slate-900">{diag.name}</span>
                              <span className="text-[10px] text-slate-500">({diag.type})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Prescribed Medications */}
                    {activeEncounter.prescriptions && activeEncounter.prescriptions.length > 0 && (
                      <div className="p-3.5 bg-white rounded-lg border border-slate-200 text-xs space-y-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider">
                            Prescribed Medications ({activeEncounter.prescriptions.length}):
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyMeds(activeEncounter.prescriptions)}
                            className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1"
                          >
                            <span>Copy all to active prescription</span> &rarr;
                          </button>
                        </div>
                        <div className="border border-slate-200 rounded-lg overflow-hidden">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 text-[11px]">
                              <tr>
                                <th className="py-2 px-3">Medicine</th>
                                <th className="py-2 px-3">Form & Dosage</th>
                                <th className="py-2 px-3">Frequency</th>
                                <th className="py-2 px-3">Duration</th>
                                <th className="py-2 px-3">Instructions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                              {activeEncounter.prescriptions.map((rx, i) => (
                                <tr key={rx.id || i} className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3 font-bold text-slate-900">
                                    {rx.medicine} {rx.strength && <span className="text-blue-700">({rx.strength})</span>}
                                  </td>
                                  <td className="py-2 px-3">{rx.form} · {rx.dosage}</td>
                                  <td className="py-2 px-3 font-mono font-medium">{rx.frequency}</td>
                                  <td className="py-2 px-3 font-mono">{rx.duration}</td>
                                  <td className="py-2 px-3 text-slate-600">{rx.timing} {rx.instructions ? `(${rx.instructions})` : ''}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Lab Investigations */}
                    {activeEncounter.labOrders && activeEncounter.labOrders.length > 0 && (
                      <div className="p-3.5 bg-white rounded-lg border border-slate-200 text-xs space-y-2">
                        <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block">
                          Diagnostic Lab Orders & Investigations ({activeEncounter.labOrders.length}):
                        </span>
                        <div className="space-y-2">
                          {activeEncounter.labOrders.map((lo, i) => (
                            <div key={lo.id || i} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900">{lo.testName}</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800">
                                  {lo.status}
                                </span>
                              </div>
                              {lo.results && lo.results.length > 0 && (
                                <div className="mt-1.5 bg-white p-2 rounded border border-slate-200 divide-y divide-slate-100">
                                  {lo.results.map((r: any, rIdx: number) => (
                                    <div key={rIdx} className="py-1 flex items-center justify-between text-[11px]">
                                      <span className="font-medium text-slate-700">{r.name}</span>
                                      <span className="font-mono font-bold text-slate-900">
                                        {r.value} {r.unit} <span className="text-slate-400 font-normal">({r.refRange})</span>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Doctor's Notes */}
                    {activeEncounter.doctorNotes && (
                      <div className="p-3.5 bg-white rounded-lg border border-slate-200 text-xs">
                        <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block mb-1">
                          Doctor's Clinical Notes & Observations:
                        </span>
                        <p className="text-slate-700 leading-relaxed font-sans whitespace-pre-wrap">
                          {activeEncounter.doctorNotes}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No encounters available for this patient.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Aggregate Prescriptions */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Chronological Lifetime Medication History
                </span>
                <span className="font-mono text-xs text-slate-500">
                  Total {allLifetimePrescriptions.length} Prescribed Medications
                </span>
              </div>

              {allLifetimePrescriptions.length > 0 ? (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Prescription Date</th>
                        <th className="py-2.5 px-3">Visit</th>
                        <th className="py-2.5 px-3">Medication</th>
                        <th className="py-2.5 px-3">Dosage / Form</th>
                        <th className="py-2.5 px-3">Frequency</th>
                        <th className="py-2.5 px-3">Duration</th>
                        <th className="py-2.5 px-3">Doctor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {allLifetimePrescriptions.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {item.visitDate}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                            Visit {item.visitNumber}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {item.prescription.medicine} {item.prescription.strength && `(${item.prescription.strength})`}
                          </td>
                          <td className="py-2.5 px-3">{item.prescription.form} · {item.prescription.dosage}</td>
                          <td className="py-2.5 px-3 font-mono font-medium">{item.prescription.frequency}</td>
                          <td className="py-2.5 px-3 font-mono">{item.prescription.duration}</td>
                          <td className="py-2.5 px-3 text-slate-600">{item.doctorName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No previous medication orders recorded.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Aggregate Lab Investigations */}
          {activeTab === 'labs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Diagnostic Investigations & Laboratory Reports
                </span>
                <span className="font-mono text-xs text-slate-500">
                  Total {allLifetimeLabs.length} Ordered Tests
                </span>
              </div>

              {allLifetimeLabs.length > 0 ? (
                <div className="space-y-3">
                  {allLifetimeLabs.map((item, idx) => (
                    <div key={idx} className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{item.labOrder.testName}</span>
                          <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            Visit {item.visitNumber} · {item.visitDate}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800">
                          {item.labOrder.status}
                        </span>
                      </div>

                      {item.labOrder.results && item.labOrder.results.length > 0 ? (
                        <div className="border border-slate-100 rounded-lg overflow-hidden">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600 text-[11px]">
                              <tr>
                                <th className="py-1.5 px-3">Test Parameter</th>
                                <th className="py-1.5 px-3">Measured Result</th>
                                <th className="py-1.5 px-3">Reference Range</th>
                                <th className="py-1.5 px-3">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {item.labOrder.results.map((res: any, rIdx: number) => (
                                <tr key={rIdx}>
                                  <td className="py-1.5 px-3 font-medium text-slate-800">{res.name}</td>
                                  <td className="py-1.5 px-3 font-mono font-bold text-blue-900">{res.value} {res.unit}</td>
                                  <td className="py-1.5 px-3 font-mono text-slate-500">{res.refRange}</td>
                                  <td className="py-1.5 px-3">
                                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${res.status === 'Normal' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                                      {res.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">Ordered by {item.doctorName}. Sample collection or analysis pending.</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No diagnostic investigations ordered for this patient.
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Baseline Vitals & Chronic Allergies */}
          {activeTab === 'vitals' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wide block mb-3">
                  Current Intake Vitals (Recorded at Triage)
                </span>
                {currentPatient.vitals ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <span className="text-slate-500 text-[11px] block">Blood Pressure</span>
                      <strong className="text-slate-900 font-mono text-base">
                        {currentPatient.vitals.bpSystolic}/{currentPatient.vitals.bpDiastolic}
                      </strong>
                      <span className="text-slate-400 text-[10px] ml-1">mmHg</span>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <span className="text-slate-500 text-[11px] block">Heart Rate</span>
                      <strong className="text-slate-900 font-mono text-base">
                        {currentPatient.vitals.pulse}
                      </strong>
                      <span className="text-slate-400 text-[10px] ml-1">bpm</span>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <span className="text-slate-500 text-[11px] block">Temperature</span>
                      <strong className="text-slate-900 font-mono text-base">
                        {currentPatient.vitals.temperature}°F
                      </strong>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <span className="text-slate-500 text-[11px] block">SpO2 Oxygen</span>
                      <strong className="text-slate-900 font-mono text-base">
                        {currentPatient.vitals.spO2}%
                      </strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-400">Vitals not recorded for current visit.</p>
                )}
              </div>

              {/* Allergies & Chronic Conditions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-rose-50/60 border border-rose-200 rounded-xl">
                  <h5 className="font-bold text-rose-900 mb-2 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Known Drug & Food Allergies</span>
                  </h5>
                  {currentPatient.vitals?.allergies && currentPatient.vitals.allergies.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {currentPatient.vitals.allergies.map((a, i) => (
                        <span key={i} className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-xs font-bold border border-rose-200">
                          {a}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-500">No known drug allergies (NKDA) recorded.</span>
                  )}
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <h5 className="font-bold text-slate-800 mb-2">Chronic Medical History</h5>
                  {currentPatient.vitals?.medicalHistory && currentPatient.vitals.medicalHistory.length > 0 ? (
                    <ul className="list-disc list-inside text-slate-700 space-y-1">
                      {currentPatient.vitals.medicalHistory.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-500">No chronic medical history recorded.</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 font-mono">
            Medical Records Archive · Patient ID: <strong className="text-slate-800">{currentPatient.patientNumber || currentPatient.id}</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 transition-colors"
          >
            Close Medical History
          </button>
        </div>
      </div>
    </div>
  );
};
