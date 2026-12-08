import React, { useState, useEffect } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { isAdminPortalRole } from '../../types/auth';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  X,
  UserPlus,
  Activity,
  Stethoscope,
  Pill,
  FlaskConical,
  Calendar,
  Home,
  ArrowRight,
} from 'lucide-react';

interface StepDetail {
  step: number;
  stageName: string;
  moduleBadge: string;
  title: string;
  description: string;
  actionSummary: string;
  icon: any;
  accentColor: string;
}

const DEMO_STEPS: StepDetail[] = [
  {
    step: 1,
    stageName: 'Patient Arrival & Registration',
    moduleBadge: 'Front Desk (FD)',
    title: 'Patient Rohan Sharma Arrives at Front Desk',
    description:
      'Staff types "F" into Problem field. Smart autocomplete immediately surfaces Fever, Fatigue, Flu. Staff selects "Fever with Headache".',
    actionSummary: 'Captured demographics. Recommended Department: General Medicine.',
    icon: UserPlus,
    accentColor: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  {
    step: 2,
    stageName: 'Token & Doctor Routing',
    moduleBadge: 'Front Desk (FD)',
    title: 'Token A-024 Issued & Routed to Doctor',
    description:
      'System automatically assigns Patient ID PT-2026-0024 and Token A-024. System routes patient to Dr. Arun Kumar (Room 101).',
    actionSummary: 'Patient placed into Nurse Station Queue. Status: WAITING FOR NURSE.',
    icon: UserPlus,
    accentColor: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  {
    step: 3,
    stageName: 'Nurse Station & Triage',
    moduleBadge: 'Nurse / Triage (N)',
    title: 'Nurse Records Clinical Vitals & Flags Fever',
    description:
      'Nurse records: Height 172cm, Weight 68kg (BMI 23.0), BP 120/80 mmHg, Pulse 78 bpm, Temperature 101.4°F (Febrile warning), SpO2 98%.',
    actionSummary: 'Clinical review flagged for high temperature. Transferred to Dr. Arun Kumar.',
    icon: Activity,
    accentColor: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  {
    step: 4,
    stageName: 'Doctor Consultation Commences',
    moduleBadge: 'Doctor EMR (D)',
    title: 'Dr. Arun Kumar Opens Patient EMR',
    description:
      'Doctor reviews nurse vitals, takes clinical history (sudden fever with chills for 3 days), and examines the patient.',
    actionSummary: 'Status updated to IN CONSULTATION. Chief complaint and HPI documented.',
    icon: Stethoscope,
    accentColor: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    step: 5,
    stageName: 'Diagnosis with ICD Autocomplete',
    moduleBadge: 'Doctor EMR (D)',
    title: 'Doctor Types "fe" -> Autocomplete Surfacing R50.9',
    description:
      'Doctor types "fe" in Diagnosis. Autocomplete immediately displays Fever R50.9 and Fever with Chills R50.81. Doctor selects Fever (Pyrexia) R50.9.',
    actionSummary: 'Primary ICD-10 diagnosis confirmed and logged to medical record.',
    icon: Stethoscope,
    accentColor: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    step: 6,
    stageName: 'Prescription Builder',
    moduleBadge: 'Doctor EMR (D)',
    title: 'Doctor Types "par" -> Auto-Fills Paracetamol 650mg',
    description:
      'Doctor types "par". Autocomplete selects Paracetamol 650mg, auto-populating Tablet form, Thrice Daily, 3 Days, After Food, Oral.',
    actionSummary: 'Added Pantoprazole 40mg gastroprotection & Oral Rehydration Salts (ORS).',
    icon: Pill,
    accentColor: 'text-purple-600 bg-purple-50 border-purple-200',
  },
  {
    step: 7,
    stageName: 'Laboratory Test Ordering',
    moduleBadge: 'Doctor EMR (D)',
    title: 'Doctor Types "c" -> Orders CBC & Dengue Test',
    description:
      'Doctor types "c" in Lab Orders and selects Complete Blood Count (CBC). Adds Stat Dengue Duo to rule out viral thrombocytopenia.',
    actionSummary: 'Diagnostic orders electronically routed to hospital Laboratory.',
    icon: FlaskConical,
    accentColor: 'text-teal-600 bg-teal-50 border-teal-200',
  },
  {
    step: 8,
    stageName: 'Pharmacy Fulfillment Node',
    moduleBadge: 'Pharmacy',
    title: 'Prescription Automatically Enters Pharmacy Queue',
    description:
      'Pharmacist Ramesh receives the order, verifies formulary stock, packages Paracetamol 650mg & Pantoprazole, and marks ready.',
    actionSummary: 'Prescription packaged and ready at Counter #2. Status: PHARMACY READY.',
    icon: Pill,
    accentColor: 'text-purple-600 bg-purple-50 border-purple-200',
  },
  {
    step: 9,
    stageName: 'Laboratory Diagnostic Resulting',
    moduleBadge: 'Laboratory',
    title: 'Blood Sample Tested & Results Published',
    description:
      'Lab collects whole blood, processes on hematology analyzer: Hemoglobin 14.1 g/dL, Platelets 220,000 /µL, Dengue NS1 Negative.',
    actionSummary: 'Verified diagnostic report electronically published to Doctor EMR.',
    icon: FlaskConical,
    accentColor: 'text-teal-600 bg-teal-50 border-teal-200',
  },
  {
    step: 10,
    stageName: 'Follow-up Appointment Scheduling',
    moduleBadge: 'Action Routing',
    title: 'Doctor Schedules Next Checkup in 5 Days',
    description:
      'Doctor sets next visit for 10 Oct 2026 at 10:30 AM with Dr. Arun Kumar to evaluate temperature resolution.',
    actionSummary: 'Follow-up appointment generated and added to patient calendar.',
    icon: Calendar,
    accentColor: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  {
    step: 11,
    stageName: 'Care Conclusion & Discharge',
    moduleBadge: 'Discharge Summary',
    title: 'Patient Discharged Home with Treatment Summary',
    description:
      'Doctor finalizes discharge condition as "Improved". Generates formal printable discharge summary with diet and medication advice.',
    actionSummary: 'Patient care completed! Complete timeline trail preserved in hospital EMR.',
    icon: Home,
    accentColor: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
];

export const DemoJourneyModal: React.FC = () => {
  const { currentUser, effectiveRole, navigate, startRolePreview, switchRole } = useAuth();
  const {
    patients,
    isDemoJourneyRunning,
    stopDemoJourney,
    demoJourneyStep,
    setDemoJourneyStep,
    setSelectedPatientId,
  } = useEMR();

  const [isPlaying, setIsPlaying] = useState(true);

  const currentStepIndex = Math.min(Math.max(demoJourneyStep - 1, 0), DEMO_STEPS.length - 1);
  const currentStep = DEMO_STEPS[currentStepIndex];

  // Auto-play timer
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlaying && isDemoJourneyRunning) {
      timer = setTimeout(() => {
        if (demoJourneyStep < DEMO_STEPS.length) {
          setDemoJourneyStep(demoJourneyStep + 1);
        } else {
          setIsPlaying(false);
        }
      }, 3500);
    }
    return () => clearTimeout(timer);
  }, [isPlaying, isDemoJourneyRunning, demoJourneyStep]);

  if (!isDemoJourneyRunning) return null;

  const Icon = currentStep.icon;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col justify-between">
        {/* Top Modal Header */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-bold text-sm tracking-wide">
              PulseEMR · Interactive Patient Journey Demonstration
            </span>
          </div>

          <button
            onClick={stopDemoJourney}
            className="text-slate-400 hover:text-white p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Tracker Bar */}
        <div className="bg-slate-100 px-5 py-2 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">
              Stage {demoJourneyStep} of {DEMO_STEPS.length}:
            </span>
            <span className="text-slate-600 font-medium">{currentStep.stageName}</span>
          </div>

          <span className="font-mono text-[11px] text-slate-500 font-bold">
            {Math.round((demoJourneyStep / DEMO_STEPS.length) * 100)}% Complete
          </span>
        </div>

        {/* Step Visual Content */}
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border ${currentStep.accentColor}`}>
              <Icon className="w-6 h-6" />
            </div>

            <div className="flex-1">
              <div className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 uppercase tracking-wider mb-1">
                {currentStep.moduleBadge}
              </div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                {currentStep.title}
              </h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                {currentStep.description}
              </p>
            </div>
          </div>

          {/* Action Simulation Box */}
          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs flex items-center justify-between">
            <span className="font-medium text-slate-700">{currentStep.actionSummary}</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1 shrink-0 ml-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Executed</span>
            </span>
          </div>

          {/* Stepper Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-2">
            {DEMO_STEPS.map((s, idx) => (
              <button
                key={s.step}
                onClick={() => setDemoJourneyStep(s.step)}
                className={`h-1.5 rounded-full transition-all ${
                  idx + 1 === demoJourneyStep
                    ? 'w-6 bg-blue-600'
                    : idx + 1 < demoJourneyStep
                    ? 'w-2 bg-emerald-500'
                    : 'w-2 bg-slate-300'
                }`}
                title={s.stageName}
              />
            ))}
          </div>
        </div>

        {/* Bottom Control Actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 border border-slate-300 rounded flex items-center gap-1.5"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause Auto-Play' : 'Auto-Play'}</span>
            </button>

            <button
              onClick={() => {
                setDemoJourneyStep(1);
                setIsPlaying(true);
              }}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded"
              title="Restart from Step 1"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={demoJourneyStep <= 1}
              onClick={() => setDemoJourneyStep(Math.max(1, demoJourneyStep - 1))}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 disabled:opacity-40 rounded"
            >
              Previous
            </button>

            {demoJourneyStep < DEMO_STEPS.length ? (
              <button
                onClick={() => setDemoJourneyStep(demoJourneyStep + 1)}
                className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1"
              >
                <span>Next Step</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => {
                  stopDemoJourney();
                  const firstPatientId = patients[0]?.id || 'PT-2026-0001';
                  setSelectedPatientId(firstPatientId);
                  if (isAdminPortalRole(currentUser?.role)) {
                    startRolePreview('Doctor');
                  } else if (effectiveRole === 'Doctor') {
                    navigate('/doctor/dashboard');
                  } else {
                    switchRole('Doctor');
                    navigate('/doctor/dashboard');
                  }
                }}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors shadow-xs flex items-center gap-1"
              >
                <span>Open in Doctor EMR</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
