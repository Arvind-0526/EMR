import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import {
  Search,
  Plus,
  Edit2,
  Tag,
  TrendingUp,
  X,
  Lock,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { BillableService } from '../../types/admin';
import { SearchableSelect } from '../common/SearchableSelect';

const LAB_SEPARATED_CATEGORY_CODES = new Set(['laboratory', 'radiology']);

type PendingTwoFactorAction =
  | { type: 'TOGGLE_STATUS'; service: BillableService }
  | { type: 'EDIT_SERVICE'; service: BillableService }
  | null;

const generateOtpCode = () => String(Math.floor(100000 + Math.random() * 900000));

export const ServiceCatalogueView: React.FC = () => {
  const { services, categories, settings, addService, updateService, toggleServiceStatus, labTests } = useAdmin();
  const { currentUser, navigate } = useAuth();

  const lockedCurrencyCode = settings.currencyCode || 'INR';
  const lockedCurrencySymbol = settings.currencySymbol || '₹';

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<BillableService | null>(null);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  // 2-Factor Confirmation State
  const [pending2FA, setPending2FA] = useState<PendingTwoFactorAction>(null);
  const [generatedOtp, setGeneratedOtp] = useState<string>(generateOtpCode);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  // Form state
  const [serviceCode, setServiceCode] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-1');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [unitLabel, setUnitLabel] = useState('per consultation');
  const [requiresOrder, setRequiresOrder] = useState(false);
  const [initialPrice, setInitialPrice] = useState(250);
  const [changeReason, setChangeReason] = useState('New hospital service item configuration');

  const generalCategories = categories.filter((c) => !LAB_SEPARATED_CATEGORY_CODES.has(c.code));
  const generalServices = services.filter((s) => !LAB_SEPARATED_CATEGORY_CODES.has(s.categoryCode));

  const filteredServices = generalServices.filter((s) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(term) ||
      s.serviceCode.toLowerCase().includes(term) ||
      s.description.toLowerCase().includes(term);

    const matchesCategory = selectedCategory === 'ALL' || s.categoryCode === selectedCategory;
    const matchesStatus =
      selectedStatus === 'ALL' ||
      (selectedStatus === 'ACTIVE' && s.isActive) ||
      (selectedStatus === 'INACTIVE' && !s.isActive);

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const handleOpenAdd = () => {
    setEditingService(null);
    setServiceCode(`SRV-${categories[0]?.code.toUpperCase().slice(0, 3)}-${String(services.length + 1).padStart(3, '0')}`);
    setCategoryId(categories[0]?.id || 'cat-1');
    setName('');
    setDescription('');
    setUnitLabel('per service');
    setRequiresOrder(false);
    setInitialPrice(250);
    setChangeReason('New hospital service item configuration');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (s: BillableService) => {
    setEditingService(s);
    setServiceCode(s.serviceCode);
    setCategoryId(s.categoryId);
    setName(s.name);
    setDescription(s.description);
    setUnitLabel(s.unitLabel);
    setRequiresOrder(s.requiresOrder);
    setIsModalOpen(true);
  };

  const openTwoFactorPrompt = (action: Exclude<PendingTwoFactorAction, null>) => {
    setPending2FA(action);
    setGeneratedOtp(generateOtpCode());
    setAdminPasswordInput('');
    setShowAdminPassword(false);
    setOtpInput('');
    setTwoFactorError(null);
  };

  const closeTwoFactorPrompt = () => {
    setPending2FA(null);
    setAdminPasswordInput('');
    setOtpInput('');
    setTwoFactorError(null);
  };

  const verifyBusinessAdminPassword = (enteredPassword: string): boolean => {
    const trimmed = enteredPassword.trim();
    if (!trimmed) return false;

    if (currentUser?.password && currentUser.password !== '••••••••') {
      if (currentUser.password.trim() === trimmed) return true;
    }

    // Fallback: verify against provisioned hospital record ONLY if currentUser is the primary Business Admin
    if (currentUser?.role === 'Admin') {
      try {
        const hospRaw = localStorage.getItem('pulse_emr_super_admin_hospitals_v5');
        if (hospRaw) {
          const hosps = JSON.parse(hospRaw);
          if (Array.isArray(hosps)) {
            const matchedHosp = hosps.find(
              (h: any) =>
                (currentUser?.hospitalId && h.id === currentUser.hospitalId) ||
                (currentUser?.username && h.adminUsername?.toLowerCase() === currentUser.username.toLowerCase())
            );
            if (matchedHosp?.adminPassword && matchedHosp.adminPassword.trim() === trimmed) {
              return true;
            }
          }
        }
      } catch (e) {}
    }

    return false;
  };

  const handleConfirmTwoFactor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending2FA) return;
    setTwoFactorError(null);

    // Factor 1: Verify Business Admin Account Password
    if (!verifyBusinessAdminPassword(adminPasswordInput)) {
      setTwoFactorError('Factor 1 failed: Incorrect administrator account password.');
      return;
    }

    // Factor 2: Verify 6-Digit One-Time Security Code
    if (otpInput.trim() !== generatedOtp) {
      setTwoFactorError('Factor 2 failed: Invalid 6-digit security verification code.');
      return;
    }

    const { type, service } = pending2FA;
    closeTwoFactorPrompt();

    if (type === 'TOGGLE_STATUS') {
      const nextState = !service.isActive;
      toggleServiceStatus(service.id);
      setActionSuccessMessage(
        `2FA Verified: "${service.name}" (${service.serviceCode}) is now ${nextState ? 'ACTIVE' : 'INACTIVE'}.`
      );
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } else if (type === 'EDIT_SERVICE') {
      handleOpenEdit(service);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceCode.trim() || !name.trim()) return;

    const cat = categories.find((c) => c.id === categoryId) || categories[0];

    if (editingService) {
      updateService(editingService.id, {
        serviceCode: serviceCode.trim().toUpperCase(),
        categoryId,
        categoryCode: cat.code,
        name: name.trim(),
        description: description.trim(),
        unitLabel: unitLabel.trim(),
        requiresOrder,
      });
      setActionSuccessMessage(`Updated service "${name.trim()}" (${serviceCode.trim().toUpperCase()}).`);
      setTimeout(() => setActionSuccessMessage(null), 3500);
    } else {
      addService(
        {
          serviceCode: serviceCode.trim().toUpperCase(),
          categoryId,
          categoryCode: cat.code,
          name: name.trim(),
          description: description.trim(),
          unitLabel: unitLabel.trim(),
          requiresOrder,
          isActive: true,
          currencyCode: lockedCurrencyCode,
          createdBy: currentUser?.name || 'Master Administrator',
          updatedBy: currentUser?.name || 'Master Administrator',
        },
        Number(initialPrice),
        changeReason.trim()
      );
      setActionSuccessMessage(`Created billable service "${name.trim()}" (${serviceCode.trim().toUpperCase()}).`);
      setTimeout(() => setActionSuccessMessage(null), 3500);
    }

    setIsModalOpen(false);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Tag className="w-5 h-5 text-blue-600" />
            <span>Service & Tariff Catalogue</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-slate-100 text-slate-700">
              {generalServices.length} Services
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Master catalogue for Doctor consultations, clinical procedures, registrations, and general hospital services.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700"
            title="Hospital billing currency is locked by Super Admin"
          >
            <Lock className="w-3 h-3 text-amber-600" />
            <span>Currency: {lockedCurrencyCode} ({lockedCurrencySymbol})</span>
          </span>
          <button
            onClick={handleOpenAdd}
            className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Billable Service</span>
          </button>
        </div>
      </div>

      {actionSuccessMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {/* Separated Lab Tests Callout */}
      <div className="px-4 py-2.5 bg-teal-50/70 border border-teal-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-teal-900">
          <strong>Lab &amp; Diagnostic Tests</strong> (Blood, Imaging/Scan, Urine, Cardiac, Hormonal, Microbiology) are managed in the dedicated <strong>Lab Tests</strong> module ({labTests.filter((lt) => lt.isActive).length} active tests).
        </span>
        <button
          type="button"
          onClick={() => navigate('/admin/lab-tests')}
          className="px-2.5 py-1 text-[11px] font-bold text-teal-800 bg-white hover:bg-teal-100 border border-teal-300 rounded cursor-pointer"
        >
          Open Lab Tests Catalogue →
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search services by name, service code (e.g. SRV-LAB-CBC), or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-600 outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Category:</span>
            <SearchableSelect
              value={selectedCategory}
              onChange={setSelectedCategory}
              options={[
                { value: 'ALL', label: 'All Categories' },
                ...generalCategories.map((c) => ({ value: c.code, label: c.name })),
              ]}
              placeholder="Filter category..."
              className="w-44 px-2 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Status:</span>
            <SearchableSelect
              value={selectedStatus}
              onChange={setSelectedStatus}
              options={[
                { value: 'ALL', label: 'All' },
                { value: 'ACTIVE', label: 'Active Only' },
                { value: 'INACTIVE', label: 'Inactive Only' },
              ]}
              placeholder="Filter status..."
              className="w-32 px-2 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Services Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Service Code</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Service Name & Description</th>
                <th className="px-4 py-3">Unit Label</th>
                <th className="px-4 py-3">Doctor Order Req.</th>
                <th className="px-4 py-3 text-right">Current Price</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredServices.length > 0 ? (
                filteredServices.map((svc) => (
                  <tr key={svc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">
                      {svc.serviceCode}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        svc.categoryCode === 'consultation' ? 'bg-indigo-50 text-indigo-800 border border-indigo-200' :
                        svc.categoryCode === 'laboratory' ? 'bg-teal-50 text-teal-800 border border-teal-200' :
                        svc.categoryCode === 'procedure' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                        svc.categoryCode === 'registration' ? 'bg-blue-50 text-blue-800 border border-blue-200' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {svc.categoryCode.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{svc.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 max-w-sm line-clamp-1">
                        {svc.description}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-[11px]">
                      {svc.unitLabel}
                    </td>
                    <td className="px-4 py-3">
                      {svc.requiresOrder ? (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                          Order Required
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-medium">
                          Direct Service
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {lockedCurrencyCode} {svc.currentPrice.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={svc.isActive}
                          aria-label={`Toggle ${svc.name} status (${svc.isActive ? 'Active' : 'Inactive'})`}
                          onClick={() => openTwoFactorPrompt({ type: 'TOGGLE_STATUS', service: svc })}
                          title={`Click to ${svc.isActive ? 'deactivate' : 'activate'} service (2FA verification required)`}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 ${
                            svc.isActive ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                              svc.isActive ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide min-w-[46px] text-left ${
                            svc.isActive ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {svc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openTwoFactorPrompt({ type: 'EDIT_SERVICE', service: svc })}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded transition-colors"
                        title="Edit Service (2FA verification required)"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-xs">
                    No services found matching current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2-Factor Security Confirmation Modal */}
      {pending2FA && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full border border-slate-300 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  2-Factor Security Verification
                </span>
              </div>
              <button
                type="button"
                onClick={closeTwoFactorPrompt}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmTwoFactor} className="p-5 space-y-4">
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  {pending2FA.type === 'TOGGLE_STATUS'
                    ? `Confirm Service Status Change (${pending2FA.service.isActive ? 'ACTIVE → INACTIVE' : 'INACTIVE → ACTIVE'})`
                    : 'Authorize Edit Billable Service Record'}
                </div>
                <div className="text-xs font-bold text-slate-900">
                  {pending2FA.service.name}
                </div>
                <div className="text-[11px] font-mono text-slate-600">
                  Code: {pending2FA.service.serviceCode} · Current Rate: {lockedCurrencyCode} {pending2FA.service.currentPrice.toFixed(2)}
                </div>
              </div>

              {twoFactorError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{twoFactorError}</span>
                </div>
              )}

              {/* Factor 1: Business Admin Account Password */}
              <div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Factor 1: Administrator Account Password *</span>
                </label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    placeholder="Enter your admin login password"
                    value={adminPasswordInput}
                    onChange={(e) => {
                      setAdminPasswordInput(e.target.value);
                      setTwoFactorError(null);
                    }}
                    className="w-full px-3 py-1.5 pr-9 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title={showAdminPassword ? 'Hide password' : 'Show password'}
                  >
                    {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Factor 2: One-Time 6-Digit Security Code */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  <span>Factor 2: 6-Digit Verification Code *</span>
                </label>

                <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Security Token Challenge
                    </div>
                    <div className="text-base font-mono font-extrabold tracking-[0.25em] text-slate-900 select-all">
                      {generatedOtp}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setGeneratedOtp(generateOtpCode());
                      setOtpInput('');
                      setTwoFactorError(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-blue-700 bg-white border border-slate-200 rounded transition-colors"
                    title="Generate new 6-digit security token"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>New Code</span>
                  </button>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="Enter 6-digit verification code above"
                  value={otpInput}
                  onChange={(e) => {
                    setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setTwoFactorError(null);
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono font-bold tracking-[0.2em]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeTwoFactorPrompt}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {pending2FA.type === 'TOGGLE_STATUS'
                      ? 'Verify & Update Status'
                      : 'Verify & Open Editor'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Service Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 border border-slate-300">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" />
                <span>{editingService ? 'Edit Billable Service' : 'Add Billable Service'}</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3.5 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Service Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SRV-LAB-LIP"
                    value={serviceCode}
                    onChange={(e) => setServiceCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Category *</label>
                  <SearchableSelect
                    value={categoryId}
                    onChange={(val) => {
                      setCategoryId(val);
                      const cat = categories.find((c) => c.id === val);
                      if (cat && !editingService) {
                        setUnitLabel(cat.code === 'consultation' ? 'per consultation' : cat.code === 'laboratory' ? 'per test' : 'per service');
                      }
                    }}
                    options={generalCategories.map((c) => ({ value: c.id, label: c.name }))}
                    placeholder="Select or type category..."
                    required
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Service Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Complete Blood Count (CBC) with Platelets"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Unit Label *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. per test, per consultation"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between mb-1">
                    <span>Currency</span>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 rounded">
                      <Lock className="w-2.5 h-2.5" />
                      <span>Locked</span>
                    </span>
                  </label>
                  <div
                    aria-readonly="true"
                    className="w-full px-3 py-1.5 text-xs bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700 flex items-center justify-between cursor-not-allowed select-none"
                    title="Currency is locked to the Super Admin provisioned currency"
                  >
                    <span>
                      {lockedCurrencyCode} ({lockedCurrencySymbol})
                    </span>
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Clinical diagnostic methodology or service description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={requiresOrder}
                    onChange={(e) => setRequiresOrder(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                  />
                  <span>Requires Physician Clinical Order (e.g. Lab or Radiology requisition)</span>
                </label>
              </div>

              {!editingService && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2.5 mt-2">
                  <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Initial Versioned Price Baseline</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                        Initial Tariff Price ({lockedCurrencyCode}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={initialPrice}
                        onChange={(e) => setInitialPrice(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded outline-none font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                        Change Reason / Justification *
                      </label>
                      <input
                        type="text"
                        required
                        value={changeReason}
                        onChange={(e) => setChangeReason(e.target.value)}
                        className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 mt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs"
                >
                  {editingService ? 'Save Changes' : 'Create Billable Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
