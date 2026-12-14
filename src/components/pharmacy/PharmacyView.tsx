import React, { useState } from 'react';
import { useEMR } from '../../store/emrContext';
import { SmartAutocomplete } from '../autocomplete/SmartAutocomplete';
import { MEDICINES_DATA } from '../../data/medicines';
import {
  Pill,
  CheckCircle2,
  Clock,
  Printer,
  Search,
  PackageCheck,
  Send,
  User,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { buildPharmacyMedicineNote, formatUsd, groupInventoryByMedicine } from '../../utils/prescriptionPricingEngine';
import { getHospitalDateTimeParts } from '../../utils/timezone';
import { Patient, PharmacyOrderStatus } from '../../types/emr';

const resolveEffectivePharmacyStatus = (p: Patient): PharmacyOrderStatus => {
  if (p.pharmacyStatus && p.pharmacyStatus !== 'NONE') return p.pharmacyStatus;
  if (p.pharmacyOrder?.status && p.pharmacyOrder.status !== 'NONE') {
    return p.pharmacyOrder.status;
  }
  if (p.consultation?.stockDeducted || p.status === 'COMPLETED' || p.status === 'CHECKED_OUT') {
    return 'DISPENSED';
  }
  if (p.status === 'PHARMACY_READY') return 'PHARMACY_READY';
  if (p.status === 'PHARMACY_PENDING') return 'PHARMACY_PENDING';
  const hasRx =
    (p.pharmacyOrder?.items && p.pharmacyOrder.items.length > 0) ||
    (p.consultation?.prescriptions && p.consultation.prescriptions.length > 0);
  if (hasRx) return 'PHARMACY_PENDING';
  return 'NONE';
};

export const PharmacyView: React.FC = () => {
  const {
    patients,
    pharmacyInventory,
    hospitalTimezone,
    updatePharmacyStatus,
    setPrintDoc,
    setSelectedPatientId,
  } = useEMR();

  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'ready' | 'dispensed'>('pending');
  const [stockQuery, setStockQuery] = useState('');
  const [dispensingPatientId, setDispensingPatientId] = useState<string | null>(null);
  const [dispenseError, setDispenseError] = useState<{ patientId: string; message: string } | null>(null);

  const todayYmd = React.useMemo(
    () => getHospitalDateTimeParts(Date.now(), hospitalTimezone).dateStr,
    [hospitalTimezone]
  );

  const groupedInventory = React.useMemo(
    () => groupInventoryByMedicine(pharmacyInventory, todayYmd),
    [pharmacyInventory, todayYmd]
  );

  const matchedStockLookup = React.useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      groupedInventory.find(
        (g) =>
          g.medicineName.toLowerCase() === q ||
          g.medicineCode.toLowerCase() === q ||
          g.medicineName.toLowerCase().includes(q)
      ) || null
    );
  }, [groupedInventory, stockQuery]);

  const handleDispense = async (patientId: string) => {
    if (dispensingPatientId === patientId) return;
    setDispenseError(null);
    setDispensingPatientId(patientId);
    try {
      const result = await updatePharmacyStatus(patientId, 'Dispensed');
      if (!result.success) {
        setDispenseError({
          patientId,
          message: result.error || 'Unable to dispense prescription.',
        });
      }
    } finally {
      setDispensingPatientId((curr) => (curr === patientId ? null : curr));
    }
  };

  // Collect all patients with persisted pharmacy orders or prescriptions
  const patientsWithRx = patients.filter(
    (p) =>
      (p.pharmacyOrder?.items && p.pharmacyOrder.items.length > 0) ||
      (p.consultation?.prescriptions && p.consultation.prescriptions.length > 0)
  );

  const pendingList = patientsWithRx.filter(
    (p) => resolveEffectivePharmacyStatus(p) === 'PHARMACY_PENDING'
  );

  const readyList = patientsWithRx.filter(
    (p) => resolveEffectivePharmacyStatus(p) === 'PHARMACY_READY'
  );
  const dispensedList = patientsWithRx.filter(
    (p) => resolveEffectivePharmacyStatus(p) === 'DISPENSED'
  );

  const displayList =
    filterTab === 'pending'
      ? pendingList
      : filterTab === 'ready'
        ? readyList
        : filterTab === 'dispensed'
          ? dispensedList
          : patientsWithRx;

  const medicineOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const invOptions = groupedInventory.map((g) => {
      seen.add(g.medicineName.trim().toLowerCase());
      return {
        value: g.medicineName,
        label: g.medicineName,
        secondary: `${g.medicineCode} · ${g.totalAvailableStock} ${g.unitType}`,
        category: g.category || 'Pharmacy Stock',
      };
    });
    const catalogOptions = MEDICINES_DATA.filter(
      (m) => !seen.has(m.name.trim().toLowerCase())
    ).map((m) => ({
      value: m.name,
      label: m.name,
      secondary: `${m.defaultStrength} · ${m.defaultForm}`,
      category: m.category,
    }));
    return [...invOptions, ...catalogOptions];
  }, [groupedInventory]);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Pharmacy / Medical Shop</span>
            <span className="text-xs px-2 py-0.5 rounded font-medium bg-purple-100 text-purple-900">
              Downstream Node
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Fulfill prescriptions, verify dosage, prepare medications, and dispense directly to patients.
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
          <button
            onClick={() => setFilterTab('pending')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 ${filterTab === 'pending' ? 'bg-white text-purple-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <span>Pending Orders</span>
            <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 rounded-full text-[10px]">
              {pendingList.length}
            </span>
          </button>

          <button
            onClick={() => setFilterTab('ready')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 ${filterTab === 'ready' ? 'bg-white text-purple-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <span>Ready for Pickup</span>
            <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded-full text-[10px]">
              {readyList.length}
            </span>
          </button>

          <button
            onClick={() => setFilterTab('dispensed')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${filterTab === 'dispensed' ? 'bg-white text-purple-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Dispensed Archive
          </button>
        </div>
      </div>

      {/* Quick Stock Check Autocomplete Feature */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
          <span>Pharmacy Formulary & Quick Stock Lookup</span>
          <span className="text-[11px] font-normal text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
            Instant live medicine search
          </span>
        </div>
        <SmartAutocomplete
          placeholder="Search medicine formulary (e.g. Paracetamol, Pantoprazole, Amoxicillin...)"
          onChange={(val) => setStockQuery(val)}
          options={medicineOptions}
          helperText="Quickly verify drug availability and default dispensing units"
        />
        {stockQuery && (
          matchedStockLookup ? (
            <div
              className={`mt-2 p-2 border rounded text-xs flex items-center justify-between ${
                matchedStockLookup.totalAvailableStock <= 0
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : matchedStockLookup.totalAvailableStock <= 10
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              <span>
                <strong>{matchedStockLookup.medicineName}</strong>{' '}
                {matchedStockLookup.totalAvailableStock > 0
                  ? `has ${matchedStockLookup.totalAvailableStock} ${matchedStockLookup.unitType} available in synced inventory.`
                  : `is out of stock (0 ${matchedStockLookup.unitType} available).`}
              </span>
              <span
                className={`font-bold ${
                  matchedStockLookup.totalAvailableStock <= 0
                    ? 'text-rose-700'
                    : matchedStockLookup.totalAvailableStock <= 10
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {matchedStockLookup.totalAvailableStock <= 0
                  ? 'OUT OF STOCK'
                  : matchedStockLookup.totalAvailableStock <= 10
                  ? 'LOW STOCK'
                  : 'IN STOCK'}
              </span>
            </div>
          ) : (
            <div className="mt-2 p-2 bg-slate-50 text-slate-700 border border-slate-200 rounded text-xs flex items-center justify-between">
              <span>
                <strong>{stockQuery}</strong> is in the EMR formulary (no synced inventory batch on file).
              </span>
              <span className="font-bold text-slate-600">FORMULARY</span>
            </div>
          )
        )}
      </div>

      {/* Orders Grid */}
      <div className="space-y-4">
        {displayList.length > 0 ? (
          displayList.map((pat, idx) => {
            const rxItems =
              (pat.pharmacyOrder?.items && pat.pharmacyOrder.items.length > 0
                ? pat.pharmacyOrder.items
                : pat.consultation?.prescriptions) || [];
            const effPharmStatus = resolveEffectivePharmacyStatus(pat);
            const isReady = effPharmStatus === 'PHARMACY_READY';
            const isDispensed = effPharmStatus === 'DISPENSED';
            const isClinicallyDischarged =
              pat.visitStatus === 'DISCHARGED' ||
              pat.visitStatus === 'CLINICAL_COMPLETE' ||
              pat.status === 'DISCHARGED' ||
              pat.status === 'CLINICAL_COMPLETE';
            const pharmacyNote =
              pat.consultation?.pharmacyNote ||
              buildPharmacyMedicineNote({
                patientId: pat.id,
                patientNumber: pat.patientNumber || pat.token || pat.id,
                patientName: pat.name,
                visitId: pat.consultation?.consultationId || pat.token || pat.id,
                doctorName: pat.doctor || 'Attending Doctor',
                doctorId: pat.consultation?.doctorId,
                prescriptions: rxItems,
              });

            return (
              <div
                key={`${pat.id || 'pat'}-${idx}`}
                className="bg-white border border-slate-200 rounded-md p-4 shadow-xs hover:border-slate-300 transition-colors"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-purple-100 text-purple-800 font-bold flex items-center justify-center text-xs">
                      Rx
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                        <span>{pat.name}</span>
                        <span className="font-mono text-xs px-2 py-0.2 bg-blue-100 text-blue-800 rounded font-bold">
                          {pat.token}
                        </span>
                        <span className="text-slate-400 font-normal">({pat.id})</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Prescribed by: <strong className="text-slate-700">{pat.doctor}</strong> · {pat.department} · {pat.age}y / {pat.gender}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isClinicallyDischarged && !isDispensed && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Doctor Discharged · Awaiting Dispense
                      </span>
                    )}
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded ${isDispensed
                        ? 'bg-slate-100 text-slate-700'
                        : isReady
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-purple-100 text-purple-800'
                        }`}
                    >
                      {isDispensed ? 'DISPENSED' : isReady ? 'READY FOR COUNTER' : 'PHARMACY PENDING'}
                    </span>

                    <button
                      onClick={() => setPrintDoc({ type: 'prescription', patientId: pat.id })}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200"
                      title="Print Prescription Slip"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setPrintDoc({ type: 'pharmacyNote', patientId: pat.id })}
                      className="px-2 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded border border-teal-200 inline-flex items-center gap-1"
                      title="View & Print Structured Pharmacy Medicine Note"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Pharmacy Note</span>
                    </button>
                  </div>
                </div>

                {/* Prescription Items Table */}
                <div className="py-3 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[11px] text-slate-500 bg-slate-50 border-y border-slate-200">
                      <tr>
                        <th className="py-1.5 px-3">#</th>
                        <th className="py-1.5 px-3">Medicine & Strength</th>
                        <th className="py-1.5 px-3">Form</th>
                        <th className="py-1.5 px-3">Dosage & Frequency</th>
                        <th className="py-1.5 px-3">Duration</th>
                        <th className="py-1.5 px-3">Instructions</th>
                        <th className="py-1.5 px-3 text-right">Pricing / Payable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {rxItems.map((item, idx) => {
                        const pricedLine = pharmacyNote?.lines[idx];
                        return (
                          <tr key={`${item.id || 'rx'}-${idx}`} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 text-slate-400 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              <div>
                                {item.medicine} {item.strength ? <span className="text-purple-700">({item.strength})</span> : null}
                              </div>
                              {item.batchNumber && (
                                <div className="text-[10px] font-mono text-slate-500">
                                  {item.medicineCode} · Batch {item.batchNumber}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{item.form}</td>
                            <td className="py-2 px-3 text-slate-800">
                              {item.dosage} · {item.frequency}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{item.duration}</td>
                            <td className="py-2 px-3 text-slate-500 text-[11px]">
                              {item.timing} · {item.instructions || 'As directed'}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {pricedLine && (pricedLine.retailUnitPrice > 0 || pricedLine.buyingCost > 0) ? (
                                <div>
                                  <span className="font-mono font-bold text-slate-900">
                                    {formatUsd(pricedLine.linePayableTotal)}
                                  </span>
                                  <div className="text-[10px] text-slate-500">
                                    {pricedLine.primaryTag}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Structured Financial Summary Bar */}
                {pharmacyNote && pharmacyNote.totalRetailValue > 0 && (
                  <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-700">
                      <span>
                        Free Allowance (Buying):{' '}
                        <strong className="font-mono text-emerald-700">
                          {formatUsd(pharmacyNote.freeAllowanceUsedBuyingCost)} / $2.00
                        </strong>
                      </span>
                      <span>
                        Retail:{' '}
                        <strong className="font-mono">
                          {formatUsd(pharmacyNote.totalRetailValue)}
                        </strong>
                      </span>
                      <span>
                        Subsidy:{' '}
                        <strong className="font-mono text-teal-700">
                          -{formatUsd(pharmacyNote.totalDiscountSubsidy)}
                        </strong>
                      </span>
                    </div>
                    <div className="text-slate-900 font-bold">
                      Net Patient Payable:{' '}
                      <span className="font-mono text-sm">
                        {formatUsd(pharmacyNote.netAmountPayable)}
                      </span>
                    </div>
                  </div>
                )}

                {dispenseError?.patientId === pat.id && (
                  <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{dispenseError.message}</span>
                  </div>
                )}

                {/* Actions Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div className="text-[11px] text-slate-500">
                    Order Items: <strong>{rxItems.length} medications</strong>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isReady && !isDispensed && (
                      <button
                        onClick={() => updatePharmacyStatus(pat.id, 'Ready')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>Package & Mark Ready</span>
                      </button>
                    )}

                    {isReady && !isDispensed && (
                      <button
                        onClick={() => handleDispense(pat.id)}
                        disabled={dispensingPatientId === pat.id}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed rounded transition-colors shadow-xs flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{dispensingPatientId === pat.id ? 'Dispensing...' : 'Dispense to Patient'}</span>
                      </button>
                    )}

                    {isDispensed && (
                      <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>
                          {(pat.visitStatus || pat.status) === 'READY_FOR_CHECKOUT'
                            ? 'Dispensed · Routed to Front Desk Check-Out'
                            : (pat.visitStatus || pat.status) === 'IN_LAB'
                            ? 'Dispensed · Lab Report Still Pending'
                            : 'Dispensed & Handed to Patient'}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-12 text-center text-xs text-slate-400 bg-white border border-slate-200 rounded-md">
            No prescriptions matching current filter.
          </div>
        )}
      </div>
    </div>
  );
};
