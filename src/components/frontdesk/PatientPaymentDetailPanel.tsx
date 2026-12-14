import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  History,
  Pill,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { useAdmin } from '../../store/adminContext';
import { useEMR } from '../../store/emrContext';
import {
  Patient,
  PaymentMethod,
  PaymentTransactionScope,
  VisitBillLineItem,
  VisitBillingRecord,
} from '../../types/emr';
import {
  buildConsolidatedVisitBill,
  formatBillingAmount,
  getAddableTreatmentServices,
  getCategoryBillingSummary,
  getPatientRecordedStages,
  recalculateVisitBilling,
} from '../../utils/consolidatedBilling';
import {
  getFrontDeskPatientLocation,
  isPreConsultationStatus,
} from '../../utils/workflowTransitions';

interface PatientPaymentDetailPanelProps {
  patient: Patient;
  onClose?: () => void;
  variant?: 'drawer' | 'modal' | 'inline';
  onSendToTriage?: (patientId: string) => void;
  onSendDirectToDoctor?: (patientId: string) => void;
  onOpenFullHistory?: (patient: Patient) => void;
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Card', label: 'Card' },
  { value: 'UPI', label: 'UPI' },
  { value: 'Insurance', label: 'Insurance' },
];

export const PatientPaymentDetailPanel: React.FC<PatientPaymentDetailPanelProps> = ({
  patient,
  onClose,
  variant = 'drawer',
  onSendToTriage,
  onSendDirectToDoctor,
  onOpenFullHistory,
}) => {
  const { checkOutPatient, savePatientBilling, recordPatientPayment, setPrintDoc } = useEMR();
  const { services, doctorProfiles, labTests, settings } = useAdmin();

  const computedBill = useMemo(
    () =>
      buildConsolidatedVisitBill({
        patient,
        services,
        doctorProfiles,
        labTests,
        settings,
        existingBilling: patient.billing || null,
      }),
    [patient, services, doctorProfiles, labTests, settings]
  );

  const [bill, setBill] = useState<VisitBillingRecord>(computedBill);
  const [activeTab, setActiveTab] = useState<'billing' | 'history'>('billing');
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(
    computedBill.paymentMethod || 'Cash'
  );
  const [showAddChargeBar, setShowAddChargeBar] = useState(false);
  const [showPartialInput, setShowPartialInput] = useState(false);
  const [customPayAmount, setCustomPayAmount] = useState<string>('');
  const [paymentNote, setPaymentNote] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [customProcName, setCustomProcName] = useState<string>('');
  const [customProcPrice, setCustomProcPrice] = useState<string>('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  useEffect(() => {
    setBill(computedBill);
    setSelectedMethod(computedBill.paymentMethod || 'Cash');
    setCustomPayAmount('');
  }, [computedBill]);

  const addableProcedures = useMemo(() => getAddableTreatmentServices(services), [services]);
  const activeLabTests = useMemo(() => labTests.filter((lt) => lt.isActive), [labTests]);
  const recordedStages = useMemo(() => getPatientRecordedStages(patient), [patient]);
  const categorySummary = useMemo(() => getCategoryBillingSummary(bill), [bill]);
  const locationInfo = useMemo(
    () => getFrontDeskPatientLocation(patient, bill),
    [patient, bill]
  );

  const isClosed =
    patient.status === 'DISCHARGED' ||
    patient.status === 'CHECKED_OUT' ||
    patient.status === 'COMPLETED';
  const isAwaitingPharmacy =
    patient.pharmacyStatus === 'PHARMACY_PENDING' ||
    patient.pharmacyStatus === 'PHARMACY_READY' ||
    patient.status === 'PHARMACY_PENDING' ||
    patient.status === 'PHARMACY_READY';
  const isPreConsult = isPreConsultationStatus(patient.visitStatus || patient.status);

  const paidTotal = bill.paidTotal ?? 0;
  const balanceDue =
    bill.balanceDue ?? Math.max(0, bill.grandTotal - (bill.paidTotal ?? 0));

  const fmt = (n: number) =>
    formatBillingAmount(n, bill.currencySymbol, bill.currencyCode);

  const showBanner = (msg: string) => {
    setActionBanner(msg);
    setTimeout(() => setActionBanner(null), 4500);
  };

  const recomputeWith = (
    nextItems: VisitBillLineItem[],
    overrides?: Partial<VisitBillingRecord>
  ) => {
    const nextBill = recalculateVisitBilling(nextItems, {
      invoiceNumber: overrides?.invoiceNumber ?? bill.invoiceNumber,
      visitId: overrides?.visitId ?? bill.visitId,
      currencyCode: bill.currencyCode,
      currencySymbol: bill.currencySymbol,
      discountAmount: overrides?.discountAmount ?? bill.discountAmount,
      payments: overrides?.payments ?? bill.payments,
      paymentStatus: overrides?.paymentStatus,
      paymentMethod: overrides?.paymentMethod ?? selectedMethod,
      paidAt: overrides?.paidAt ?? bill.paidAt,
      settledBy: overrides?.settledBy ?? bill.settledBy,
      notes: overrides?.notes ?? bill.notes,
    });
    setBill(nextBill);
    return nextBill;
  };

  const handleUpdateLineItem = (
    id: string,
    patch: Partial<Pick<VisitBillLineItem, 'quantity' | 'unitPrice' | 'description'>>
  ) => {
    const nextItems = bill.items.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    const updated = recomputeWith(nextItems);
    savePatientBilling(patient.id, updated);
  };

  const handleRemoveLineItem = (id: string) => {
    const nextItems = bill.items.filter((i) => i.id !== id);
    const updated = recomputeWith(nextItems);
    savePatientBilling(patient.id, updated);
  };

  const handleAddCharge = () => {
    const isLabSelection = selectedServiceId.startsWith('LAB::');
    const chosenLab = isLabSelection
      ? activeLabTests.find((lt) => lt.id === selectedServiceId.slice(5))
      : undefined;
    const chosenService = !isLabSelection
      ? addableProcedures.find((s) => s.id === selectedServiceId)
      : undefined;
    const description = (
      customProcName.trim() ||
      chosenLab?.name ||
      chosenService?.name ||
      ''
    ).trim();
    if (!description) return;
    const price =
      customProcPrice.trim() !== ''
        ? Math.max(0, Number(customProcPrice) || 0)
        : chosenLab?.price ?? chosenService?.currentPrice ?? 0;

    const newItem: VisitBillLineItem = {
      id: `BILL-${isLabSelection ? 'LAB' : 'PROC'}-${Date.now()}`,
      category: isLabSelection ? 'Laboratory' : 'Procedure',
      description,
      quantity: 1,
      unitPrice: price,
      totalPrice: price,
      serviceId: chosenLab?.id || chosenService?.id,
      serviceCode: chosenLab?.testCode || chosenService?.serviceCode,
      editable: true,
    };

    const updated = recomputeWith([...bill.items, newItem]);
    savePatientBilling(patient.id, updated);
    setSelectedServiceId('');
    setCustomProcName('');
    setCustomProcPrice('');
    setShowAddChargeBar(false);
  };

  const handleCollectPayment = (
    scope: PaymentTransactionScope,
    options?: { amount?: number; openSlip?: 'paidLabSlip' | 'consolidatedInvoice' }
  ) => {
    const result = recordPatientPayment(patient.id, bill, {
      scope,
      paymentMethod: selectedMethod,
      amount: options?.amount,
      note: paymentNote.trim() || undefined,
    });
    if (!result || !result.transaction) {
      showBanner('No due balance remaining for that selection.');
      return;
    }
    setBill(result.updatedBill);
    setCustomPayAmount('');
    setPaymentNote('');
    setShowPartialInput(false);
    showBanner(
      `Collected ${fmt(result.transaction.amount)} via ${result.transaction.paymentMethod} (${result.transaction.receiptNumber}).`
    );
    if (options?.openSlip) {
      setPrintDoc({ type: options.openSlip, patientId: patient.id });
    }
  };

  const handleCompleteFinalCheckout = () => {
    checkOutPatient(patient.id, { billing: { ...bill, paymentMethod: selectedMethod } });
    if (onClose && (variant === 'modal' || variant === 'drawer')) {
      onClose();
    }
  };

  const handleOpenPrint = (
    type:
      | 'paidLabSlip'
      | 'consolidatedInvoice'
      | 'labReport'
      | 'prescription'
      | 'dischargeSummary'
      | 'referralSummary'
      | 'recordsBundle'
      | 'tokenSlip'
  ) => {
    savePatientBilling(patient.id, bill);
    setPrintDoc({ type, patientId: patient.id });
  };

  const handleCopyRecordsSummary = () => {
    const lines = [
      `${patient.name} (${patient.patientNumber || patient.id} | Token #${patient.token})`,
      `Stage: ${locationInfo.label} · Doctor: ${patient.doctor} (${patient.department})`,
      `Invoice: ${bill.invoiceNumber} | Status: ${bill.paymentStatus}`,
      `Total: ${fmt(bill.grandTotal)} | Paid: ${fmt(paidTotal)} | Balance Due: ${fmt(balanceDue)}`,
    ].join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(lines).catch(() => {});
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const labCount = patient.consultation?.labOrders?.length || 0;
  const rxCount =
    patient.pharmacyOrder?.items?.length ||
    patient.consultation?.prescriptions?.length ||
    0;
  const hasReferral = Boolean(patient.consultation?.referral);
  const hasFollowUp = Boolean(patient.consultation?.followUp);
  const hasDischarge = Boolean(patient.consultation?.discharge);
  const summaryDocType: 'dischargeSummary' | 'referralSummary' =
    hasReferral && !hasDischarge && !hasFollowUp ? 'referralSummary' : 'dischargeSummary';

  const categoryIcon = (cat: VisitBillLineItem['category']) => {
    switch (cat) {
      case 'Consultation':
        return <Stethoscope className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
      case 'Procedure':
        return <ClipboardCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
      case 'Laboratory':
        return <FlaskConical className="w-3.5 h-3.5 text-teal-600 shrink-0" />;
      case 'Pharmacy':
        return <Pill className="w-3.5 h-3.5 text-purple-600 shrink-0" />;
    }
  };

  return (
    <div className="bg-white flex flex-col h-full">
      {/* Clean Header */}
      <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 text-xs font-mono font-bold bg-slate-900 text-white rounded-md">
              #{patient.token}
            </span>
            <h2 className="text-base font-bold text-slate-900 truncate">{patient.name}</h2>
            <span className="text-xs text-slate-500">
              {patient.age}y · {patient.gender}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${locationInfo.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${locationInfo.dotClass}`} />
              <span>{locationInfo.label}</span>
            </span>
          </div>

          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-mono text-slate-700 font-medium">
              {patient.patientNumber || patient.id}
            </span>
            <span>{patient.phone}</span>
            <span>
              <strong className="text-slate-700">{patient.doctor}</strong> · {patient.department}
            </span>
            <span className="font-mono text-slate-400">{bill.invoiceNumber}</span>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close patient details"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Stage Stepper + Tab Switcher */}
      <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 space-y-3">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {recordedStages.map((st) => (
            <div
              key={st.key}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors ${
                st.recorded
                  ? 'bg-white border-emerald-200 text-slate-800'
                  : 'bg-slate-100/60 border-slate-200/80 text-slate-400'
              }`}
              title={st.detail}
            >
              <div className="flex items-center gap-1.5 font-semibold truncate">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    st.recorded ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                <span className="truncate">{st.label.replace('Front Desk ', '')}</span>
              </div>
              <div className="text-[10px] text-slate-500 truncate mt-0.5">{st.detail}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex bg-slate-200/70 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('billing')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'billing'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Billing &amp; Payments
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stage History &amp; Receipts ({(bill.payments || []).length})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenPrint('tokenSlip')}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3 h-3" />
              <span>Token</span>
            </button>
            {onOpenFullHistory && (
              <button
                type="button"
                onClick={() => onOpenFullHistory(patient)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <History className="w-3 h-3" />
                <span>EMR History</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {actionBanner && (
          <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionBanner}</span>
          </div>
        )}

        {activeTab === 'billing' ? (
          <>
            {/* 3-Card Financial Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-medium text-slate-500">Total Charges</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                  {fmt(bill.grandTotal)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                <div className="text-[11px] font-medium text-emerald-800">Paid So Far</div>
                <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5 tabular-nums">
                  {fmt(paidTotal)}
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border ${
                  balanceDue > 0
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    balanceDue > 0 ? 'text-amber-800' : 'text-emerald-800'
                  }`}
                >
                  Balance Due
                </div>
                <div
                  className={`text-lg font-bold font-mono mt-0.5 tabular-nums ${
                    balanceDue > 0 ? 'text-amber-900' : 'text-emerald-700'
                  }`}
                >
                  {fmt(balanceDue)}
                </div>
              </div>
            </div>

            {/* Itemized Charges */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Itemized Charges ({bill.items.length})
                </span>
                {!isClosed && (
                  <button
                    type="button"
                    onClick={() => setShowAddChargeBar((v) => !v)}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddChargeBar ? 'Hide Add Charge' : 'Add Service / Lab'}</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-200 text-[11px] text-slate-500 font-semibold">
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-2 w-14 text-right">Qty</th>
                      <th className="py-2 px-2 w-24 text-right">Rate</th>
                      <th className="py-2 px-3 w-24 text-right">Due</th>
                      <th className="py-2 px-3 w-16 text-center">State</th>
                      <th className="py-2 px-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bill.items.map((item) => {
                      const itemPaid = item.paidAmount ?? 0;
                      const itemDue = item.dueAmount ?? Math.max(0, item.totalPrice - itemPaid);
                      const isItemPaid =
                        item.itemStatus === 'Paid' || (item.totalPrice > 0 && itemDue <= 0);
                      const rateLocked = isClosed || isItemPaid || itemPaid > 0;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3">
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5">{categoryIcon(item.category)}</span>
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 leading-snug">
                                  {item.description}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {item.category}
                                  {itemPaid > 0 && ` · Paid ${fmt(itemPaid)}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <input
                              type="number"
                              min={1}
                              disabled={rateLocked}
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateLineItem(item.id, {
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              aria-label={`Quantity for ${item.description}`}
                              className="w-12 px-1.5 py-1 text-right font-mono bg-white border border-slate-200 rounded text-xs disabled:bg-slate-100"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={rateLocked}
                              value={item.unitPrice}
                              onChange={(e) =>
                                handleUpdateLineItem(item.id, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              aria-label={`Unit price for ${item.description}`}
                              className="w-20 px-1.5 py-1 text-right font-mono bg-white border border-slate-200 rounded text-xs disabled:bg-slate-100"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {fmt(itemDue)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                isItemPaid
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : itemPaid > 0
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {isItemPaid ? 'Paid' : itemPaid > 0 ? 'Partial' : 'Due'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {!rateLocked &&
                              (item.category === 'Procedure' ||
                                (item.category === 'Laboratory' &&
                                  !item.sourceRef?.startsWith('LAB:'))) && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(item.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Remove charge"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Optional Add Charge + Discount Bar */}
              {!isClosed && showAddChargeBar && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {(addableProcedures.length > 0 || activeLabTests.length > 0) && (
                      <select
                        value={selectedServiceId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedServiceId(id);
                          if (id.startsWith('LAB::')) {
                            const lt = activeLabTests.find((t) => t.id === id.slice(5));
                            if (lt) {
                              setCustomProcName(lt.name);
                              setCustomProcPrice(String(lt.price));
                            }
                          } else {
                            const svc = addableProcedures.find((s) => s.id === id);
                            if (svc) {
                              setCustomProcName(svc.name);
                              setCustomProcPrice(String(svc.currentPrice));
                            }
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 outline-none focus:border-blue-600"
                      >
                        <option value="">Select catalogue item...</option>
                        {addableProcedures.length > 0 && (
                          <optgroup label="Procedures &amp; Services">
                            {addableProcedures.map((svc) => (
                              <option key={svc.id} value={svc.id}>
                                {svc.name} ({fmt(svc.currentPrice)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {activeLabTests.length > 0 && (
                          <optgroup label="Active Lab Tests">
                            {activeLabTests.map((lt) => (
                              <option key={lt.id} value={`LAB::${lt.id}`}>
                                {lt.name} ({fmt(lt.price)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    )}
                    <input
                      type="text"
                      value={customProcName}
                      onChange={(e) => setCustomProcName(e.target.value)}
                      placeholder="Custom charge name..."
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-600"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={customProcPrice}
                      onChange={(e) => setCustomProcPrice(e.target.value)}
                      placeholder="Amount"
                      className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddCharge}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-2 text-xs">
                    <span className="text-slate-600 font-medium">Discount:</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={bill.discountAmount}
                      onChange={(e) => {
                        const updated = recomputeWith(bill.items, {
                          discountAmount: Math.max(0, Number(e.target.value) || 0),
                        });
                        savePatientBilling(patient.id, updated);
                      }}
                      className="w-24 px-2 py-1 text-right font-mono bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Flexible Payment Collection Controls */}
            {!isClosed && (
              <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Collect Payment
                  </span>
                  <div className="flex items-center gap-1">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm.value}
                        type="button"
                        onClick={() => setSelectedMethod(pm.value)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border inline-flex items-center gap-1 cursor-pointer ${
                          selectedMethod === pm.value
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {pm.value === 'Cash' ? (
                          <Banknote className="w-3 h-3" />
                        ) : (
                          <CreditCard className="w-3 h-3" />
                        )}
                        <span>{pm.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {balanceDue > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {categorySummary.Laboratory.due > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCollectPayment('LAB', { openSlip: 'paidLabSlip' })
                          }
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <FlaskConical className="w-3.5 h-3.5" />
                          <span>
                            Pay Lab Only ({fmt(categorySummary.Laboratory.due)}) &amp; Print Slip
                          </span>
                        </button>
                      )}

                      {categorySummary.Consultation.due > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCollectPayment('CONSULTATION')}
                          className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
                        >
                          Pay Consultation ({fmt(categorySummary.Consultation.due)})
                        </button>
                      )}

                      {categorySummary.Pharmacy.due > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCollectPayment('PHARMACY')}
                          className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
                        >
                          Pay Pharmacy ({fmt(categorySummary.Pharmacy.due)})
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCollectPayment('FULL_BALANCE')}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-2xs cursor-pointer"
                      >
                        Pay Full Balance ({fmt(balanceDue)})
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowPartialInput((v) => !v)}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {showPartialInput ? 'Cancel split' : 'Split / Custom'}
                      </button>
                    </div>

                    {showPartialInput && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                        <input
                          type="number"
                          min={0}
                          max={balanceDue}
                          step="0.01"
                          value={customPayAmount}
                          onChange={(e) => setCustomPayAmount(e.target.value)}
                          placeholder={`Amount (max ${balanceDue})`}
                          className="w-36 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-600"
                        />
                        <input
                          type="text"
                          value={paymentNote}
                          onChange={(e) => setPaymentNote(e.target.value)}
                          placeholder="Receipt reference / note"
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          disabled={!customPayAmount || Number(customPayAmount) <= 0}
                          onClick={() =>
                            handleCollectPayment('CUSTOM', {
                              amount: Number(customPayAmount),
                            })
                          }
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
                        >
                          Record Partial Payment
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All recorded charges ({fmt(bill.grandTotal)}) are settled.</span>
                  </div>
                )}
              </div>
            )}

            {/* Quick Print Slips & Records */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Print Slips &amp; Records</span>
                <button
                  type="button"
                  onClick={handleCopyRecordsSummary}
                  className="text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedSummary ? 'Copied' : 'Copy summary'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {labCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenPrint('paidLabSlip')}
                    className="px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Paid Lab Slip ({labCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenPrint('consolidatedInvoice')}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">Invoice / Receipt</span>
                </button>

                {labCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenPrint('labReport')}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate">Lab Reports</span>
                  </button>
                )}

                {rxCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenPrint('prescription')}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span className="truncate">e-Prescription</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenPrint(summaryDocType)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {summaryDocType === 'referralSummary' ? 'Referral Letter' : 'Visit Summary'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenPrint('recordsBundle')}
                  className="px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Complete Bundle</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          /* TAB 2: Stage History, Payment Receipts & Floor Actions */
          <div className="space-y-5">
            {!isClosed && (onSendToTriage || onSendDirectToDoctor || isPreConsult) && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 mr-auto">
                  Routing Controls
                </span>
                {onSendToTriage && (
                  <button
                    type="button"
                    onClick={() => onSendToTriage(patient.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Send to Nurse Triage</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
                {onSendDirectToDoctor && patient.appointmentType === 'Appointment' && (
                  <button
                    type="button"
                    onClick={() => onSendDirectToDoctor(patient.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer"
                  >
                    Direct to Doctor
                  </button>
                )}
                {isPreConsult && (
                  <button
                    type="button"
                    onClick={() => {
                      checkOutPatient(patient.id, {
                        reason: 'Pre-consultation early drop-off / cancel at Front Desk',
                      });
                      if (onClose) onClose();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                  >
                    Cancel / Drop-Off
                  </button>
                )}
              </div>
            )}

            {/* Payment Receipts */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                Payment Receipts ({(bill.payments || []).length})
              </div>
              {(bill.payments || []).length > 0 ? (
                <div className="divide-y divide-slate-100 text-xs">
                  {(bill.payments || []).map((tx) => (
                    <div
                      key={tx.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-2 bg-white"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <span className="font-mono">{tx.receiptNumber}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            {tx.scope.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {tx.paymentMethod} · {tx.paidAtDisplay || tx.paidAt.slice(11, 16)} ·{' '}
                          {tx.collectedBy}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-emerald-700">
                          {fmt(tx.amount)}
                        </span>
                        {tx.scope === 'LAB' && (
                          <button
                            type="button"
                            onClick={() => handleOpenPrint('paidLabSlip')}
                            className="px-2 py-0.5 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded cursor-pointer"
                          >
                            Lab Slip
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-xs text-slate-500 text-center">
                  No payments recorded yet for this visit.
                </div>
              )}
            </div>

            {/* Visit Timeline */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                Stage Timeline ({patient.timeline.length})
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {[...patient.timeline].reverse().map((ev) => (
                  <div key={ev.id} className="px-4 py-2.5 flex items-start gap-3 bg-white">
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 mt-0.5 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {ev.time}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{ev.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{ev.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer: Settle & Check-Out */}
      <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          {isClosed ? (
            <span className="text-emerald-700 font-semibold">
              Settled &amp; checked out{patient.checkedOutAt ? ` at ${patient.checkedOutAt}` : ''}.
            </span>
          ) : isAwaitingPharmacy ? (
            <span className="text-purple-700 font-medium">
              At Pharmacy — Final Check-Out unlocks after dispensing.
            </span>
          ) : (
            <span>
              Remaining due: <strong className="font-mono text-slate-900">{fmt(balanceDue)}</strong>
            </span>
          )}
        </div>

        {!isClosed && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                savePatientBilling(patient.id, bill);
                showBanner('Bill saved.');
              }}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              disabled={isAwaitingPharmacy}
              onClick={handleCompleteFinalCheckout}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {balanceDue > 0
                  ? `Settle ${fmt(balanceDue)} & Check Out`
                  : 'Complete Check-Out'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
