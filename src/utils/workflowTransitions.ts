import type {
  LabOrder,
  Patient,
  PatientStatus,
  PharmacyOrderStatus,
  VisitBillingRecord,
} from '../types/emr';

export const PRE_CONSULTATION_STATUSES: PatientStatus[] = [
  'REGISTERED',
  'WAITING_FOR_NURSE',
  'TRIAGE_IN_PROGRESS',
  'WAITING_FOR_DOCTOR',
];

export const DOCTOR_WAITING_STATUSES: PatientStatus[] = [
  'WAITING_FOR_DOCTOR',
  'IN_CONSULTATION',
  'LAB_REPORT_READY',
  'LAB_COMPLETED',
  'REFERRED_WAITING',
];

export const CLOSED_VISIT_STATUSES: PatientStatus[] = [
  'DISCHARGED',
  'CHECKED_OUT',
  'COMPLETED',
];

export function hasPendingLabOrders(labOrders?: LabOrder[] | null): boolean {
  if (!labOrders || labOrders.length === 0) return false;
  return labOrders.some((o) => o.status !== 'Completed');
}

export function isPreConsultationStatus(status?: PatientStatus): boolean {
  if (!status) return true;
  return PRE_CONSULTATION_STATUSES.includes(status);
}

export function isReadyForCheckoutPatient(
  patient: Pick<Patient, 'status' | 'visitStatus'>
): boolean {
  return (
    patient.status === 'READY_FOR_CHECKOUT' ||
    patient.visitStatus === 'READY_FOR_CHECKOUT'
  );
}

export function getEffectivePatientPharmacyStatus(
  p: Pick<Patient, 'status' | 'pharmacyStatus' | 'pharmacyOrder'>
): PharmacyOrderStatus {
  if (p.pharmacyStatus && p.pharmacyStatus !== 'NONE') return p.pharmacyStatus;
  if (p.pharmacyOrder?.status && p.pharmacyOrder.status !== 'NONE') {
    return p.pharmacyOrder.status;
  }
  if (p.status === 'PHARMACY_PENDING') return 'PHARMACY_PENDING';
  if (p.status === 'PHARMACY_READY') return 'PHARMACY_READY';
  return 'NONE';
}

export function isVisitClosedPatient(
  p: Pick<Patient, 'status' | 'visitStatus' | 'pharmacyStatus' | 'pharmacyOrder'>
): boolean {
  const visitStatus = p.visitStatus || p.status;
  if (visitStatus === 'READY_FOR_CHECKOUT' || p.status === 'READY_FOR_CHECKOUT') {
    return false;
  }
  const pharmStatus = getEffectivePatientPharmacyStatus(p);
  if (pharmStatus === 'PHARMACY_PENDING' || pharmStatus === 'PHARMACY_READY') {
    return false;
  }
  return (
    CLOSED_VISIT_STATUSES.includes(visitStatus) ||
    CLOSED_VISIT_STATUSES.includes(p.status)
  );
}

export function normalizeTimeTo24h(rawTime?: string): string {
  const raw = (rawTime || '').trim();
  if (!raw) return '10:30';
  const match12 = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let hh = parseInt(match12[1], 10);
    const mm = match12[2];
    const meridiem = match12[3].toUpperCase();
    if (meridiem === 'PM' && hh < 12) hh += 12;
    if (meridiem === 'AM' && hh === 12) hh = 0;
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }
  const match24 = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hh = Math.min(23, Math.max(0, parseInt(match24[1], 10)));
    return `${String(hh).padStart(2, '0')}:${match24[2]}`;
  }
  return '10:30';
}

export function resolveDoctorRouteTransition(params: {
  currentVisitStatus: PatientStatus;
  nextRoute: 'DISCHARGE' | 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'NONE';
  nextPharmacyStatus: PharmacyOrderStatus;
  referralMode?: 'INTERNAL' | 'EXTERNAL';
  hasPendingLabs?: boolean;
}): PatientStatus {
  const {
    currentVisitStatus,
    nextRoute,
    nextPharmacyStatus,
    referralMode = 'INTERNAL',
    hasPendingLabs = false,
  } = params;

  const hasOpenPharmacy =
    nextPharmacyStatus === 'PHARMACY_PENDING' ||
    nextPharmacyStatus === 'PHARMACY_READY';

  switch (nextRoute) {
    case 'LAB':
      return 'IN_LAB';
    case 'PHARMACY':
      return hasPendingLabs ? 'IN_LAB' : 'PHARMACY_PENDING';
    case 'REFERRAL':
      if (referralMode === 'EXTERNAL') {
        return hasOpenPharmacy ? 'PHARMACY_PENDING' : 'READY_FOR_CHECKOUT';
      }
      return 'WAITING_FOR_DOCTOR';
    case 'FOLLOW_UP':
    case 'DISCHARGE':
      if (hasPendingLabs) return 'IN_LAB';
      return hasOpenPharmacy ? 'PHARMACY_PENDING' : 'READY_FOR_CHECKOUT';
    case 'NONE':
    default:
      if (currentVisitStatus === 'WAITING_FOR_DOCTOR') {
        return 'IN_CONSULTATION';
      }
      return currentVisitStatus;
  }
}

export function resolvePharmacyDispenseTransition(params: {
  hasPendingLabs?: boolean;
}): PatientStatus {
  return params.hasPendingLabs ? 'IN_LAB' : 'READY_FOR_CHECKOUT';
}

export function resolveLabUpdateTransition(hasPendingLabs: boolean): PatientStatus {
  return hasPendingLabs ? 'IN_LAB' : 'LAB_COMPLETED';
}

export interface FrontDeskLocationInfo {
  key:
    | 'REGISTERED'
    | 'AT_NURSE'
    | 'WITH_DOCTOR'
    | 'PENDING_LAB_PAYMENT'
    | 'IN_LAB'
    | 'AT_PHARMACY'
    | 'READY_SETTLEMENT'
    | 'COMPLETED';
  label: string;
  badgeClass: string;
  dotClass: string;
}

export function getFrontDeskPatientLocation(
  patient: Pick<Patient, 'status' | 'visitStatus' | 'pharmacyStatus' | 'pharmacyOrder' | 'consultation'>,
  billing?: VisitBillingRecord | null
): FrontDeskLocationInfo {
  const visitStatus = patient.visitStatus || patient.status;
  const pharmStatus = getEffectivePatientPharmacyStatus(patient);

  if (
    visitStatus === 'DISCHARGED' ||
    visitStatus === 'CHECKED_OUT' ||
    visitStatus === 'COMPLETED' ||
    patient.status === 'DISCHARGED' ||
    patient.status === 'CHECKED_OUT' ||
    patient.status === 'COMPLETED'
  ) {
    return {
      key: 'COMPLETED',
      label: 'Completed',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500',
    };
  }

  if (visitStatus === 'READY_FOR_CHECKOUT' || patient.status === 'READY_FOR_CHECKOUT') {
    return {
      key: 'READY_SETTLEMENT',
      label: 'Ready for Final Settlement',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      dotClass: 'bg-blue-600',
    };
  }

  if (pharmStatus === 'PHARMACY_PENDING' || pharmStatus === 'PHARMACY_READY') {
    return {
      key: 'AT_PHARMACY',
      label: 'At Pharmacy',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      dotClass: 'bg-purple-500',
    };
  }

  if (
    visitStatus === 'IN_LAB' ||
    visitStatus === 'LAB_ORDERED' ||
    visitStatus === 'LAB_PROCESSING' ||
    hasPendingLabOrders(patient.consultation?.labOrders)
  ) {
    const labDue = (billing?.items || [])
      .filter((i) => i.category === 'Laboratory')
      .reduce((sum, i) => sum + (i.dueAmount ?? Math.max(0, i.totalPrice - (i.paidAmount || 0))), 0);
    const hasLabCharges = (billing?.items || []).some((i) => i.category === 'Laboratory');
    if (hasLabCharges && labDue > 0) {
      return {
        key: 'PENDING_LAB_PAYMENT',
        label: 'Pending Lab Payment',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
      };
    }
    return {
      key: 'IN_LAB',
      label: 'In Lab',
      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
      dotClass: 'bg-teal-500',
    };
  }

  if (
    visitStatus === 'IN_CONSULTATION' ||
    visitStatus === 'WAITING_FOR_DOCTOR' ||
    visitStatus === 'LAB_REPORT_READY' ||
    visitStatus === 'LAB_COMPLETED' ||
    visitStatus === 'REFERRED_WAITING'
  ) {
    return {
      key: 'WITH_DOCTOR',
      label:
        visitStatus === 'LAB_REPORT_READY' || visitStatus === 'LAB_COMPLETED'
          ? 'With Doctor · Lab Ready'
          : 'With Doctor',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dotClass: 'bg-indigo-500',
    };
  }

  if (visitStatus === 'WAITING_FOR_NURSE' || visitStatus === 'TRIAGE_IN_PROGRESS') {
    return {
      key: 'AT_NURSE',
      label: 'At Nurse',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      dotClass: 'bg-sky-500',
    };
  }

  return {
    key: 'REGISTERED',
    label: 'Registered',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  };
}
