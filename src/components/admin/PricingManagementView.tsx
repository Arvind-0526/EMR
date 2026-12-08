import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import {
  TrendingUp,
  Search,
  Plus,
  History,
  CheckCircle2,
  Clock,
  AlertCircle,
  Calendar,
  FileText,
  DollarSign,
  ArrowRight,
  Filter,
  X,
} from 'lucide-react';
import { ServicePriceVersion } from '../../types/admin';
import { SearchableSelect } from '../common/SearchableSelect';

export const PricingManagementView: React.FC = () => {
  const { services, priceVersions, publishPriceVersion, getPriceHistoryForService } = useAdmin();
  const { currentUser } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id || '');
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Superseded' | 'Scheduled'>('ALL');

  // Publish Form State
  const [targetServiceId, setTargetServiceId] = useState<string>(services[0]?.id || '');
  const [newPriceAmount, setNewPriceAmount] = useState<number>(450);
  const [effectiveFrom, setEffectiveFrom] = useState<string>(new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState<string>('');
  const [changeReason, setChangeReason] = useState<string>('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);

  const selectedService = services.find((s) => s.id === selectedServiceId) || services[0];
  const serviceHistory = selectedService ? getPriceHistoryForService(selectedService.id) : [];

  const filteredHistory = serviceHistory.filter((pv) => {
    if (statusFilter === 'ALL') return true;
    return pv.status === statusFilter;
  });

  const handleOpenPublish = (serviceId?: string) => {
    const sId = serviceId || selectedServiceId || services[0]?.id || '';
    setTargetServiceId(sId);
    const svc = services.find((s) => s.id === sId);
    setNewPriceAmount(svc ? svc.currentPrice : 500);
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
    setEffectiveTo('');
    setChangeReason('');
    setPublishError(null);
    setIsPublishModalOpen(true);
  };

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);

    if (!changeReason || changeReason.trim().length < 5) {
      setPublishError('Please enter a clinical justification or operational change reason (minimum 5 characters).');
      return;
    }

    if (newPriceAmount <= 0) {
      setPublishError('Price amount must be greater than zero.');
      return;
    }

    const res = publishPriceVersion(
      targetServiceId,
      Number(newPriceAmount),
      effectiveFrom,
      changeReason.trim(),
      effectiveTo || undefined
    );

    if (res.success) {
      setPublishSuccess(`Price version published successfully for ${res.version?.serviceName}.`);
      setIsPublishModalOpen(false);
      setSelectedServiceId(targetServiceId);
      setTimeout(() => setPublishSuccess(null), 4000);
    } else {
      setPublishError(res.error || 'Failed to publish price version.');
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            <span>Versioned Pricing Engine & Tariff Audit</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-slate-100 text-slate-700">
              {priceVersions.length} Price Records
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Publish fee revisions without code changes while preserving immutable historical rates (Phase 1 Specification · Section 3B & 4D).
          </p>
        </div>

        <button
          onClick={() => handleOpenPublish()}
          className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Publish New Price Version</span>
        </button>
      </div>

      {publishSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-md text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{publishSuccess}</span>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Services List Panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <span>Select Hospital Service</span>
            </h3>
            <span className="text-[10px] font-mono font-bold text-slate-400">
              {services.length} Items
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search service name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
            {services
              .filter(
                (s) =>
                  s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  s.serviceCode.toLowerCase().includes(searchTerm.toLowerCase())
              )
              .map((svc) => {
                const isSelected = selectedService?.id === svc.id;

                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`w-full text-left p-2.5 rounded transition-all border flex items-center justify-between text-xs ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold ring-1 ring-emerald-300 shadow-2xs'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-mono text-[10px] text-blue-700">{svc.serviceCode}</div>
                      <div className="font-semibold truncate text-slate-900 mt-0.5">{svc.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{svc.categoryCode}</div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-emerald-700">
                        {svc.currencyCode} {svc.currentPrice}
                      </div>
                      <div className="text-[9px] text-slate-400 mt-0.5">{svc.unitLabel}</div>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>

        {/* Price History & Versioning Panel */}
        <div className="lg:col-span-2 space-y-4">
          {selectedService ? (
            <>
              {/* Selected Service Card */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      {selectedService.serviceCode}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      {selectedService.categoryCode}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-1.5">{selectedService.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedService.description}</p>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 sm:text-right shrink-0">
                  <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                    Current Active Price
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 mt-0.5">
                    {selectedService.currencyCode} {selectedService.currentPrice.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-emerald-600 mt-0.5">{selectedService.unitLabel}</div>
                </div>
              </div>

              {/* Price Version History Table */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-slate-600" />
                    <span className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                      Price Versioning History & Audit Trail
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-slate-400" />
                    <SearchableSelect
                      value={statusFilter}
                      onChange={(val) => setStatusFilter(val as any)}
                      options={[
                        { value: 'ALL', label: 'All Versions' },
                        { value: 'Active', label: 'Active Only' },
                        { value: 'Superseded', label: 'Superseded Only' },
                        { value: 'Scheduled', label: 'Scheduled Only' },
                      ]}
                      placeholder="Filter versions..."
                      className="w-36 px-2 py-1 text-xs bg-white border border-slate-200 rounded outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/50 text-slate-600 font-semibold uppercase text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Tariff Rate</th>
                        <th className="px-4 py-2.5">Effective Dates</th>
                        <th className="px-4 py-2.5">Justification / Change Reason</th>
                        <th className="px-4 py-2.5">Author</th>
                        <th className="px-4 py-2.5">Created At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredHistory.length > 0 ? (
                        filteredHistory.map((pv) => (
                          <tr key={pv.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  pv.status === 'Active'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : pv.status === 'Superseded'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {pv.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-slate-900 text-sm">
                              {pv.currencyCode} {pv.priceAmount.toFixed(2)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                              <div>From: <strong className="text-slate-800">{pv.effectiveFrom}</strong></div>
                              {pv.effectiveTo && (
                                <div className="text-slate-400">To: {pv.effectiveTo}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-700 text-xs max-w-xs">
                              {pv.changeReason}
                            </td>
                            <td className="px-4 py-3 text-slate-600 text-[11px]">
                              {pv.createdBy}
                            </td>
                            <td className="px-4 py-3 font-mono text-[10px] text-slate-400">
                              {pv.createdAt}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-xs">
                            No price history records found matching current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-slate-500 text-xs">
              Select a hospital service to inspect its tariff history or publish an updated price.
            </div>
          )}
        </div>
      </div>

      {/* Publish Price Version Modal */}
      {isPublishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 border border-slate-300">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>Publish New Price Version</span>
              </h3>
              <button onClick={() => setIsPublishModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {publishError && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{publishError}</span>
              </div>
            )}

            <form onSubmit={handlePublishSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Select Service *</label>
                <SearchableSelect
                  value={targetServiceId}
                  onChange={(val) => {
                    setTargetServiceId(val);
                    const svc = services.find((s) => s.id === val);
                    if (svc) setNewPriceAmount(svc.currentPrice);
                  }}
                  options={services.map((s) => ({
                    value: s.id,
                    label: `${s.serviceCode} — ${s.name} (Current: ${s.currencyCode} ${s.currentPrice})`,
                  }))}
                  placeholder="Select or type service code / name..."
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    New Rate ({selectedService?.currencyCode || 'INR'}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={newPriceAmount}
                    onChange={(e) => setNewPriceAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded outline-none focus:border-emerald-600 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Effective From Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded outline-none focus:border-emerald-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Effective Until (Optional expiry or scheduled end)
                </label>
                <input
                  type="date"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded outline-none focus:border-emerald-600 font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Mandatory Clinical Justification / Change Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Annual hospital tariff revision approved by Hospital Board; increased reagent and laboratory testing consumables expense..."
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded outline-none focus:border-emerald-600"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Recorded permanently in the medicolegal audit trail for governance compliance.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 mt-4">
                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded shadow-xs"
                >
                  Publish Price Version
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
