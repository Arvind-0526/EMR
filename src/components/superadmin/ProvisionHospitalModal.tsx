import React, { useState, useEffect } from 'react';
import { useSuperAdmin } from '../../store/superAdminContext';
import { HospitalProvisioningPayload } from '../../types/superAdmin';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  X,
  UserCheck,
  Building,
  MapPin,
  Settings,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Shield,
  Layers,
} from 'lucide-react';

interface ProvisionHospitalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (hospitalId: string) => void;
}

const AVAILABLE_ACCREDITATIONS = [
  'NABH Accredited',
  'JCI Gold Seal of Approval',
  'ISO 9001:2015 Certified',
  'NABL Diagnostic Laboratory',
  'Green OT Certified',
  'CAP Certified',
  'AHA BLS/ACLS Center',
];

const CURRENCY_OPTIONS = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) - Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD ($) - US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) - Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) - British Pound' },
  { code: 'AED', symbol: 'AED', label: 'AED (AED) - UAE Dirham' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$) - Singapore Dollar' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$) - Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$) - Australian Dollar' },
];

const TIMEZONE_OPTIONS = [
  'Asia/Kolkata (IST, UTC+05:30)',
  'UTC (Coordinated Universal Time)',
  'America/New_York (EST/EDT, UTC-05:00)',
  'America/Los_Angeles (PST/PDT, UTC-08:00)',
  'America/Chicago (CST/CDT, UTC-06:00)',
  'Europe/London (GMT/BST, UTC+00:00)',
  'Europe/Berlin (CET/CEST, UTC+01:00)',
  'Asia/Dubai (GST, UTC+04:00)',
  'Asia/Singapore (SGT, UTC+08:00)',
  'Asia/Tokyo (JST, UTC+09:00)',
  'Australia/Sydney (AEST/AEDT, UTC+10:00)',
];

const createInitialPayload = (): HospitalProvisioningPayload => ({
  // 1. Admin Credentials
  adminName: '',
  adminUsername: '',
  adminEmail: '',
  adminPassword: '',
  adminPhone: '',

  // 2. Legal Entity & Accreditation
  hospitalName: '',
  hospitalTagline: '',
  registrationNumber: '',
  taxNumber: '',
  accreditations: ['NABH Accredited'],

  // 3. Physical Location & Contact
  address: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  contactPhone: '',
  emergencyPhone: '',
  officialEmail: '',

  // 4. Operational & Billing Defaults
  currencyCode: 'INR',
  currencySymbol: '₹',
  timezone: 'Asia/Kolkata (IST, UTC+05:30)',
  invoicePrefix: 'INV-2026-',
  consultationGracePeriodDays: 7,
});

export const ProvisionHospitalModal: React.FC<ProvisionHospitalModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { provisionHospital } = useSuperAdmin();

  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [payload, setPayload] = useState<HospitalProvisioningPayload>(createInitialPayload);

  useEffect(() => {
    if (isOpen) {
      setActiveStep(1);
      setShowPassword(false);
      setErrorMsg(null);
      setPayload(createInitialPayload());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Auto-generate helper
  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pass = '';
    for (let i = 0; i < 10; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPayload((prev) => ({ ...prev, adminPassword: pass }));
  };

  const handleAccreditationToggle = (acc: string) => {
    setPayload((prev) => {
      const exists = prev.accreditations.includes(acc);
      return {
        ...prev,
        accreditations: exists
          ? prev.accreditations.filter((a) => a !== acc)
          : [...prev.accreditations, acc],
      };
    });
  };

  const handleCurrencyChange = (code: string) => {
    const matched = CURRENCY_OPTIONS.find((c) => c.code === code);
    setPayload((prev) => ({
      ...prev,
      currencyCode: code,
      currencySymbol: matched ? matched.symbol : '$',
    }));
  };

  // Step validation
  const validateStep = (step: number): boolean => {
    setErrorMsg(null);
    if (step === 1) {
      if (!payload.adminName.trim()) {
        setErrorMsg('Please enter the Administrator Full Name.');
        return false;
      }
      if (!payload.adminUsername.trim() || payload.adminUsername.length < 3) {
        setErrorMsg('Please provide a valid Admin Username (minimum 3 characters).');
        return false;
      }
      if (!payload.adminEmail.trim() || !payload.adminEmail.includes('@')) {
        setErrorMsg('Please provide a valid Official Email address.');
        return false;
      }
      if (!payload.adminPassword || payload.adminPassword.length < 6) {
        setErrorMsg('Admin initial password must be at least 6 characters long.');
        return false;
      }
      return true;
    }

    if (step === 2) {
      if (!payload.hospitalName.trim() || payload.hospitalName.length < 3) {
        setErrorMsg('Please enter the Legal Hospital Name.');
        return false;
      }
      if (!payload.registrationNumber.trim()) {
        setErrorMsg('Please provide the Hospital Legal Registration / License Number.');
        return false;
      }
      if (!payload.taxNumber.trim()) {
        setErrorMsg('Please provide the Hospital Tax ID / GSTIN / TIN.');
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (!payload.address.trim()) {
        setErrorMsg('Please provide the hospital physical address.');
        return false;
      }
      if (!payload.city.trim() || !payload.country.trim()) {
        setErrorMsg('City and Country are required.');
        return false;
      }
      if (!payload.contactPhone.trim()) {
        setErrorMsg('Please provide the main reception/contact phone number.');
        return false;
      }
      return true;
    }

    if (step === 4) {
      if (!payload.invoicePrefix.trim()) {
        setErrorMsg('Please provide an invoice prefix (e.g. INV-2026-).');
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (validateStep(activeStep)) {
      if (activeStep < 4) {
        // Auto-generate invoice prefix if stepping from 2 or 3
        if (activeStep === 2 && !payload.invoicePrefix.includes('-')) {
          const initials = payload.hospitalName
            .split(' ')
            .map((w) => w[0])
            .join('')
            .toUpperCase()
            .slice(0, 4);
          setPayload((prev) => ({
            ...prev,
            invoicePrefix: `INV-${initials || 'HOSP'}-2026-`,
          }));
        }
        setActiveStep((prev) => (prev + 1) as any);
      }
    }
  };

  const handlePrev = () => {
    setErrorMsg(null);
    if (activeStep > 1) {
      setActiveStep((prev) => (prev - 1) as any);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2) || !validateStep(3) || !validateStep(4)) {
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await provisionHospital(payload);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to provision hospital instance.');
      } else {
        if (onSuccess && res.hospital) {
          onSuccess(res.hospital.id);
        }
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while saving hospital business.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Provision New Hospital EMR Instance
              </h2>
              <p className="text-xs text-slate-400">
                Setup legal entity, administrator credentials, and operational defaults
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Step Navigation Strip */}
        <div className="px-6 py-3 bg-slate-950 border-b border-slate-800/80 grid grid-cols-4 gap-2 text-xs">
          {[
            { step: 1, label: '1. Admin Credentials', icon: UserCheck },
            { step: 2, label: '2. Legal Entity & Accreditations', icon: Building },
            { step: 3, label: '3. Location & Contact', icon: MapPin },
            { step: 4, label: '4. Operational & Defaults', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeStep === item.step;
            const isCompleted = activeStep > item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  if (activeStep > item.step || validateStep(activeStep)) {
                    setActiveStep(item.step as any);
                  }
                }}
                className={`py-2 px-2.5 rounded text-left transition-colors flex items-center gap-2 border ${
                  isCurrent
                    ? 'bg-purple-600 text-white border-purple-500 font-semibold shadow-sm'
                    : isCompleted
                    ? 'bg-slate-900 text-purple-300 border-purple-900/60 font-medium'
                    : 'bg-slate-900/40 text-slate-400 border-slate-800'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'text-white' : isCompleted ? 'text-purple-400' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-red-200 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* STEP 1: Administrator Credentials */}
          {activeStep === 1 && (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-purple-400" />
                  Administrator Identity & Security Credentials
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  This user will be provisioned as the master Hospital Administrator with full local rights to configure staff, doctors, and clinical services.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Administrator Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Rajesh Sharma"
                    value={payload.adminName}
                    onChange={(e) => setPayload({ ...payload, adminName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Official Admin Username <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. apollo_admin"
                    value={payload.adminUsername}
                    onChange={(e) => setPayload({ ...payload, adminUsername: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Administrator Email Address <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. admin@apollohealth.org"
                    value={payload.adminEmail}
                    onChange={(e) => setPayload({ ...payload, adminEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Administrator Direct Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 98765 12345"
                    value={payload.adminPhone}
                    onChange={(e) => setPayload({ ...payload, adminPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Initial Master Password <span className="text-red-400">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="text-[11px] text-purple-400 hover:text-purple-300 flex items-center gap-1 font-medium"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Generate Strong Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Minimum 6 characters"
                    value={payload.adminPassword}
                    onChange={(e) => setPayload({ ...payload, adminPassword: e.target.value })}
                    className="w-full px-3 py-2 pr-10 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  The administrator will use this password to sign in to their dedicated EMR dashboard.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: Legal Entity & Accreditation */}
          {activeStep === 2 && (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Building className="w-4 h-4 text-purple-400" />
                  Legal Entity, Tax & Clinical Accreditation
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Official registered identity displayed on patient slips, discharge summaries, and tax invoices.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Hospital Legal Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apollo Multispecialty Hospital & Research Centre"
                  value={payload.hospitalName}
                  onChange={(e) => setPayload({ ...payload, hospitalName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Hospital Tagline / Mission Subtitle
                </label>
                <input
                  type="text"
                  placeholder="e.g. Center of Excellence in Advanced Cardiac Care & Oncology"
                  value={payload.hospitalTagline}
                  onChange={(e) => setPayload({ ...payload, hospitalTagline: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Clinical Registration / License Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HOSP-REG-2026-KA-4910"
                    value={payload.registrationNumber}
                    onChange={(e) => setPayload({ ...payload, registrationNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Tax ID / GSTIN / TIN <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 29ABCDE1234F1Z5"
                    value={payload.taxNumber}
                    onChange={(e) => setPayload({ ...payload, taxNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Accreditation & Quality Badges
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AVAILABLE_ACCREDITATIONS.map((acc) => {
                    const isChecked = payload.accreditations.includes(acc);
                    return (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => handleAccreditationToggle(acc)}
                        className={`px-3 py-2 rounded text-left text-xs transition-colors border flex items-center justify-between ${
                          isChecked
                            ? 'bg-purple-950/60 border-purple-500 text-purple-200 font-medium'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span>{acc}</span>
                        {isChecked ? (
                          <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-slate-700" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Physical Location & Contact */}
          {activeStep === 3 && (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-purple-400" />
                  Physical Location & Emergency Contact Information
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Location details printed on OPD receipts, triage tokens, and laboratory test reports.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Street Address & Campus Landmark <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 154/11 Bannerghatta Road, Opposite IIM"
                  value={payload.address}
                  onChange={(e) => setPayload({ ...payload, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    City <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bengaluru"
                    value={payload.city}
                    onChange={(e) => setPayload({ ...payload, city: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    State / Province
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Karnataka"
                    value={payload.state}
                    onChange={(e) => setPayload({ ...payload, state: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 560076"
                    value={payload.postalCode}
                    onChange={(e) => setPayload({ ...payload, postalCode: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Country <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. India"
                    value={payload.country}
                    onChange={(e) => setPayload({ ...payload, country: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Reception / Contact Phone <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. +91 80 2630 4000"
                    value={payload.contactPhone}
                    onChange={(e) => setPayload({ ...payload, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Emergency / Hotline Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 80 1066"
                    value={payload.emergencyPhone}
                    onChange={(e) => setPayload({ ...payload, emergencyPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Hospital General Public Email
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. contact@apollo.org"
                    value={payload.officialEmail}
                    onChange={(e) => setPayload({ ...payload, officialEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Operational & Billing Defaults */}
          {activeStep === 4 && (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-purple-400" />
                  Operational, Billing & Consultation Defaults
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Parameters synchronized to the hospital’s internal system settings on first login.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Primary Currency & Symbol <span className="text-red-400">*</span>
                  </label>
                  <SearchableSelect
                    value={payload.currencyCode}
                    onChange={handleCurrencyChange}
                    options={CURRENCY_OPTIONS.map((c) => ({ value: c.code, label: c.label }))}
                    placeholder="Select or type currency..."
                    required
                    theme="dark"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white focus:border-purple-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Regional Timezone <span className="text-red-400">*</span>
                  </label>
                  <SearchableSelect
                    value={payload.timezone}
                    onChange={(val) => setPayload({ ...payload, timezone: val })}
                    options={TIMEZONE_OPTIONS.map((tz) => ({ value: tz, label: tz }))}
                    placeholder="Select or type timezone..."
                    required
                    theme="dark"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white focus:border-purple-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Invoice & Bill Number Prefix <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. INV-APO-2026-"
                    value={payload.invoicePrefix}
                    onChange={(e) => setPayload({ ...payload, invoicePrefix: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white placeholder-slate-500 focus:border-purple-500 outline-none font-mono"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Sequence format: {payload.invoicePrefix}00001
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    OPD Consultation Validity / Grace Period (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={payload.consultationGracePeriodDays}
                    onChange={(e) =>
                      setPayload({ ...payload, consultationGracePeriodDays: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded text-xs text-white focus:border-purple-500 outline-none font-mono"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Free follow-up window after initial doctor consultation.
                  </p>
                </div>
              </div>

              {/* Data Synchronization Preview Card */}
              <div className="p-3.5 rounded-lg bg-purple-950/40 border border-purple-800/40 text-xs space-y-2">
                <div className="flex items-center gap-2 text-purple-300 font-semibold">
                  <Shield className="w-4 h-4 text-purple-400" />
                  <span>Automatic Data Synchronization Guarantee:</span>
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  Upon first login by <strong>{payload.adminUsername || 'admin'}</strong>, these legal, contact, and operational parameters will automatically push to the hospital’s internal <em>System Settings</em> and <em>Pricing & Billing Engine</em>. The Super Admin account remains strictly quarantined from viewing clinical records.
                </p>
              </div>
            </div>
          )}
        </form>

        {/* Modal Footer Controls */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between">
          <div>
            {activeStep > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                className="px-3.5 py-1.5 rounded text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous Step</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
            >
              Cancel
            </button>

            {activeStep < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-1.5 rounded text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 transition-colors flex items-center gap-1.5 shadow-sm shadow-purple-950"
              >
                <span>Continue to Step {activeStep + 1}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-5 py-2 rounded text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 transition-all flex items-center gap-2 shadow-lg shadow-purple-950 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <span>Provisioning Instance...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm & Launch Hospital Instance</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
