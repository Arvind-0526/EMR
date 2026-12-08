import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Cpu,
  Layers,
  Sparkles,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Activity,
  AlertCircle,
  HelpCircle,
  Building2,
  Pill,
  DollarSign,
  BarChart3,
  Stethoscope,
} from 'lucide-react';

interface IcdExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IcdExplainerModal: React.FC<IcdExplainerModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'howItWorks' | 'changes' | 'benefits'>('overview');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
              <Stethoscope className="w-5 h-5 text-blue-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg text-white">Diagnosis & ICD-10 in Modern Healthcare</h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-500/30 text-blue-200 border border-blue-400/30">
                  WHO Standard
                </span>
              </div>
              <p className="text-xs text-blue-200">
                A complete clinical, administrative, and technological breakdown of diagnostic coding
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            title="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex gap-2">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>1. What is it?</span>
          </button>
          <button
            onClick={() => setActiveTab('howItWorks')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'howItWorks'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>2. How It Works</span>
          </button>
          <button
            onClick={() => setActiveTab('changes')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'changes'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>3. What Change It Makes</span>
          </button>
          <button
            onClick={() => setActiveTab('benefits')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'benefits'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>4. How It Helps</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-slate-700 text-sm leading-relaxed">
          {/* TAB 1: What is it? */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-bold text-blue-900 text-base mb-1">
                  Definition: International Classification of Diseases (ICD)
                </h4>
                <p className="text-xs text-blue-800">
                  <strong>ICD</strong> stands for the <em>International Classification of Diseases</em>, created and maintained globally by the <strong>World Health Organization (WHO)</strong>. It is the universally recognized diagnostic taxonomy used across hospitals, governments, laboratories, and health systems in over 117 countries.
                </p>
              </div>

              <div>
                <h5 className="font-bold text-slate-800 text-sm mb-2">Anatomy of an ICD Code</h5>
                <p className="text-xs text-slate-600 mb-3">
                  Every human illness, symptom, injury, and clinical syndrome has a distinct alphanumeric code. This eliminates handwritten ambiguity and language barriers:
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-mono text-sm font-bold text-blue-700 mb-1">R50.9</div>
                    <div className="text-xs font-bold text-slate-800">Fever, unspecified</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      <strong>R</strong> = Symptoms, signs and abnormal clinical findings. <strong>50</strong> = Fever of other and unknown origin. <strong>.9</strong> = Unspecified.
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-mono text-sm font-bold text-blue-700 mb-1">I10</div>
                    <div className="text-xs font-bold text-slate-800">Essential (primary) hypertension</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      <strong>I</strong> = Diseases of the circulatory system. <strong>10</strong> = Essential hypertension (high blood pressure).
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-mono text-sm font-bold text-blue-700 mb-1">E11.9</div>
                    <div className="text-xs font-bold text-slate-800">Type 2 diabetes mellitus</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      <strong>E</strong> = Endocrine and metabolic disorders. <strong>11</strong> = Type 2 diabetes. <strong>.9</strong> = Without complications.
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h5 className="font-bold text-slate-800 text-sm mb-2">Why It Exists</h5>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
                  <li><strong>Global Standardization:</strong> A doctor in Tokyo, New York, or Delhi uses the exact same code for the same condition.</li>
                  <li><strong>Medical Necessity & Verification:</strong> Ensures every drug prescribed or lab test ordered is clinically justified by a coded diagnosis.</li>
                  <li><strong>Reimbursement & Insurance Adjudication:</strong> Insurance companies (TPAs) mandate ICD codes to evaluate claims; claims without valid ICD codes are rejected.</li>
                </ul>
              </div>
            </div>
          )}

          {/* TAB 2: How It Works */}
          {activeTab === 'howItWorks' && (
            <div className="space-y-5">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <h4 className="font-bold text-slate-800 text-sm mb-1">
                  How ICD-10 Works in this Clinical EMR
                </h4>
                <p className="text-xs text-slate-600">
                  In our electronic medical record system, the doctor never has to memorize thousands of numeric codes. The intelligent autocomplete engine handles the translation in real time:
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Physician Types Natural Language</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      The doctor types common clinical words like <code className="bg-slate-100 px-1 py-0.5 rounded text-blue-700 font-mono">fe</code> or <code className="bg-slate-100 px-1 py-0.5 rounded text-blue-700 font-mono">hypertension</code> or code prefix <code className="bg-slate-100 px-1 py-0.5 rounded text-blue-700 font-mono">R50</code> into the Smart Autocomplete input.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Instant ICD Suggestion & Coding</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      The system displays matches showing both the human-readable clinical name and the exact official ICD-10 code (e.g., <em>Fever with Chills — R50.81</em>).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                    3
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Diagnosis Categorization (Hierarchy)</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      The physician sets each diagnosis entry into one of three clinical tiers:
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
                      <div className="p-2 bg-blue-50/70 border border-blue-200 rounded text-[11px]">
                        <span className="font-bold text-blue-900">Primary Diagnosis</span>
                        <p className="text-blue-700 mt-0.5">The chief illness causing the current hospital visit or acute complaint.</p>
                      </div>
                      <div className="p-2 bg-amber-50/70 border border-amber-200 rounded text-[11px]">
                        <span className="font-bold text-amber-900">Secondary / Comorbidity</span>
                        <p className="text-amber-700 mt-0.5">Pre-existing or co-occurring conditions (e.g. Hypertension, Diabetes).</p>
                      </div>
                      <div className="p-2 bg-purple-50/70 border border-purple-200 rounded text-[11px]">
                        <span className="font-bold text-purple-900">Differential Diagnosis</span>
                        <p className="text-purple-700 mt-0.5">Working theories being confirmed or ruled out with diagnostic lab tests.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                    4
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Direct Binding to Prescriptions, Labs & Billing</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Once confirmed, the diagnosis code automatically flows into the patient's digital chart, pharmacy orders, lab requisitions, and medical bill.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: What Change It Makes */}
          {activeTab === 'changes' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                <h4 className="font-bold text-emerald-900 text-sm mb-1">
                  What Changes When an ICD Diagnosis is Recorded?
                </h4>
                <p className="text-xs text-emerald-800">
                  Selecting an ICD code is not just saving text; it triggers systemic operational, clinical, and financial changes across the entire hospital system:
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>1. Unstructured Scribbles → Structured Data</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Instead of arbitrary notes like <em>"patient feels very hot since Monday"</em>, the medical record officially encodes <strong>R50.9 (Fever, unspecified)</strong>. This data can now be indexed, queried, filtered, and reported.
                  </p>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <Pill className="w-4 h-4 text-purple-600" />
                    <span>2. Prescription & Pharmacy Validation</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    The pharmacist immediately sees the clinical indication for every medication. This prevents dangerous medication dispensing errors (e.g. dispensing antihypertensives to someone without hypertension).
                  </p>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <Activity className="w-4 h-4 text-amber-600" />
                    <span>3. Lab Test Medical Justification</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Diagnostic labs (e.g. Dengue NS1 Antigen, CBC, Blood Culture) are officially justified by the ICD code. Diagnostic tests without a matching ICD code fail health insurance scrutiny.
                  </p>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                    <span>4. Claim Approval & Zero Billing Rejections</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Health insurance claims require valid primary ICD codes for cashless or reimbursement claims. If a bill contains only free text, the insurance company rejects the claim.
                  </p>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    <span>5. Hospital Disease Analytics & Outbreak Detection</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Hospital management and public health authorities can run instant queries like: <em>"How many Dengue (A90) or Typhoid (A01.0) cases were seen this week?"</em>
                  </p>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-1">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    <span>6. Legal & Clinical Audit Trail</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Creates an immutable, timestamped record of the physician's clinical assessment for medicolegal compliance and hospital accreditation (NABH, JCI).
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: How It Helps */}
          {activeTab === 'benefits' && (
            <div className="space-y-4">
              <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-4">
                <h4 className="font-bold text-indigo-900 text-sm mb-1">
                  How ICD-10 Helps Every Stakeholder
                </h4>
                <p className="text-xs text-indigo-800">
                  Standardized diagnosis coding provides concrete, measurable benefits across the clinical and administrative lifecycle:
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <span>For the Patient: Continuity of Care & Safety</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    If the patient visits another specialist, hospital, or emergency room, the receiving doctor can instantly review their past confirmed diagnoses without ambiguity or having to repeat expensive redundant tests.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                    <span>For the Doctor: 2-Second Documentation Speed</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    With smart autocomplete, the doctor types 2 letters (<code className="bg-slate-200 px-1 py-0.5 rounded font-mono">hy</code>) and selects <em>"Hypertension — I10"</em>. It takes less than 2 seconds and eliminates handwritten notes that nurses or pharmacists might misinterpret.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
                    <span className="w-2 h-2 rounded-full bg-purple-600"></span>
                    <span>For the Pharmacy & Nursing Staff: Clear Clinical Intent</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Nurses and pharmacists understand the underlying clinical logic behind prescribed drugs, monitoring parameters, and IV fluid rates.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
                    <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                    <span>For Hospital Administration & Insurance: Frictionless Billing</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Every billing item maps to an approved diagnostic justification. Insurance payers approve pre-authorization requests and claims without endless back-and-forth queries.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
                    <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                    <span>For Public Health: Epidemic & Outbreak Prevention</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Health departments monitor ICD codes to spot rising disease clusters (e.g. rising malaria or flu rates in a geographic zip code) before an epidemic spreads.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Integrated with Smart Autocomplete in Tab 2 of Doctor Consultation</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded shadow-xs transition-colors"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
