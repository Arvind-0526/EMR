import React, { useMemo } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Printer,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  computeFollowUpDateFromInterval,
  FOLLOW_UP_INTERVALS,
  FollowUpIntervalKey,
} from './prescriptionHelpers';
import { getTimezoneShortLabel } from '../../utils/timezone';

export type OutcomeSectionKey = 'follow_up' | 'referral' | 'discharge';

export type ExplicitDischargeStatus =
  | ''
  | 'Discharged'
  | 'Recovered / Cured'
  | 'Stable'
  | 'Further Follow-Up Required';

export interface DoctorSpecialistOption {
  id: string;
  name: string;
  department: string;
  specialization?: string;
}

const BRING_CHECK_SUGGESTIONS: string[] = [
  'Bring previous lab reports',
  'Check blood pressure',
  'Review blood sugar levels',
  'Bring previous prescriptions',
  'Review scan report',
];

const REFERRAL_REASON_CHIPS: string[] = [
  'Further Evaluation',
  'Specialist Opinion',
  'Advanced Investigation',
  'Persistent Symptoms',
  'Treatment Consultation',
  'Second Opinion',
  'Urgent Referral',
];

const DISCHARGE_ADVICE_GROUPS: { group: string; chips: string[] }[] = [
  {
    group: 'General Advice',
    chips: [
      'Take Adequate Rest',
      'Drink Plenty of Water',
      'Maintain Healthy Diet',
      'Follow Prescribed Medication',
      'Maintain Personal Hygiene',
    ],
  },
  {
    group: 'Warning Signs',
    chips: [
      'Return If Symptoms Worsen',
      'Visit Hospital If Fever Persists',
      'Seek Immediate Medical Attention If Severe Pain Occurs',
      'Return If Breathing Difficulty Develops',
      'Follow Up If Symptoms Do Not Improve',
    ],
  },
  {
    group: 'Lifestyle',
    chips: [
      'Avoid Heavy Physical Activity',
      'Maintain Regular Sleep',
      'Monitor Symptoms',
    ],
  },
];

const EXPLICIT_DISCHARGE_STATUSES: Exclude<ExplicitDischargeStatus, ''>[] = [
  'Discharged',
  'Recovered / Cured',
  'Stable',
  'Further Follow-Up Required',
];

interface DoctorOutcomeSubTabProps {
  activeOutcomeSection: OutcomeSectionKey;
  onSelectOutcomeSection: (section: OutcomeSectionKey) => void;
  consultationDateYmd: string;
  hospitalTimezone: string;

  // Follow-up state
  followUpInterval: FollowUpIntervalKey | '';
  onFollowUpIntervalChange: (interval: FollowUpIntervalKey | '') => void;
  followUpDate: string;
  onFollowUpDateChange: (date: string) => void;
  followUpTime: string;
  onFollowUpTimeChange: (time: string) => void;
  followUpBringNote: string;
  onFollowUpBringNoteChange: (note: string) => void;
  followUpInstructions: string;
  onFollowUpInstructionsChange: (notes: string) => void;

  // Referral state
  departments: string[];
  specialists: DoctorSpecialistOption[];
  referralDepartment: string;
  onReferralDepartmentChange: (dept: string) => void;
  referralSpecialistId: string;
  referralSpecialistName: string;
  onReferralSpecialistChange: (specId: string, specName: string) => void;
  referralReasons: string[];
  onToggleReferralReason: (reason: string) => void;
  referralNotes: string;
  onReferralNotesChange: (notes: string) => void;
  referralMode: 'INTERNAL' | 'EXTERNAL';
  onReferralModeChange: (mode: 'INTERNAL' | 'EXTERNAL') => void;

  // Discharge state
  dischargeAdviceChips: string[];
  onToggleDischargeAdviceChip: (chip: string) => void;
  dischargeAdditionalInstructions: string;
  onDischargeAdditionalInstructionsChange: (notes: string) => void;
  dischargeStatus: ExplicitDischargeStatus;
  onDischargeStatusChange: (status: ExplicitDischargeStatus) => void;

  // Actions
  onSaveDraft: () => void;
  onPrintRx: () => void;
  onCompleteAndSend: () => void;
  saveFeedback: string | null;
}

export const DoctorOutcomeSubTab: React.FC<DoctorOutcomeSubTabProps> = ({
  activeOutcomeSection,
  onSelectOutcomeSection,
  consultationDateYmd,
  hospitalTimezone,
  followUpInterval,
  onFollowUpIntervalChange,
  followUpDate,
  onFollowUpDateChange,
  followUpTime,
  onFollowUpTimeChange,
  followUpBringNote,
  onFollowUpBringNoteChange,
  followUpInstructions,
  onFollowUpInstructionsChange,
  departments,
  specialists,
  referralDepartment,
  onReferralDepartmentChange,
  referralSpecialistId,
  referralSpecialistName,
  onReferralSpecialistChange,
  referralReasons,
  onToggleReferralReason,
  referralNotes,
  onReferralNotesChange,
  referralMode,
  onReferralModeChange,
  dischargeAdviceChips,
  onToggleDischargeAdviceChip,
  dischargeAdditionalInstructions,
  onDischargeAdditionalInstructionsChange,
  dischargeStatus,
  onDischargeStatusChange,
  onSaveDraft,
  onPrintRx,
  onCompleteAndSend,
  saveFeedback,
}) => {
  const tzLabel = getTimezoneShortLabel(hospitalTimezone);

  const hasFollowUpData = Boolean(
    followUpDate || followUpBringNote.trim() || followUpInstructions.trim()
  );
  const hasReferralData = Boolean(
    referralDepartment || referralSpecialistName || referralReasons.length > 0 || referralNotes.trim()
  );
  const hasDischargeData = Boolean(
    dischargeStatus || dischargeAdviceChips.length > 0 || dischargeAdditionalInstructions.trim()
  );

  const filteredSpecialists = useMemo(() => {
    if (!referralDepartment.trim()) return specialists;
    const deptLower = referralDepartment.trim().toLowerCase();
    return specialists.filter(
      (s) => s.department.trim().toLowerCase() === deptLower
    );
  }, [specialists, referralDepartment]);

  const handleIntervalClick = (interval: FollowUpIntervalKey) => {
    const computedDate = computeFollowUpDateFromInterval(consultationDateYmd, interval);
    onFollowUpIntervalChange(interval);
    onFollowUpDateChange(computedDate);
  };

  return (
    <div className="space-y-4">
      {/* Main Outcome Card matching reference screenshots */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-5">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Consultation Outcome &amp; Next Step
          </h3>
          <span className="text-xs text-slate-500">
            Choose Follow-Up, Specialist Referral, or Discharge
          </span>
        </div>

        {/* 3 Outcome Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onSelectOutcomeSection('follow_up')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              activeOutcomeSection === 'follow_up'
                ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                1. Follow-Up Visit
              </span>
              {hasFollowUpData && (
                <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" title="Follow-up configured" />
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Schedule return check &amp; review reports
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectOutcomeSection('referral')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              activeOutcomeSection === 'referral'
                ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                2. Refer to Specialist
              </span>
              {hasReferralData && (
                <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" title="Referral configured" />
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Send to another department or doctor
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectOutcomeSection('discharge')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              activeOutcomeSection === 'discharge'
                ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                3. Discharged / Cured
              </span>
              {hasDischargeData && (
                <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" title="Discharge details configured" />
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Home care advice &amp; visit closure
            </div>
          </button>
        </div>

        {/* SECTION 1: Follow-Up Visit */}
        {activeOutcomeSection === 'follow_up' && (
          <div className="space-y-4 pt-1">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Quick Follow-Up Interval
              </div>
              <div className="flex flex-wrap gap-2">
                {FOLLOW_UP_INTERVALS.map((interval) => {
                  const selected = followUpInterval === interval;
                  return (
                    <button
                      key={interval}
                      type="button"
                      onClick={() => handleIntervalClick(interval)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {interval}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Follow-Up Date
                    </label>
                    <span className="text-[10px] font-mono text-slate-400">
                      Timezone: {tzLabel}
                    </span>
                  </div>
                  <input
                    type="date"
                    value={followUpDate}
                    min={consultationDateYmd}
                    onChange={(e) => {
                      onFollowUpIntervalChange('');
                      onFollowUpDateChange(e.target.value);
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Preferred Time Slot
                  </label>
                  <input
                    type="text"
                    value={followUpTime}
                    onChange={(e) => onFollowUpTimeChange(e.target.value)}
                    placeholder="e.g. 10:30 AM"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Bring / Check Note
                </label>
                <input
                  type="text"
                  value={followUpBringNote}
                  onChange={(e) => onFollowUpBringNoteChange(e.target.value)}
                  placeholder="e.g. Bring CBC & fever log..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {BRING_CHECK_SUGGESTIONS.map((sug) => {
                    const active = followUpBringNote
                      .toLowerCase()
                      .includes(sug.toLowerCase());
                    return (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          if (!followUpBringNote.trim()) {
                            onFollowUpBringNoteChange(sug);
                          } else if (!active) {
                            onFollowUpBringNoteChange(`${followUpBringNote.trim()}, ${sug}`);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-50 text-teal-800 border-teal-300 font-semibold'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        + {sug}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                Additional Follow-Up Instructions
              </label>
              <textarea
                rows={2}
                value={followUpInstructions}
                onChange={(e) => onFollowUpInstructionsChange(e.target.value)}
                placeholder="Preparation or clinical follow-up instructions for patient & front desk..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
              />
            </div>

            {followUpDate && (
              <div className="px-3 py-2 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Follow-up scheduled for <strong className="font-mono">{followUpDate}</strong> at{' '}
                  <strong className="font-mono">{followUpTime || '10:30 AM'}</strong> ({tzLabel})
                </span>
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: Refer to Specialist */}
        {activeOutcomeSection === 'referral' && (
          <div className="space-y-4 pt-1">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Referral Routing Mode
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onReferralModeChange('INTERNAL')}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    referralMode === 'INTERNAL'
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold">Internal Specialist Transfer</div>
                  <div className={`text-[10px] ${referralMode === 'INTERNAL' ? 'text-teal-100' : 'text-slate-500'}`}>
                    Routes directly to target specialist doctor queue (same visit)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onReferralModeChange('EXTERNAL')}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    referralMode === 'EXTERNAL'
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold">External / Exit Referral</div>
                  <div className={`text-[10px] ${referralMode === 'EXTERNAL' ? 'text-teal-100' : 'text-slate-500'}`}>
                    Sends to Front Desk Check-Out to print Referral Letter &amp; settle bill
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Target Department
                </label>
                <SearchableSelect
                  value={referralDepartment}
                  onChange={(val) => {
                    onReferralDepartmentChange(val);
                    const currSpec = specialists.find(
                      (s) => s.id === referralSpecialistId || s.name === referralSpecialistName
                    );
                    if (
                      currSpec &&
                      val &&
                      currSpec.department.toLowerCase() !== val.toLowerCase()
                    ) {
                      onReferralSpecialistChange('', '');
                    }
                  }}
                  options={departments.map((dept) => ({ value: dept, label: dept }))}
                  placeholder="Select department (e.g. Cardiology, ENT)..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Doctor / Specialist
                </label>
                <SearchableSelect
                  value={referralSpecialistName}
                  onChange={(val) => {
                    const matched = specialists.find((s) => s.name === val);
                    onReferralSpecialistChange(matched?.id || '', val);
                    if (matched?.department && !referralDepartment) {
                      onReferralDepartmentChange(matched.department);
                    }
                  }}
                  options={(filteredSpecialists.length > 0
                    ? filteredSpecialists
                    : specialists
                  ).map((doc) => ({
                    value: doc.name,
                    label: `${doc.name}${doc.department ? ` (${doc.department})` : ''}`,
                  }))}
                  placeholder={
                    specialists.length === 0
                      ? 'No hospital doctors registered yet'
                      : filteredSpecialists.length === 0 && referralDepartment
                        ? `No specialists in ${referralDepartment} — showing all doctors`
                        : 'Search hospital specialist...'
                  }
                  noResultsText="No matching doctor found in hospital staff directory"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-teal-600"
                />
                {referralDepartment &&
                  filteredSpecialists.length === 0 &&
                  specialists.length > 0 && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      No staff specialist assigned directly to {referralDepartment}; showing all hospital doctors.
                    </p>
                  )}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Referral Reason (Select one or more)
              </div>
              <div className="flex flex-wrap gap-2">
                {REFERRAL_REASON_CHIPS.map((reason) => {
                  const selected = referralReasons.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => onToggleReferralReason(reason)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs font-semibold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" />}
                      <span>{reason}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                Custom Referral Note &amp; Clinical Context
              </label>
              <textarea
                rows={3}
                value={referralNotes}
                onChange={(e) => onReferralNotesChange(e.target.value)}
                placeholder="Summarize relevant findings, investigations done, and question for the specialist..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
              />
            </div>

            {referralDepartment && (
              <div className="px-3 py-2 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Referral prepared for <strong>{referralDepartment}</strong>
                  {referralSpecialistName ? ` · ${referralSpecialistName}` : ''}
                  {referralReasons.length > 0 ? ` (${referralReasons.join(', ')})` : ''}
                  {' · '}
                  <span className="font-semibold">
                    {referralMode === 'EXTERNAL'
                      ? 'Routes to Front Desk Check-Out & Referral Slip'
                      : 'Routes directly to Specialist Doctor Queue'}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* SECTION 3: Discharged / Cured */}
        {activeOutcomeSection === 'discharge' && (
          <div className="space-y-4 pt-1">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Discharge Status (Required when closing visit)
              </div>
              <div className="flex flex-wrap gap-2">
                {EXPLICIT_DISCHARGE_STATUSES.map((statusOption) => {
                  const selected = dischargeStatus === statusOption;
                  return (
                    <button
                      key={statusOption}
                      type="button"
                      onClick={() => onDischargeStatusChange(statusOption)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      <span>{statusOption}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              {DISCHARGE_ADVICE_GROUPS.map((grp) => (
                <div key={grp.group}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {grp.group}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.chips.map((chip) => {
                      const selected = dischargeAdviceChips.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => onToggleDischargeAdviceChip(chip)}
                          className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                            selected
                              ? 'bg-teal-700 text-white border-teal-700 font-semibold'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 shrink-0" />}
                          <span>{chip}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {dischargeAdviceChips.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Selected Discharge Advice ({dischargeAdviceChips.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dischargeAdviceChips.map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-teal-200 text-teal-800 text-[11px] font-semibold"
                    >
                      <span>{chip}</span>
                      <button
                        type="button"
                        onClick={() => onToggleDischargeAdviceChip(chip)}
                        className="text-teal-600 hover:text-rose-600 cursor-pointer"
                        aria-label={`Remove ${chip}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                Additional Discharge Instructions
              </label>
              <textarea
                rows={3}
                value={dischargeAdditionalInstructions}
                onChange={(e) =>
                  onDischargeAdditionalInstructionsChange(e.target.value)
                }
                placeholder="Enter custom patient-specific discharge, medication, or red-flag instructions..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
              />
            </div>

            {dischargeStatus && (
              <div className="px-3 py-2 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Outcome set to <strong>{dischargeStatus}</strong>
                  {dischargeAdviceChips.length > 0
                    ? ` · ${dischargeAdviceChips.length} instruction(s) selected`
                    : ''}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Action Bar matching Screenshot 1 & 3 */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={onPrintRx}
            className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50/70 hover:bg-teal-100 border border-teal-200 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Rx</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {saveFeedback && (
            <span className="text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
              {saveFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={onCompleteAndSend}
            className="px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Complete &amp; Send (Lab / Rx / Closure)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
