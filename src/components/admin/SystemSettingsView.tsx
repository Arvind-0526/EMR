import React, { useState, useEffect } from 'react';
import { useAdmin } from '../../store/adminContext';
import {
  Settings,
  Building,
  Save,
  CheckCircle2,
  MapPin,
  Receipt,
  Lock,
} from 'lucide-react';

export const SystemSettingsView: React.FC = () => {
  const { settings, updateSettings } = useAdmin();

  const [formState, setFormState] = useState(settings);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    setFormState(settings);
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { currencyCode: _lockedCode, currencySymbol: _lockedSymbol, hospitalId: _lockedHospId, ...editableSettings } = formState;
    updateSettings(editableSettings);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-600" />
            <span>Hospital Operational & System Settings</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Global healthcare profile, clinical defaults, currency configuration, and security thresholds (Phase 1 Specification · Section 3B).
          </p>
        </div>

        {isSaved && (
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded flex items-center gap-1.5 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Settings Saved & Synced</span>
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Hospital Identity */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Building className="w-4 h-4 text-blue-600" />
              <span>Hospital Legal Entity & Accreditation</span>
            </h2>
            <span className="text-[10px] text-slate-400 font-mono">Profile Identity</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Hospital Official Name *
              </label>
              <input
                type="text"
                required
                value={formState.hospitalName}
                onChange={(e) => setFormState({ ...formState, hospitalName: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Official Tagline / Subtitle
              </label>
              <input
                type="text"
                value={formState.hospitalTagline}
                onChange={(e) => setFormState({ ...formState, hospitalTagline: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Hospital Registration Number
              </label>
              <input
                type="text"
                value={formState.registrationNumber}
                onChange={(e) => setFormState({ ...formState, registrationNumber: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Accreditations
              </label>
              <input
                type="text"
                value={formState.accreditation}
                onChange={(e) => setFormState({ ...formState, accreditation: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Tax Identification / GSTIN
              </label>
              <input
                type="text"
                value={formState.taxNumber}
                onChange={(e) => setFormState({ ...formState, taxNumber: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Contact & Location */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>Contact & Physical Facility Location</span>
            </h2>
            <span className="text-[10px] text-slate-400 font-mono">Invoicing Coordinates</span>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Facility Street Address *
            </label>
            <input
              type="text"
              required
              value={formState.address}
              onChange={(e) => setFormState({ ...formState, address: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">City</label>
              <input
                type="text"
                value={formState.city}
                onChange={(e) => setFormState({ ...formState, city: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">State / Province</label>
              <input
                type="text"
                value={formState.state}
                onChange={(e) => setFormState({ ...formState, state: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Postal Code</label>
              <input
                type="text"
                value={formState.postalCode}
                onChange={(e) => setFormState({ ...formState, postalCode: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Country</label>
              <input
                type="text"
                value={formState.country}
                onChange={(e) => setFormState({ ...formState, country: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Hospital Contact Phone</label>
              <input
                type="text"
                value={formState.contactPhone}
                onChange={(e) => setFormState({ ...formState, contactPhone: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">24x7 Emergency Line</label>
              <input
                type="text"
                value={formState.emergencyPhone}
                onChange={(e) => setFormState({ ...formState, emergencyPhone: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono font-bold text-red-600"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Official Administration Email</label>
              <input
                type="email"
                value={formState.contactEmail}
                onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Operational & Financial Defaults */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Receipt className="w-4 h-4 text-purple-600" />
              <span>Operational & Billing Defaults</span>
            </h2>
            <span className="text-[10px] text-slate-400 font-mono">Currency & Timezone</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 flex items-center justify-between mb-1">
                <span>Currency Code</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Locked</span>
                </span>
              </label>
              <div
                aria-readonly="true"
                className="w-full px-3 py-1.5 text-xs bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700 flex items-center justify-between select-none cursor-not-allowed"
                title="Currency is permanently locked to the selection configured by Global Super Admin."
              >
                <span>
                  {settings.currencyCode} ({settings.currencySymbol})
                </span>
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Set by Super Admin during business provisioning
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Invoice Prefix</label>
              <input
                type="text"
                value={formState.invoicePrefix}
                onChange={(e) => setFormState({ ...formState, invoicePrefix: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Timezone</label>
              <input
                type="text"
                value={formState.timezone}
                onChange={(e) => setFormState({ ...formState, timezone: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Consultation Grace (Days)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={formState.consultationGracePeriodDays}
                onChange={(e) => setFormState({ ...formState, consultationGracePeriodDays: Number(e.target.value) })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Security & Session Policies */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-600" />
              <span>Authentication & Security Policies</span>
            </h2>
            <span className="text-[10px] text-slate-400 font-mono">Zero Trust Controls</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Account Lockout Threshold (Failed attempts before temporary lock)
              </label>
              <input
                type="number"
                min={3}
                max={10}
                value={formState.autoLockoutAttempts}
                onChange={(e) => setFormState({ ...formState, autoLockoutAttempts: Number(e.target.value) })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
              <p className="text-[10px] text-slate-400 mt-1">Recommended: 5 attempts before 15-minute lockout</p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Workstation Session Inactivity Timeout (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={formState.sessionTimeoutMinutes}
                onChange={(e) => setFormState({ ...formState, sessionTimeoutMinutes: Number(e.target.value) })}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
              />
              <p className="text-[10px] text-slate-400 mt-1">Hospital workstations auto-lock after specified inactivity</p>
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>Save Hospital Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
};
