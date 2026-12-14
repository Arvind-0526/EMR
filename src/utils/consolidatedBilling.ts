import type {
  BillableService,
  DoctorProfile,
  HospitalSettings,
  ManagedLabTest,
} from '../types/admin';
import type {
  BillChargeCategory,
  LabOrder,
  Patient,
  PaymentMethod,
  PaymentTransactionScope,
  VisitBillLineItem,
  VisitBillingRecord,
  VisitPaymentTransaction,
} from '../types/emr';
import { buildPharmacyMedicineNote } from './prescriptionPricingEngine';

const round2 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

export function formatBillingAmount(
  amount: number,
  currencySymbol = '₹',
  currencyCode = 'INR'
): string {
  const safe = round2(amount);
  const symbol = currencySymbol || (currencyCode === 'USD' ? '$' : '₹');
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getAddableTreatmentServices(services: BillableService[]): BillableService[] {
  return services.filter(
    (s) =>
      s.isActive &&
      (s.categoryCode === 'procedure' ||
        s.categoryCode === 'radiology' ||
        s.categoryCode === 'registration' ||
        s.categoryCode === 'other')
  );
}

function findMatchingService(
  services: BillableService[],
  query: string,
  allowedCategories?: BillableService['categoryCode'][]
): BillableService | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const pool = services.filter(
    (s) => s.isActive && (!allowedCategories || allowedCategories.includes(s.categoryCode))
  );
  return (
    pool.find((s) => s.name.trim().toLowerCase() === q) ||
    pool.find((s) => s.serviceCode.trim().toLowerCase() === q) ||
    pool.find(
      (s) =>
        s.name.trim().toLowerCase().includes(q) || q.includes(s.name.trim().toLowerCase())
    )
  );
}

function findMatchingLabTest(
  labTests: ManagedLabTest[] | undefined,
  query: string
): ManagedLabTest | undefined {
  if (!labTests || labTests.length === 0) return undefined;
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const activePool = labTests.filter((lt) => lt.isActive);
  return (
    activePool.find((lt) => lt.name.trim().toLowerCase() === q) ||
    activePool.find((lt) => lt.testCode.trim().toLowerCase() === q) ||
    activePool.find(
      (lt) =>
        lt.name.trim().toLowerCase().includes(q) ||
        q.includes(lt.name.trim().toLowerCase())
    )
  );
}

const SCOPE_TO_CATEGORY: Partial<Record<PaymentTransactionScope, BillChargeCategory>> = {
  CONSULTATION: 'Consultation',
  LAB: 'Laboratory',
  PHARMACY: 'Pharmacy',
  PROCEDURE: 'Procedure',
};

function allocatePaymentsToItems(
  items: VisitBillLineItem[],
  payments: VisitPaymentTransaction[],
  grossTotal: number,
  discountAmount: number,
  legacyPaidFlag?: boolean
): {
  items: VisitBillLineItem[];
  paidTotal: number;
  balanceDue: number;
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
} {
  const paidByIdx = items.map(() => 0);
  const grandTotal = round2(Math.max(0, grossTotal - discountAmount));

  if (payments.length > 0) {
    for (const tx of payments) {
      let remaining = Math.max(0, round2(tx.amount));
      if (remaining <= 0) continue;

      // Pass 1: Allocate to explicit sourceRefs or itemIds recorded on this payment
      const targetRefs = new Set((tx.sourceRefs || []).filter(Boolean));
      const targetIds = new Set((tx.itemIds || []).filter(Boolean));

      if (targetRefs.size > 0 || targetIds.size > 0) {
        items.forEach((item, idx) => {
          if (remaining <= 0) return;
          const matchesTarget =
            (item.sourceRef && targetRefs.has(item.sourceRef)) || targetIds.has(item.id);
          if (!matchesTarget) return;
          const cap = Math.max(0, round2(item.totalPrice - paidByIdx[idx]));
          const take = Math.min(cap, remaining);
          if (take > 0) {
            paidByIdx[idx] = round2(paidByIdx[idx] + take);
            remaining = round2(remaining - take);
          }
        });
      }

      // Pass 2: Allocate any remainder to matching scope category
      const scopeCategory = SCOPE_TO_CATEGORY[tx.scope];
      if (remaining > 0 && scopeCategory) {
        items.forEach((item, idx) => {
          if (remaining <= 0 || item.category !== scopeCategory) return;
          const cap = Math.max(0, round2(item.totalPrice - paidByIdx[idx]));
          const take = Math.min(cap, remaining);
          if (take > 0) {
            paidByIdx[idx] = round2(paidByIdx[idx] + take);
            remaining = round2(remaining - take);
          }
        });
      }

      // Pass 3: General balance allocation across remaining due items
      if (remaining > 0) {
        items.forEach((item, idx) => {
          if (remaining <= 0) return;
          const cap = Math.max(0, round2(item.totalPrice - paidByIdx[idx]));
          const take = Math.min(cap, remaining);
          if (take > 0) {
            paidByIdx[idx] = round2(paidByIdx[idx] + take);
            remaining = round2(remaining - take);
          }
        });
      }
    }
  } else if (legacyPaidFlag) {
    items.forEach((item, idx) => {
      paidByIdx[idx] = item.totalPrice;
    });
  }

  const annotatedItems: VisitBillLineItem[] = items.map((item, idx) => {
    const paidAmount = Math.min(item.totalPrice, round2(paidByIdx[idx]));
    const dueAmount = round2(Math.max(0, item.totalPrice - paidAmount));
    const itemStatus: VisitBillLineItem['itemStatus'] =
      item.totalPrice === 0 || dueAmount <= 0
        ? paidAmount > 0 || legacyPaidFlag
          ? 'Paid'
          : 'Due'
        : paidAmount > 0
        ? 'Partial'
        : 'Due';
    return {
      ...item,
      paidAmount,
      dueAmount,
      itemStatus,
    };
  });

  const rawPaymentsSum =
    payments.length > 0
      ? round2(payments.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0))
      : legacyPaidFlag
      ? grandTotal
      : 0;

  const paidTotal = round2(rawPaymentsSum);
  const balanceDue = round2(Math.max(0, grandTotal - paidTotal));
  const paymentStatus: 'Unpaid' | 'Partial' | 'Paid' =
    grandTotal <= 0 && paidTotal <= 0
      ? legacyPaidFlag
        ? 'Paid'
        : 'Unpaid'
      : balanceDue <= 0
      ? 'Paid'
      : paidTotal > 0
      ? 'Partial'
      : 'Unpaid';

  return {
    items: annotatedItems,
    paidTotal,
    balanceDue,
    paymentStatus,
  };
}

export function recalculateVisitBilling(
  items: VisitBillLineItem[],
  options: {
    invoiceNumber: string;
    visitId?: string;
    currencyCode: string;
    currencySymbol: string;
    discountAmount?: number;
    payments?: VisitPaymentTransaction[];
    paymentStatus?: 'Unpaid' | 'Partial' | 'Paid';
    paymentMethod?: PaymentMethod;
    paidAt?: string;
    settledBy?: string;
    notes?: string;
  }
): VisitBillingRecord {
  const normalizedItems = items.map((item) => {
    const qty = Math.max(1, round2(Number(item.quantity) || 1));
    const unit = Math.max(0, round2(Number(item.unitPrice) || 0));
    return {
      ...item,
      quantity: qty,
      unitPrice: unit,
      totalPrice: round2(qty * unit),
    };
  });

  const sumCat = (cat: BillChargeCategory) =>
    round2(
      normalizedItems
        .filter((i) => i.category === cat)
        .reduce((acc, i) => acc + i.totalPrice, 0)
    );

  const consultationTotal = sumCat('Consultation');
  const procedureTotal = sumCat('Procedure');
  const labTotal = sumCat('Laboratory');
  const pharmacyTotal = sumCat('Pharmacy');
  const grossTotal = round2(consultationTotal + procedureTotal + labTotal + pharmacyTotal);
  const discountAmount = Math.min(grossTotal, Math.max(0, round2(options.discountAmount || 0)));
  const grandTotal = round2(Math.max(0, grossTotal - discountAmount));

  const payments = options.payments ? [...options.payments] : [];
  const legacyPaidFlag = options.paymentStatus === 'Paid' && payments.length === 0;
  const allocated = allocatePaymentsToItems(
    normalizedItems,
    payments,
    grossTotal,
    discountAmount,
    legacyPaidFlag
  );

  return {
    invoiceNumber: options.invoiceNumber,
    visitId: options.visitId,
    currencyCode: options.currencyCode,
    currencySymbol: options.currencySymbol,
    items: allocated.items,
    consultationTotal,
    procedureTotal,
    labTotal,
    pharmacyTotal,
    grossTotal,
    discountAmount,
    grandTotal,
    paidTotal: allocated.paidTotal,
    balanceDue: allocated.balanceDue,
    payments,
    paymentStatus:
      payments.length > 0
        ? allocated.paymentStatus
        : options.paymentStatus || allocated.paymentStatus,
    paymentMethod: options.paymentMethod || 'Cash',
    paidAt: options.paidAt,
    settledBy: options.settledBy,
    notes: options.notes,
  };
}

export function buildConsolidatedVisitBill(params: {
  patient: Patient;
  services: BillableService[];
  doctorProfiles: DoctorProfile[];
  labTests?: ManagedLabTest[];
  settings?: Partial<HospitalSettings>;
  existingBilling?: VisitBillingRecord | null;
  forceRebuild?: boolean;
}): VisitBillingRecord {
  const { patient, services, doctorProfiles, labTests, settings, existingBilling, forceRebuild } =
    params;
  const currencyCode = existingBilling?.currencyCode || settings?.currencyCode || 'INR';
  const currencySymbol =
    existingBilling?.currencySymbol ||
    settings?.currencySymbol ||
    (currencyCode === 'USD' ? '$' : '₹');
  const invoicePrefix = settings?.invoicePrefix || 'INV-';
  const defaultInvoiceNumber =
    existingBilling?.invoiceNumber ||
    `${invoicePrefix}${(patient.patientNumber || patient.id).replace(/[^A-Za-z0-9-]/g, '')}-${String(
      patient.activeVisitId || patient.consultation?.consultationId || 'OPD'
    ).slice(-4)}`;

  const savedPayments = existingBilling?.payments || [];
  const paidSourceRefs = new Set<string>();
  const paidItemIds = new Set<string>();
  savedPayments.forEach((tx) => {
    (tx.sourceRefs || []).forEach((r) => paidSourceRefs.add(r));
    (tx.itemIds || []).forEach((id) => paidItemIds.add(id));
  });

  const wasItemPreviouslySettled = (item?: VisitBillLineItem) =>
    Boolean(
      item &&
        (item.itemStatus === 'Paid' ||
          (item.sourceRef && paidSourceRefs.has(item.sourceRef)) ||
          paidItemIds.has(item.id))
    );

  // If fully paid and no new clinical items exist compared to saved bill, return cached record unless rebuild forced
  const savedItemCount = existingBilling?.items?.length || 0;
  const currentLabsCount = (patient.consultation?.labOrders || []).length;
  const currentRxCount =
    (patient.pharmacyOrder?.items && patient.pharmacyOrder.items.length > 0
      ? patient.pharmacyOrder.items.length
      : patient.consultation?.prescriptions?.length) || 0;

  if (
    existingBilling &&
    existingBilling.paymentStatus === 'Paid' &&
    !forceRebuild &&
    savedItemCount >= currentLabsCount + currentRxCount
  ) {
    return recalculateVisitBilling(existingBilling.items, {
      invoiceNumber: defaultInvoiceNumber,
      visitId: existingBilling.visitId || patient.activeVisitId || patient.consultation?.consultationId,
      currencyCode,
      currencySymbol,
      discountAmount: existingBilling.discountAmount || 0,
      payments: savedPayments,
      paymentStatus: existingBilling.paymentStatus,
      paymentMethod: existingBilling.paymentMethod,
      paidAt: existingBilling.paidAt,
      settledBy: existingBilling.settledBy,
      notes: existingBilling.notes,
    });
  }

  const defaultConsultFee = currencyCode === 'INR' ? 500 : 50;
  const defaultLabFee = currencyCode === 'INR' ? 300 : 25;

  const items: VisitBillLineItem[] = [];

  // 1. Consultation fees (captures primary doctor + distinct referred internal specialists)
  const consultDoctors: { name: string; department: string; doctorId?: string }[] = [];
  const seenDocs = new Set<string>();
  const registerConsultDoc = (name?: string, dept?: string, docId?: string) => {
    const cleanName = (name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    if (seenDocs.has(key)) return;
    seenDocs.add(key);
    consultDoctors.push({
      name: cleanName,
      department: (dept || patient.department || 'General Medicine').trim(),
      doctorId: docId,
    });
  };

  (patient.encounters || []).forEach((enc) => {
    registerConsultDoc(enc.doctorName, enc.department, enc.doctorId);
  });
  registerConsultDoc(
    patient.doctor || patient.consultation?.consultedBy,
    patient.department,
    patient.assignedDoctorId || patient.consultation?.doctorId
  );

  consultDoctors.forEach((doc, idx) => {
    const sourceRef = `DOC:${doc.name.toLowerCase()}`;
    const docProfile = doctorProfiles.find(
      (dp) =>
        (doc.doctorId && (dp.id === doc.doctorId || dp.userId === doc.doctorId)) ||
        dp.name.trim().toLowerCase() === doc.name.toLowerCase()
    );
    const linkedService =
      (docProfile?.consultationServiceId &&
        services.find((s) => s.id === docProfile.consultationServiceId && s.isActive)) ||
      findMatchingService(services, `${doc.department} consultation`, ['consultation']) ||
      findMatchingService(services, idx > 0 ? 'specialist consultation' : 'consultation', ['consultation']) ||
      services.find((s) => s.categoryCode === 'consultation' && s.isActive);

    const existingConsultItem = existingBilling?.items.find(
      (i) => i.category === 'Consultation' && i.sourceRef === sourceRef
    );

    const unitPrice = existingConsultItem
      ? existingConsultItem.unitPrice
      : linkedService
      ? linkedService.currentPrice
      : defaultConsultFee;

    items.push({
      id: existingConsultItem?.id || `BILL-CON-${idx + 1}`,
      category: 'Consultation',
      description: `${idx > 0 ? 'Specialist Referral Consultation' : 'OPD Consultation'} · ${doc.name} (${doc.department})`,
      quantity: existingConsultItem?.quantity || 1,
      unitPrice,
      totalPrice: round2(unitPrice * (existingConsultItem?.quantity || 1)),
      serviceId: linkedService?.id,
      serviceCode: linkedService?.serviceCode,
      sourceRef,
      editable: !wasItemPreviouslySettled(existingConsultItem),
    });
  });

  // 2. Preserve any added / customized Procedure & Treatment charges
  const existingProcedureItems = (existingBilling?.items || []).filter(
    (i) => i.category === 'Procedure'
  );
  existingProcedureItems.forEach((proc) => items.push(proc));

  // 3. Laboratory test charges (deduplicated across consultation & encounters)
  const labOrdersMap = new Map<string, LabOrder>();
  (patient.encounters || []).forEach((enc) => {
    (enc.labOrders || []).forEach((lo) => {
      if (lo && lo.id && !labOrdersMap.has(lo.id)) labOrdersMap.set(lo.id, lo);
    });
  });
  (patient.consultation?.labOrders || []).forEach((lo) => {
    if (lo && lo.id) labOrdersMap.set(lo.id, lo);
  });

  Array.from(labOrdersMap.values()).forEach((order, idx) => {
    const sourceRef = `LAB:${order.id}`;
    const matchedActiveLab = findMatchingLabTest(labTests, order.testName);
    const matchedLabService = !matchedActiveLab
      ? findMatchingService(services, order.testName, ['laboratory', 'radiology'])
      : undefined;
    const existingLabItem = existingBilling?.items.find(
      (i) => i.category === 'Laboratory' && i.sourceRef === sourceRef
    );
    const settledAlready = wasItemPreviouslySettled(existingLabItem);
    const unitPrice = existingLabItem && (settledAlready || existingLabItem.unitPrice > 0)
      ? existingLabItem.unitPrice
      : matchedActiveLab
      ? matchedActiveLab.price
      : matchedLabService
      ? matchedLabService.currentPrice
      : defaultLabFee;

    items.push({
      id: existingLabItem?.id || `BILL-LAB-${idx + 1}`,
      category: 'Laboratory',
      description: `${order.testName}${order.urgency === 'Stat' ? ' (STAT)' : ''}`,
      quantity: existingLabItem?.quantity || 1,
      unitPrice,
      totalPrice: round2(unitPrice * (existingLabItem?.quantity || 1)),
      serviceId: matchedActiveLab?.id || matchedLabService?.id,
      serviceCode: matchedActiveLab?.testCode || matchedLabService?.serviceCode,
      sourceRef,
      editable: !settledAlready,
    });
  });

  // Preserve any manually added Lab items that don't come from labOrders
  (existingBilling?.items || []).forEach((i) => {
    if (i.category === 'Laboratory' && (!i.sourceRef || !i.sourceRef.startsWith('LAB:'))) {
      items.push(i);
    }
  });

  // 4. Pharmacy Medication charges (from pharmacyNote or prescriptions)
  const rxItems =
    (patient.pharmacyOrder?.items && patient.pharmacyOrder.items.length > 0
      ? patient.pharmacyOrder.items
      : patient.consultation?.prescriptions) || [];

  if (rxItems.length > 0) {
    const pharmacyNote =
      patient.consultation?.pharmacyNote ||
      buildPharmacyMedicineNote({
        patientId: patient.id,
        patientNumber: patient.patientNumber || patient.token || patient.id,
        patientName: patient.name,
        visitId: patient.activeVisitId || patient.consultation?.consultationId || 'OPD',
        doctorName: patient.doctor || patient.consultation?.consultedBy || 'Doctor',
        doctorId: patient.assignedDoctorId,
        prescriptions: rxItems,
      });

    pharmacyNote.lines.forEach((line, idx) => {
      const sourceRef = `RX:${line.medicineName.toLowerCase()}:${idx}`;
      const existingRxItem = existingBilling?.items.find(
        (i) => i.category === 'Pharmacy' && i.sourceRef === sourceRef
      );
      const settledAlready = wasItemPreviouslySettled(existingRxItem);
      const qty = Math.max(1, line.prescribedQty || 1);
      const computedLineTotal = round2(line.linePayableTotal);
      const computedUnit =
        computedLineTotal > 0 ? round2(computedLineTotal / qty) : round2(line.retailUnitPrice || 0);
      const unitPrice = existingRxItem ? existingRxItem.unitPrice : computedUnit;
      const finalQty = existingRxItem ? existingRxItem.quantity : qty;

      const rxStrength = rxItems[idx]?.strength;
      items.push({
        id: existingRxItem?.id || `BILL-RX-${idx + 1}`,
        category: 'Pharmacy',
        description: `${line.medicineName}${rxStrength ? ` (${rxStrength})` : ''} · ${line.primaryTag}`,
        quantity: finalQty,
        unitPrice,
        totalPrice: round2(finalQty * unitPrice),
        sourceRef,
        editable: !settledAlready,
      });
    });
  }

  return recalculateVisitBilling(items, {
    invoiceNumber: defaultInvoiceNumber,
    visitId: patient.activeVisitId || patient.consultation?.consultationId,
    currencyCode,
    currencySymbol,
    discountAmount: existingBilling?.discountAmount || 0,
    payments: savedPayments,
    paymentStatus: existingBilling?.paymentStatus,
    paymentMethod: existingBilling?.paymentMethod || 'Cash',
    paidAt: existingBilling?.paidAt,
    settledBy: existingBilling?.settledBy,
    notes: existingBilling?.notes,
  });
}

export function getCategoryBillingSummary(bill: VisitBillingRecord): Record<
  BillChargeCategory,
  { total: number; paid: number; due: number; itemCount: number }
> {
  const init = () => ({ total: 0, paid: 0, due: 0, itemCount: 0 });
  const summary: Record<
    BillChargeCategory,
    { total: number; paid: number; due: number; itemCount: number }
  > = {
    Consultation: init(),
    Procedure: init(),
    Laboratory: init(),
    Pharmacy: init(),
  };

  for (const item of bill.items) {
    const bucket = summary[item.category];
    bucket.total = round2(bucket.total + item.totalPrice);
    bucket.paid = round2(bucket.paid + (item.paidAmount || 0));
    bucket.due = round2(bucket.due + (item.dueAmount ?? item.totalPrice));
    bucket.itemCount += 1;
  }

  return summary;
}

export function recordPaymentOnBill(
  bill: VisitBillingRecord,
  params: {
    scope: PaymentTransactionScope;
    paymentMethod: PaymentMethod;
    collectedBy: string;
    amount?: number;
    itemIds?: string[];
    note?: string;
    paidAt?: string;
    paidAtDisplay?: string;
  }
): { updatedBill: VisitBillingRecord; transaction: VisitPaymentTransaction | null } {
  const existingPayments = bill.payments || [];
  const currentDue = bill.balanceDue ?? Math.max(0, round2(bill.grandTotal - (bill.paidTotal || 0)));
  if (currentDue <= 0) {
    return { updatedBill: bill, transaction: null };
  }

  const scopeCategory = SCOPE_TO_CATEGORY[params.scope];
  const targetItems = bill.items.filter((item) => {
    const itemDue = item.dueAmount ?? round2(item.totalPrice - (item.paidAmount || 0));
    if (itemDue <= 0) return false;
    if (params.itemIds && params.itemIds.length > 0) {
      return params.itemIds.includes(item.id);
    }
    if (scopeCategory) {
      return item.category === scopeCategory;
    }
    return true;
  });

  const targetDueSum = round2(
    targetItems.reduce(
      (sum, item) => sum + (item.dueAmount ?? round2(item.totalPrice - (item.paidAmount || 0))),
      0
    )
  );

  const requestedAmount =
    params.amount !== undefined
      ? Math.max(0, round2(params.amount))
      : params.scope === 'FULL_BALANCE'
      ? currentDue
      : targetDueSum;

  const collectedAmount = round2(Math.min(currentDue, requestedAmount));
  if (collectedAmount <= 0) {
    return { updatedBill: bill, transaction: null };
  }

  const nowIso = params.paidAt || new Date().toISOString();
  const timeDisplay =
    params.paidAtDisplay ||
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const seq = String(existingPayments.length + 1).padStart(2, '0');
  const receiptNumber = `RCP-${bill.invoiceNumber.replace(/^INV-/, '')}-${seq}`;

  const transaction: VisitPaymentTransaction = {
    id: `PAY-${Date.now()}-${seq}`,
    receiptNumber,
    scope: params.scope,
    amount: collectedAmount,
    paymentMethod: params.paymentMethod,
    paidAt: nowIso,
    paidAtDisplay: timeDisplay,
    collectedBy: params.collectedBy,
    itemIds: targetItems.map((i) => i.id),
    sourceRefs: targetItems.map((i) => i.sourceRef).filter((r): r is string => Boolean(r)),
    note: params.note,
  };

  const nextPayments = [...existingPayments, transaction];
  const updatedBill = recalculateVisitBilling(bill.items, {
    invoiceNumber: bill.invoiceNumber,
    visitId: bill.visitId,
    currencyCode: bill.currencyCode,
    currencySymbol: bill.currencySymbol,
    discountAmount: bill.discountAmount,
    payments: nextPayments,
    paymentMethod: params.paymentMethod,
    paidAt: nowIso,
    settledBy: params.collectedBy,
    notes: bill.notes,
  });

  return { updatedBill, transaction };
}

export interface PatientStageSummaryItem {
  key: 'registration' | 'triage' | 'consultation' | 'lab' | 'pharmacy' | 'exit';
  label: string;
  recorded: boolean;
  detail: string;
}

export function getPatientRecordedStages(patient: Patient): PatientStageSummaryItem[] {
  const status = patient.visitStatus || patient.status;
  const hasTriage = Boolean(patient.vitals?.recordedAt);
  const consultCount = Math.max(
    patient.encounters?.length || 0,
    patient.consultation?.consultedAt || status === 'IN_CONSULTATION' ? 1 : 0
  );
  const labOrders = patient.consultation?.labOrders || [];
  const completedLabs = labOrders.filter((l) => l.status === 'Completed').length;
  const rxCount =
    (patient.pharmacyOrder?.items && patient.pharmacyOrder.items.length > 0
      ? patient.pharmacyOrder.items.length
      : patient.consultation?.prescriptions?.length) || 0;
  const pharmStatus = patient.pharmacyStatus || patient.pharmacyOrder?.status || 'NONE';

  return [
    {
      key: 'registration',
      label: 'Front Desk Intake',
      recorded: true,
      detail: `${patient.appointmentType} · ${patient.registeredAt || 'Today'}`,
    },
    {
      key: 'triage',
      label: 'Nurse Triage',
      recorded: hasTriage,
      detail: hasTriage ? `Vitals @ ${patient.vitals?.recordedAt}` : 'Not recorded yet',
    },
    {
      key: 'consultation',
      label: 'Doctor Consultation',
      recorded: consultCount > 0 || status !== 'REGISTERED',
      detail: `${patient.doctor}${consultCount > 1 ? ` (+${consultCount - 1} referral)` : ''}`,
    },
    {
      key: 'lab',
      label: 'Laboratory',
      recorded: labOrders.length > 0,
      detail:
        labOrders.length > 0
          ? `${labOrders.length} test(s) ordered · ${completedLabs} completed`
          : 'No lab orders',
    },
    {
      key: 'pharmacy',
      label: 'Pharmacy',
      recorded: rxCount > 0,
      detail:
        rxCount > 0
          ? `${rxCount} medicine(s) · ${pharmStatus === 'DISPENSED' ? 'Dispensed' : pharmStatus.replace(/_/g, ' ')}`
          : 'No prescriptions',
    },
    {
      key: 'exit',
      label: 'Exit Settlement',
      recorded: status === 'READY_FOR_CHECKOUT' || status === 'DISCHARGED' || status === 'CHECKED_OUT',
      detail:
        status === 'DISCHARGED' || status === 'CHECKED_OUT'
          ? `Discharged ${patient.checkedOutAt || ''}`
          : status === 'READY_FOR_CHECKOUT'
          ? 'Ready at Front Desk'
          : 'In Clinical Care',
    },
  ];
}
