import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  History,
  Package,
  Plus,
  RefreshCw,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { getHospitalDateTimeParts } from '../../utils/timezone';
import {
  CsvInventoryParseResult,
  REQUIRED_INVENTORY_CSV_HEADERS,
  formatUsd,
  parseAndValidateInventoryCsv,
  previewCandidateEligibility,
} from '../../utils/prescriptionPricingEngine';

type ActivePanelTab = 'upload' | 'snapshot' | 'logs';
type PreviewFilter = 'all' | 'ready' | 'warnings' | 'errors';

export const PharmacyStockImportView: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    pharmacyInventory,
    inventoryImportLogs,
    hospitalTimezone,
    syncPharmacyInventoryCsv,
  } = useEMR();

  const todayYmd = useMemo(
    () => getHospitalDateTimeParts(Date.now(), hospitalTimezone).dateStr,
    [hospitalTimezone]
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ActivePanelTab>('upload');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<CsvInventoryParseResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('all');
  const [syncMode, setSyncMode] = useState<'snapshot' | 'merge'>('snapshot');
  const [isDragging, setIsDragging] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [inventorySearch, setInventorySearch] = useState('');
  const [showAddBatchForm, setShowAddBatchForm] = useState(false);
  const [batchForm, setBatchForm] = useState({
    medicineCode: '',
    medicineName: '',
    genericName: '',
    category: 'General',
    unitType: 'strip',
    batchNumber: '',
    expiryDate: '',
    addedStock: '',
    buyingCost: '0.00',
    retailPrice: '0.00',
  });

  const handlePrefillFromExisting = (inventoryId: string) => {
    const found = pharmacyInventory.find((it) => it.id === inventoryId);
    if (!found) return;
    setBatchForm({
      medicineCode: found.medicineCode,
      medicineName: found.medicineName,
      genericName: found.genericName || '',
      category: found.category || 'General',
      unitType: found.unitType || 'strip',
      batchNumber: found.batchNumber,
      expiryDate: found.expiryDate,
      addedStock: '',
      buyingCost: String(found.buyingCost ?? 0),
      retailPrice: String(found.retailPrice ?? 0),
    });
  };

  const handleAddBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const medCode = batchForm.medicineCode.trim();
    const medName = batchForm.medicineName.trim();
    const batchNum = batchForm.batchNumber.trim();
    const expDate = batchForm.expiryDate.trim();
    const qtyToAdd = Number(batchForm.addedStock);
    const buying = Number(batchForm.buyingCost || 0);
    const retail = Number(batchForm.retailPrice || 0);

    if (!medCode || !medName || !batchNum || !expDate || !Number.isFinite(qtyToAdd) || qtyToAdd <= 0) {
      setSyncMessage({
        type: 'error',
        text: 'Enter Medicine Code, Medicine Name, Batch Number, Expiry Date, and a positive quantity to add.',
      });
      return;
    }

    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const res = await syncPharmacyInventoryCsv({
        filename: `manual_batch_${medCode}_${batchNum}.csv`,
        uploadedBy: currentUser?.name || 'Business Admin',
        snapshotDate: todayYmd,
        syncMode: 'add',
        totalRecords: 1,
        validRecords: 1,
        warningRecords: expDate < todayYmd ? 1 : 0,
        rows: [
          {
            medicineCode: medCode,
            medicineName: medName,
            genericName: batchForm.genericName.trim(),
            category: batchForm.category.trim() || 'General',
            unitType: batchForm.unitType.trim() || 'strip',
            batchNumber: batchNum,
            expiryDate: expDate,
            availableStock: Math.floor(qtyToAdd),
            buyingCost: Number.isFinite(buying) && buying >= 0 ? buying : 0,
            retailPrice: Number.isFinite(retail) && retail >= 0 ? retail : 0,
            snapshotDate: todayYmd,
          },
        ],
      });

      if (res.success) {
        setSyncMessage({
          type: 'success',
          text: `Added ${Math.floor(qtyToAdd)} ${batchForm.unitType.trim() || 'units'} to ${medName} (Batch ${batchNum}).`,
        });
        setShowAddBatchForm(false);
        setBatchForm({
          medicineCode: '',
          medicineName: '',
          genericName: '',
          category: 'General',
          unitType: 'strip',
          batchNumber: '',
          expiryDate: '',
          addedStock: '',
          buyingCost: '0.00',
          retailPrice: '0.00',
        });
      }
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add medication batch.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setSyncMessage(null);
    setSelectedFileName(file.name);

    try {
      const text = await file.text();
      const parsed = parseAndValidateInventoryCsv(text, todayYmd);
      setParseResult(parsed);
      setPreviewFilter('all');
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to read CSV file.',
      });
    }
  };

  const handleDownloadTemplate = () => {
    const csvContent = `${REQUIRED_INVENTORY_CSV_HEADERS.join(',')}\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pharmacy_stock_template_${todayYmd}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmSync = async () => {
    if (!parseResult || parseResult.validRowsCount === 0 || parseResult.errorRowsCount > 0) return;

    setIsSyncing(true);
    setSyncMessage(null);

    try {
      const validRows = parseResult.rows
        .filter((row) => row.isValid)
        .map((row) => ({
          medicineCode: row.medicineCode,
          medicineName: row.medicineName,
          genericName: row.genericName,
          category: row.category,
          unitType: row.unitType,
          batchNumber: row.batchNumber,
          expiryDate: row.expiryDate,
          availableStock: row.availableStock,
          buyingCost: row.buyingCost,
          retailPrice: row.retailPrice,
          snapshotDate: row.snapshotDate || todayYmd,
        }));

      const snapshotDates = validRows.map((r) => r.snapshotDate).filter(Boolean).sort();
      const latestSnapshotDate = snapshotDates[snapshotDates.length - 1] || todayYmd;

      const res = await syncPharmacyInventoryCsv({
        filename: selectedFileName || `pharmacy_stock_${latestSnapshotDate}.csv`,
        uploadedBy: currentUser?.name || 'Business Admin',
        snapshotDate: latestSnapshotDate,
        syncMode,
        totalRecords: parseResult.totalRows,
        validRecords: parseResult.validRowsCount,
        warningRecords: parseResult.warningRowsCount,
        rows: validRows,
      });

      if (res.success) {
        setSyncMessage({
          type: 'success',
          text: `Synced ${res.syncedCount} inventory batch record(s) with exact CSV stock values (${
            syncMode === 'snapshot' ? 'Full Daily Snapshot' : 'Batch Overwrite'
          }) for ${latestSnapshotDate}.`,
        });
        setParseResult(null);
        setSelectedFileName('');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        setActiveTab('snapshot');
      }
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Stock sync failed.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const existingBatchStockMap = useMemo(() => {
    const map = new Map<string, number>();
    pharmacyInventory.forEach((item) => {
      const k = `${item.medicineCode.trim().toUpperCase()}||${item.batchNumber.trim().toUpperCase()}`;
      map.set(k, item.availableStock);
    });
    return map;
  }, [pharmacyInventory]);

  const filteredPreviewRows = useMemo(() => {
    if (!parseResult) return [];
    if (previewFilter === 'ready') {
      return parseResult.rows.filter(
        (r) => r.isValid && !r.isExpired && !r.isOutOfStock
      );
    }
    if (previewFilter === 'warnings') {
      return parseResult.rows.filter((r) => r.isValid && r.warnings.length > 0);
    }
    if (previewFilter === 'errors') {
      return parseResult.rows.filter((r) => !r.isValid);
    }
    return parseResult.rows;
  }, [parseResult, previewFilter]);

  const filteredSnapshot = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    const sorted = [...pharmacyInventory].sort((a, b) => {
      const nameCmp = a.medicineName.localeCompare(b.medicineName);
      if (nameCmp !== 0) return nameCmp;
      return a.expiryDate.localeCompare(b.expiryDate);
    });
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.medicineName.toLowerCase().includes(q) ||
        item.genericName.toLowerCase().includes(q) ||
        item.medicineCode.toLowerCase().includes(q) ||
        item.batchNumber.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [pharmacyInventory, inventorySearch]);

  const snapshotMetrics = useMemo(() => {
    let activeBatches = 0;
    let outOfStock = 0;
    let expired = 0;
    let totalUnits = 0;
    for (const item of pharmacyInventory) {
      if (item.expiryDate < todayYmd) {
        expired += 1;
      } else if (item.availableStock <= 0) {
        outOfStock += 1;
      } else {
        activeBatches += 1;
        totalUnits += item.availableStock;
      }
    }
    return { activeBatches, outOfStock, expired, totalUnits };
  }, [pharmacyInventory, todayYmd]);

  const renderLiveStockTable = () => (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Database className="w-4 h-4 text-teal-600" />
          Current Stock Levels (`pharmacy_inventory`)
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={inventorySearch}
            onChange={(e) => setInventorySearch(e.target.value)}
            placeholder="Search medicine, code, or batch..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3">Code &amp; Medicine</th>
              <th className="py-2.5 px-3">Generic / Category</th>
              <th className="py-2.5 px-3">Batch &amp; Expiry</th>
              <th className="py-2.5 px-3 text-right">Available Stock</th>
              <th className="py-2.5 px-3 text-right">Buying Cost</th>
              <th className="py-2.5 px-3 text-right">Retail Price</th>
              <th className="py-2.5 px-3">1st Unit Rule Preview</th>
              <th className="py-2.5 px-3">Snapshot Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredSnapshot.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">
                  No synced pharmacy stock records found. Upload a daily CSV snapshot or add a medication batch to populate stock.
                </td>
              </tr>
            ) : (
              filteredSnapshot.map((item) => {
                const isExpired = item.expiryDate < todayYmd;
                const isOut = item.availableStock <= 0;
                const isLow = !isOut && item.availableStock <= 10;
                const firstUnitRule = previewCandidateEligibility(item.buyingCost, 2.0);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{item.medicineName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{item.medicineCode}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <div>{item.genericName || '-'}</div>
                      <div className="text-[11px] text-slate-400">{item.category || '-'}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono text-slate-800">{item.batchNumber}</div>
                      <div
                        className={`text-[11px] ${
                          isExpired ? 'text-rose-600 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        Exp: {item.expiryDate} {isExpired ? '(EXPIRED)' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] ${
                          isOut
                            ? 'bg-rose-100 text-rose-700'
                            : isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {item.availableStock} {item.unitType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                      {formatUsd(item.buyingCost)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                      {formatUsd(item.retailPrice)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          firstUnitRule === 'FREE ($2.00 Rule)'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {firstUnitRule}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{item.snapshotDate}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Pharmacy Stock Import</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Sync daily UTF-8 CSV snapshots from Billing Software for live doctor stock visibility and $2.00 allowance pricing.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddBatchForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medication Batch
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV Header Template
          </button>
        </div>
      </div>

      {/* Live Stock Summary Metrics (Always Visible) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Active Non-Expired Batches</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{snapshotMetrics.activeBatches}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Sellable Units</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{snapshotMetrics.totalUnits}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Out of Stock Batches</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{snapshotMetrics.outOfStock}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Expired Batches</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{snapshotMetrics.expired}</div>
        </div>
      </div>

      {/* Inline Add Medication Batch Form */}
      {showAddBatchForm && (
        <form
          onSubmit={handleAddBatchSubmit}
          className="bg-white rounded-xl border border-teal-200 shadow-sm p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Add Medication Batch Stock</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Adding a matching <code className="text-slate-700 bg-slate-100 px-1 rounded">medicine_code + batch_number</code> automatically adds the entered quantity to current stock.
              </p>
            </div>
            {pharmacyInventory.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => handlePrefillFromExisting(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-700 outline-none focus:border-teal-500"
              >
                <option value="">Prefill from existing batch...</option>
                {pharmacyInventory.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.medicineName} ({item.batchNumber} · {item.availableStock} {item.unitType})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Medicine Code *</label>
              <input
                type="text"
                required
                value={batchForm.medicineCode}
                onChange={(e) => setBatchForm((p) => ({ ...p, medicineCode: e.target.value }))}
                placeholder="e.g. AMOX500"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Medicine Name *</label>
              <input
                type="text"
                required
                value={batchForm.medicineName}
                onChange={(e) => setBatchForm((p) => ({ ...p, medicineName: e.target.value }))}
                placeholder="e.g. Amoxicillin 500mg"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Batch Number *</label>
              <input
                type="text"
                required
                value={batchForm.batchNumber}
                onChange={(e) => setBatchForm((p) => ({ ...p, batchNumber: e.target.value }))}
                placeholder="e.g. B-2612-04"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Expiry Date *</label>
              <input
                type="date"
                required
                value={batchForm.expiryDate}
                onChange={(e) => setBatchForm((p) => ({ ...p, expiryDate: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Quantity to Add *</label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={batchForm.addedStock}
                onChange={(e) => setBatchForm((p) => ({ ...p, addedStock: e.target.value }))}
                placeholder="e.g. 50"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Generic Name</label>
              <input
                type="text"
                value={batchForm.genericName}
                onChange={(e) => setBatchForm((p) => ({ ...p, genericName: e.target.value }))}
                placeholder="e.g. Amoxicillin"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <input
                type="text"
                value={batchForm.category}
                onChange={(e) => setBatchForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="General"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Unit Type</label>
              <input
                type="text"
                value={batchForm.unitType}
                onChange={(e) => setBatchForm((p) => ({ ...p, unitType: e.target.value }))}
                placeholder="strip / tablets"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Buying Cost ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={batchForm.buyingCost}
                onChange={(e) => setBatchForm((p) => ({ ...p, buyingCost: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Retail Price ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={batchForm.retailPrice}
                onChange={(e) => setBatchForm((p) => ({ ...p, retailPrice: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddBatchForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSyncing}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg"
            >
              {isSyncing ? 'Saving...' : 'Save & Add Batch Stock'}
            </button>
          </div>
        </form>
      )}

      {/* Sync Banner */}
      {syncMessage && (
        <div
          className={`flex items-start gap-2.5 p-4 rounded-xl border text-sm ${
            syncMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {syncMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 font-medium">{syncMessage.text}</div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'upload'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Upload className="w-4 h-4" />
          Daily CSV Upload & Preview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('snapshot')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'snapshot'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Package className="w-4 h-4" />
          Synced Stock Snapshot ({pharmacyInventory.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'logs'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4" />
          Import History Logs ({inventoryImportLogs.length})
        </button>
      </div>

      {/* TAB 1: CSV UPLOAD & PREVIEW */}
      {activeTab === 'upload' && (
        <div className="space-y-5">
          {/* Schema Specification & Dropzone */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Upload Daily Billing CSV</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sets each medicine&apos;s stock and pricing from your CSV report (or use Add Medication Batch above to add stock onto existing batches).
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500">
                Hospital Date ({hospitalTimezone}): <strong className="text-slate-700">{todayYmd}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSyncMode('snapshot')}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  syncMode === 'snapshot'
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  Full Daily Snapshot (Recommended)
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Replaces synced inventory with the exact CSV rows and stock counts; removes stale batches omitted from today&apos;s report.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSyncMode('merge')}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  syncMode === 'merge'
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  Partial Batch Overwrite
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Overwrites stock and prices to the exact CSV values only for matching <code className="text-slate-700">medicine_code + batch_number</code> rows.
                </div>
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Required UTF-8 CSV Header Columns
              </div>
              <div className="text-xs font-mono text-slate-700 break-all leading-relaxed">
                {REQUIRED_INVENTORY_CSV_HEADERS.join(',')}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0] || null;
                void handleFileSelected(file);
              }}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                isDragging
                  ? 'border-teal-500 bg-teal-50/50'
                  : 'border-slate-300 bg-slate-50/60 hover:border-teal-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  void handleFileSelected(file);
                }}
                className="hidden"
              />
              <Upload className="w-8 h-8 text-teal-600 mx-auto mb-2.5" />
              <div className="text-sm font-semibold text-slate-800">
                {selectedFileName ? `Selected: ${selectedFileName}` : 'Drop your daily pharmacy stock CSV here'}
              </div>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Validates exact columns, numeric stock & prices (&gt;= 0), YYYY-MM-DD dates, expired batches, and zero-stock rows.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Choose UTF-8 CSV File
              </button>
            </div>
          </div>

          {/* Parsed Validation Summary & Preview Table */}
          {parseResult && (
            <div className="space-y-4">
              {!parseResult.headersValid && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-800">
                    <XCircle className="w-4 h-4 text-rose-600" />
                    CSV Header Schema Validation Failed
                  </div>
                  <div className="text-xs text-rose-700">
                    {parseResult.headerError || 'Missing or invalid CSV headers.'}
                  </div>
                </div>
              )}

              {/* Summary KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-medium text-slate-500">Total Parsed Rows</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{parseResult.totalRows}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-medium text-slate-500">Ready & Sellable</div>
                  <div className="text-2xl font-bold text-emerald-600 mt-1">{parseResult.activeSellableCount}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-medium text-slate-500">Flagged (Expired / Stock &lt;= 0)</div>
                  <div className="text-2xl font-bold text-amber-600 mt-1">{parseResult.warningRowsCount}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-medium text-slate-500">Schema Errors</div>
                  <div
                    className={`text-2xl font-bold mt-1 ${
                      parseResult.errorRowsCount > 0 ? 'text-rose-600' : 'text-slate-700'
                    }`}
                  >
                    {parseResult.errorRowsCount}
                  </div>
                </div>
              </div>

              {/* Preview Controls & Commit Button */}
              {parseResult.headersValid && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: `All (${parseResult.totalRows})` },
                          { id: 'ready', label: `Ready (${parseResult.activeSellableCount})` },
                          { id: 'warnings', label: `Warnings (${parseResult.warningRowsCount})` },
                          { id: 'errors', label: `Errors (${parseResult.errorRowsCount})` },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setPreviewFilter(pill.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            previewFilter === pill.id
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      {parseResult.errorRowsCount > 0 && (
                        <span className="text-xs font-medium text-rose-600">
                          Fix {parseResult.errorRowsCount} row error(s) before syncing.
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isSyncing || parseResult.validRowsCount === 0 || parseResult.errorRowsCount > 0}
                        onClick={handleConfirmSync}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors ${
                          isSyncing || parseResult.validRowsCount === 0 || parseResult.errorRowsCount > 0
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-teal-600 hover:bg-teal-700 text-white'
                        }`}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                        {isSyncing ? 'Syncing Stock...' : 'Confirm & Sync Stock'}
                      </button>
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-3">Row</th>
                          <th className="py-2.5 px-3">Code & Medicine</th>
                          <th className="py-2.5 px-3">Generic / Category</th>
                          <th className="py-2.5 px-3">Batch & Expiry</th>
                          <th className="py-2.5 px-3 text-right">Stock</th>
                          <th className="py-2.5 px-3 text-right">Buying Cost</th>
                          <th className="py-2.5 px-3 text-right">Retail Price</th>
                          <th className="py-2.5 px-3">Snapshot</th>
                          <th className="py-2.5 px-3">Validation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredPreviewRows.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-500">
                              No CSV rows match the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredPreviewRows.map((row) => (
                            <tr
                              key={row.rowNumber}
                              className={
                                !row.isValid
                                  ? 'bg-rose-50/50'
                                  : row.warnings.length > 0
                                  ? 'bg-amber-50/40'
                                  : 'hover:bg-slate-50/80'
                              }
                            >
                              <td className="py-2.5 px-3 font-mono text-slate-500">#{row.rowNumber}</td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">
                                  {row.medicineName || <span className="text-rose-600">Missing</span>}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {row.medicineCode || '-'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                <div>{row.genericName || '-'}</div>
                                <div className="text-[11px] text-slate-400">{row.category || '-'}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-mono text-slate-800">{row.batchNumber || '-'}</div>
                                <div
                                  className={`text-[11px] ${
                                    row.isExpired ? 'text-rose-600 font-semibold' : 'text-slate-500'
                                  }`}
                                >
                                  Exp: {row.expiryDate || '-'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold">
                                <span
                                  className={
                                    row.isOutOfStock ? 'text-amber-700' : 'text-slate-900'
                                  }
                                >
                                  {Number.isFinite(row.availableStock) ? row.availableStock : '-'}
                                </span>{' '}
                                <span className="font-normal text-slate-500">{row.unitType}</span>
                                {(() => {
                                  const prevStock = existingBatchStockMap.get(
                                    `${row.medicineCode.trim().toUpperCase()}||${row.batchNumber.trim().toUpperCase()}`
                                  );
                                  if (prevStock === undefined || prevStock === row.availableStock) return null;
                                  return (
                                    <div className="text-[10px] font-mono text-teal-700 font-normal">
                                      Was {prevStock} &rarr; Set {row.availableStock}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                                {Number.isFinite(row.buyingCost) ? formatUsd(row.buyingCost) : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                                {Number.isFinite(row.retailPrice) ? formatUsd(row.retailPrice) : '-'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600">
                                {row.snapshotDate || '-'}
                              </td>
                              <td className="py-2.5 px-3">
                                {!row.isValid ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
                                      <XCircle className="w-3 h-3" /> Error
                                    </span>
                                    {row.errors.map((e, i) => (
                                      <div key={i} className="text-[11px] text-rose-700">
                                        {e}
                                      </div>
                                    ))}
                                  </div>
                                ) : row.warnings.length > 0 ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                      <AlertTriangle className="w-3 h-3" />
                                      {row.isExpired ? 'Expired' : 'Zero Stock'}
                                    </span>
                                    {row.warnings.map((w, i) => (
                                      <div key={i} className="text-[11px] text-amber-700">
                                        {w}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                                    <CheckCircle2 className="w-3 h-3" /> Ready
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {renderLiveStockTable()}
        </div>
      )}

      {/* TAB 2: SYNCED STOCK SNAPSHOT */}
      {activeTab === 'snapshot' && (
        <div className="space-y-4">
          {renderLiveStockTable()}
        </div>
      )}

      {/* TAB 3: IMPORT AUDIT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2 text-sm font-bold text-slate-800">
            <History className="w-4 h-4 text-teal-600" />
            Inventory Import Logs (`inventory_import_logs`)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Filename</th>
                  <th className="py-2.5 px-4">Uploaded By</th>
                  <th className="py-2.5 px-4">Snapshot Date</th>
                  <th className="py-2.5 px-4 text-right">Total Records</th>
                  <th className="py-2.5 px-4 text-right">Synced Valid</th>
                  <th className="py-2.5 px-4 text-right">Flagged Warnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {inventoryImportLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No CSV imports recorded yet.
                    </td>
                  </tr>
                ) : (
                  inventoryImportLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {new Date(log.uploadedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{log.filename}</td>
                      <td className="py-2.5 px-4 text-slate-700">{log.uploadedBy}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{log.snapshotDate}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-slate-800">
                        {log.totalRecords}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">
                        {log.validRecords}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-amber-700">
                        {log.warningRecords}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
