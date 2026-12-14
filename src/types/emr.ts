export type PatientStatus =
  | 'REGISTERED'
  | 'WAITING_FOR_NURSE'
  | 'TRIAGE_IN_PROGRESS'
  | 'WAITING_FOR_DOCTOR'
  | 'IN_CONSULTATION'
  | 'IN_LAB'
  | 'LAB_ORDERED'
  | 'LAB_PROCESSING'
  | 'LAB_REPORT_READY'
  | 'LAB_COMPLETED'
  | 'REFERRED_WAITING'
  | 'PHARMACY_PENDING'
  | 'PHARMACY_READY'
  | 'FOLLOW_UP_SCHEDULED'
  | 'CLINICAL_COMPLETE'
  | 'READY_FOR_CHECKOUT'
  | 'DISCHARGED'
  | 'CHECKED_OUT'
  | 'COMPLETED';

export type PrintDocType =
  | 'prescription'
  | 'labReport'
  | 'dischargeSummary'
  | 'tokenSlip'
  | 'pharmacyNote'
  | 'consolidatedInvoice'
  | 'paidLabSlip'
  | 'referralSummary'
  | 'recordsBundle';

export type PaymentMethod = 'Cash' | 'Card' | 'UPI' | 'Insurance';

export type BillChargeCategory = 'Consultation' | 'Procedure' | 'Laboratory' | 'Pharmacy';

export type PaymentTransactionScope =
  | 'CONSULTATION'
  | 'LAB'
  | 'PHARMACY'
  | 'PROCEDURE'
  | 'FULL_BALANCE'
  | 'CUSTOM';

export interface VisitPaymentTransaction {
  id: string;
  receiptNumber: string;
  scope: PaymentTransactionScope;
  amount: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
  paidAtDisplay?: string;
  collectedBy: string;
  itemIds: string[];
  sourceRefs?: string[];
  note?: string;
}

export interface VisitBillLineItem {
  id: string;
  category: BillChargeCategory;
  description: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  paidAmount?: number;
  dueAmount?: number;
  itemStatus?: 'Due' | 'Partial' | 'Paid';
  serviceId?: string;
  serviceCode?: string;
  sourceRef?: string;
  editable?: boolean;
}

export interface VisitBillingRecord {
  invoiceNumber: string;
  visitId?: string;
  currencyCode: string;
  currencySymbol: string;
  items: VisitBillLineItem[];
  consultationTotal: number;
  procedureTotal: number;
  labTotal: number;
  pharmacyTotal: number;
  grossTotal?: number;
  discountAmount: number;
  grandTotal: number;
  paidTotal?: number;
  balanceDue?: number;
  payments?: VisitPaymentTransaction[];
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
  paymentMethod: PaymentMethod;
  paidAt?: string;
  settledBy?: string;
  notes?: string;
}

export type PharmacyOrderStatus =
  | 'NONE'
  | 'PHARMACY_PENDING'
  | 'PHARMACY_READY'
  | 'DISPENSED';

export type PriorityLevel = 'Normal' | 'Priority' | 'Urgent';
export type AppointmentType = 'Walk-in' | 'Appointment' | 'Emergency';
export type AppointmentStatus =
  | 'Scheduled'
  | 'Checked In'
  | 'In Consultation'
  | 'Completed'
  | 'Cancelled'
  | 'No Show';
export type Gender = 'Male' | 'Female' | 'Other';

export type UserRole =
  | 'Super Admin'
  | 'Front Desk'
  | 'Nurse'
  | 'Doctor'
  | 'Pharmacy'
  | 'Laboratory'
  | 'Business Manager'
  | 'Admin';

export interface VitalsData {
  height?: number; // cm
  weight?: number; // kg
  bmi?: number;
  bpSystolic?: number; // mmHg
  bpDiastolic?: number; // mmHg
  pulse?: number; // bpm
  temperature?: number; // °F
  respiratoryRate?: number; // /min
  spO2?: number; // %
  painScore?: number; // 0-10
  allergies: string[];
  currentMedications: string[];
  medicalHistory: string[];
  historyOfPresentIllness?: string; // Nurse Triage HPI
  nurseNotes: string;
  recordedAt: string;
  recordedBy: string;
}

export interface DiagnosisEntry {
  code: string; // e.g. R50.9
  name: string;
  type: 'Primary' | 'Secondary' | 'Differential';
  notes?: string;
}

export interface PrescriptionItem {
  id: string;
  medicine: string;
  medicineCode?: string;
  genericName?: string;
  batchNumber?: string;
  expiryDate?: string;
  unitType?: string;
  prescribedQtyNum?: number;
  buyingCost?: number;
  retailUnitPrice?: number;
  strength: string;
  form: string; // Tablet, Capsule, Syrup, Suspension, Injection, Drops, Cream, Ointment, Inhaler, Spray, Suppository, Powder
  dosage: string; // Dose per administration e.g. "1 tablet", "5 mL"
  frequency: string; // Once Daily, Twice Daily, Three Times Daily, etc.
  duration: string; // e.g. "3 Days", "5 Days", "1 Week", "1 Month"
  quantity?: string; // Total prescribed quantity e.g. "10 tablets", "50 mL"
  quantityManualOverride?: boolean;
  timing: string; // After Food, Before Food, With Food, Bedtime
  route: string; // Oral, Topical, IV, IM, SC, Inhalation, Ophthalmic, etc.
  instructions?: string;
  doctorId?: string;
  locked?: boolean;
}

export interface PharmacyInventoryItem {
  id: string;
  hospitalId?: string;
  medicineCode: string;
  medicineName: string;
  genericName: string;
  category: string;
  unitType: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  availableStock: number;
  buyingCost: number;
  retailPrice: number;
  snapshotDate: string; // YYYY-MM-DD
  updatedAt?: string;
}

export interface InventoryImportLog {
  id: string;
  hospitalId?: string;
  uploadedBy: string;
  uploadedAt: string;
  filename: string;
  snapshotDate: string;
  totalRecords: number;
  validRecords: number;
  warningRecords: number;
}

export type PricingRuleTag = 'FREE ($2.00 Rule)' | '50% OFF RETAIL' | 'FULL PRICE';

export interface PrescriptionLinePricing {
  medicineCode: string;
  medicineName: string;
  genericName?: string;
  batchNumber: string;
  unitType: string;
  prescribedQty: number;
  buyingCost: number;
  retailUnitPrice: number;
  freeUnitsCount: number;
  discountedUnitsCount: number;
  fullPriceUnitsCount: number;
  freeBuyingCostUsed: number;
  patientUnitPrice: number;
  linePayableTotal: number;
  lineRetailTotal: number;
  lineDiscountTotal: number;
  primaryTag: PricingRuleTag;
  unitBreakdown: string;
}

export interface PharmacyMedicineNote {
  id: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  visitId: string;
  doctorName: string;
  doctorId?: string;
  generatedAt: string;
  freeBuyingLimit: number;
  freeAllowanceUsedBuyingCost: number;
  remainingFreeQuota: number;
  totalRetailValue: number;
  totalDiscountSubsidy: number;
  netAmountPayable: number;
  lines: PrescriptionLinePricing[];
}

export interface DoctorPrescriptionFavorite {
  id: string;
  doctorId: string;
  doctorName?: string;
  hospitalId?: string;
  name: string;
  items: Omit<PrescriptionItem, 'id'>[];
  createdAt: string;
  updatedAt: string;
}

export interface LabTestResultField {
  name: string;
  value: string;
  unit: string;
  refRange: string;
  status: 'Normal' | 'High' | 'Low' | 'Abnormal';
}

export interface LabOrder {
  id: string;
  testName: string;
  category: string;
  urgency: 'Routine' | 'Stat';
  orderedBy: string;
  orderedAt: string;
  status: 'Ordered' | 'Sample Collected' | 'Processing' | 'Completed';
  sampleCollectedAt?: string;
  completedAt?: string;
  results?: LabTestResultField[];
  technicianNotes?: string;
}

export interface FollowUpDetails {
  date: string;
  time: string;
  doctor: string;
  doctorId?: string;
  consultationId?: string;
  reason: string;
  instructions: string;
  bringCheckNote?: string;
  intervalLabel?: string;
  timezone?: string;
  scheduledAt: string;
}

export interface ReferralDetails {
  id?: string;
  patientId: string;
  consultationId?: string;
  referringDoctorId?: string;
  referringDoctor: string;
  department: string;
  specialistId?: string;
  specialistName: string;
  reasons: string[];
  notes: string;
  referredAt: string;
  referralMode?: 'INTERNAL' | 'EXTERNAL';
  status?: 'Pending' | 'Sent' | 'Accepted' | 'Completed';
  hospitalId?: string;
}

export interface DischargeDetails {
  dischargedAt: string;
  dischargedBy: string;
  doctorId?: string;
  consultationId?: string;
  dischargeCondition: 'Recovered' | 'Improved' | 'Stable' | 'Referred' | 'Against Medical Advice' | 'Discharged' | 'Recovered / Cured' | 'Further Follow-Up Required';
  outcomeStatus?: 'Discharged' | 'Recovered / Cured' | 'Stable' | 'Further Follow-Up Required';
  dischargeAdvice: string[];
  additionalInstructions?: string;
  dietAdvice: string;
  emergencyInstructions: string;
}

export interface TimelineEvent {
  id: string;
  time: string;
  title: string;
  description: string;
  actor: string;
  role: string;
  stage: string;
}

export interface PharmacyOrder {
  id: string;
  prescriptionId: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  items: PrescriptionItem[];
  status: 'Pending' | 'Preparing' | 'Ready' | 'Dispensed';
  createdAt: string;
  dispensedAt?: string;
  dispensedBy?: string;
  pharmacyNotes?: string;
}

export interface PastVisitRecord {
  id?: string;
  date: string;
  department: string;
  doctor: string;
  diagnosis: string;
  summary: string;
  hpi?: string;
  chiefComplaint?: string;
  vitalsSummary?: string;
  prescriptionsSummary?: string;
  labSummary?: string;
}

export interface PatientEncounter {
  id: string; // e.g. ENC-PID001-01
  patientId: string; // PID001
  visitNumber: number; // 1, 2, 3...
  visitDate: string; // e.g. "10 January 2026"
  visitTime: string; // e.g. "10:30 AM"
  doctorName: string;
  department: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  nurseTriageHPI?: string;
  clinicalExamination?: string;
  vitals?: VitalsData;
  diagnoses: DiagnosisEntry[];
  doctorNotes: string;
  treatmentPlan?: string;
  generalAdvice?: string[];
  prescriptions: PrescriptionItem[];
  labOrders: LabOrder[];
  disposition: 'DISCHARGED' | 'PHARMACY' | 'LAB' | 'FOLLOW_UP' | 'REFERRAL' | 'COMPLETED' | 'IN_CONSULTATION';
  outcomeType?: 'follow_up' | 'referral' | 'discharge';
  draftStatus?: 'DRAFT' | 'SUBMITTED';
  doctorId?: string;
  followUp?: FollowUpDetails | null;
  referral?: ReferralDetails | null;
  discharge?: DischargeDetails | null;
  pharmacyNote?: PharmacyMedicineNote | null;
  createdAt: string;
}

export interface Patient {
  id: string; // PID001 or PT-2026-0001
  patientNumber: string; // Display Patient ID / Unique Number e.g. PID001
  token: string; // A-001
  name: string;
  phone: string; // Mobile number (can be shared across family members)
  age: number;
  gender: Gender;
  dob?: string;
  address?: string;
  emergencyContact?: string;
  bloodGroup?: string;
  registeredAt: string;
  registeredBy: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  status: PatientStatus;
  visitStatus?: PatientStatus;
  pharmacyStatus?: PharmacyOrderStatus;
  activeVisitId?: string;
  assignedDoctorId?: string;
  pharmacyOrder?: {
    id: string;
    visitId: string;
    status: PharmacyOrderStatus;
    locked: boolean;
    sentAt: string;
    dispensedAt?: string;
    dispensedBy?: string;
    items: PrescriptionItem[];
  } | null;
  priority: PriorityLevel;
  appointmentType: AppointmentType;
  appointmentId?: string;
  appointmentDate?: string; // YYYY-MM-DD for scheduled appointments (hospital timezone)
  appointmentTime?: string; // HH:mm (24h) for scheduled appointments (hospital timezone)
  appointmentTimezone?: string; // Hospital configured timezone when scheduled
  appointmentStatus?: AppointmentStatus;
  symptoms: string[];
  hpi?: string; // Nurse triage History of Present Illness
  department: string;
  doctor: string;
  vitals?: VitalsData;
  consultation?: {
    consultationId?: string;
    doctorId?: string;
    draftStatus?: 'DRAFT' | 'SUBMITTED';
    outcomeType?: 'follow_up' | 'referral' | 'discharge';
    chiefComplaint: string;
    historyOfPresentIllness: string;
    nurseTriageHPI?: string;
    clinicalExamination: string;
    diagnoses: DiagnosisEntry[];
    doctorNotes: string;
    treatmentPlan: string;
    generalAdvice: string[];
    prescriptions: PrescriptionItem[];
    labOrders: LabOrder[];
    followUp?: FollowUpDetails | null;
    referral?: ReferralDetails | null;
    discharge?: DischargeDetails | null;
    pharmacyNote?: PharmacyMedicineNote | null;
    pharmacyLocked?: boolean;
    pharmacySentAt?: string;
    stockDeducted?: boolean;
    dispensedAt?: string;
    dispensedBy?: string;
    consultedAt: string;
    consultedBy: string;
  };
  timeline: TimelineEvent[];
  billing?: VisitBillingRecord | null;
  pastVisits?: PastVisitRecord[];
  encounters?: PatientEncounter[];
  hospitalId?: string; // Tenant business isolation
}

export interface Doctor {
  id: string;
  name: string;
  department: string;
  specialization: string;
  room: string;
  status: 'Available' | 'In Consultation' | 'Busy' | 'Off Duty';
  queueCount: number;
  phone: string;
  hospitalId?: string; // Tenant business isolation
}

export interface AuditLog {
  id: string;
  time: string;
  user: string;
  role: string;
  action: string;
  patientId?: string;
  patientName?: string;
  details: string;
  hospitalId?: string; // Tenant business isolation
}

export interface AppointmentHistoryEntry {
  changedAt: string;
  changedBy: string;
  previousDate?: string;
  previousTime?: string;
  previousDoctor?: string;
  previousDepartment?: string;
  previousStatus?: AppointmentStatus;
  reason?: string;
}

export interface AppointmentRecord {
  id: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  phone: string;
  department: string;
  doctor: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:mm (24h)
  timezone: string;
  scheduledAtUtc: string; // ISO UTC timestamp
  status: AppointmentStatus;
  priority: PriorityLevel;
  symptoms: string[];
  notes?: string;
  previousScheduleHistory?: AppointmentHistoryEntry[];
  notificationGeneratedAt?: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
  hospitalId?: string;
}

export interface NotificationItem {
  id: string;
  time: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'urgent';
  read: boolean;
  linkPatientId?: string;
  patientNumber?: string;
  appointmentId?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  appointmentDetails?: string;
  targetRole?: UserRole | 'All';
  dedupeKey?: string;
  createdAtMs?: number;
  hospitalId?: string;
}
