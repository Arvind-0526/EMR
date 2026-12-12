import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { useAdmin } from '../../store/adminContext';
import { isAdminPortalRole } from '../../types/auth';
import { SmartAutocomplete } from '../autocomplete/SmartAutocomplete';
import { SYMPTOMS_DATA } from '../../data/symptoms';
import { DEPARTMENTS_LIST } from '../../data/doctors';
import {
  Gender,
  PriorityLevel,
  AppointmentType,
  Patient,
  Doctor,
  PharmacyOrderStatus,
} from '../../types/emr';

const getEffectivePharmacyStatus = (p: Patient): PharmacyOrderStatus => {
  if (p.pharmacyStatus && p.pharmacyStatus !== 'NONE') return p.pharmacyStatus;
  if (p.pharmacyOrder?.status && p.pharmacyOrder.status !== 'NONE') {
    return p.pharmacyOrder.status;
  }
  if (p.status === 'PHARMACY_PENDING') return 'PHARMACY_PENDING';
  if (p.status === 'PHARMACY_READY') return 'PHARMACY_READY';
  return 'NONE';
};

const isPatientCheckedOut = (p: Patient): boolean => {
  const visitStatus = p.visitStatus || p.status;
  const pharmStatus = getEffectivePharmacyStatus(p);
  if (visitStatus === 'CHECKED_OUT' || p.status === 'CHECKED_OUT') return true;
  if (pharmStatus === 'PHARMACY_PENDING' || pharmStatus === 'PHARMACY_READY') {
    return false;
  }
  if (pharmStatus === 'DISPENSED') {
    return p.status === 'COMPLETED';
  }
  return (
    visitStatus === 'DISCHARGED' ||
    visitStatus === 'CLINICAL_COMPLETE' ||
    p.status === 'DISCHARGED' ||
    p.status === 'COMPLETED'
  );
};
import {
  departmentsMatch,
  matchComplaintToDepartmentsAndDoctors,
  normalizeDepartmentName,
} from '../../utils/departmentRouting';
import {
  Printer,
  CheckCircle2,
  Clock,
  Phone,
  AlertCircle,
  Search,
  Users,
  LogIn,
  Footprints,
  User,
  History,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Ticket,
  Calendar,
  CalendarClock,
  Siren,
  X,
  ArrowRight,
  Columns2,
  List,
  MapPin,
  Pencil,
  Save,
  Globe,
} from 'lucide-react';
import { PatientHistoryModal } from '../common/PatientHistoryModal';
import { AppointmentsManagerPanel, getAppointmentStatusBadgeClass } from './AppointmentsManagerPanel';
import {
  formatTime12h,
  getHospitalDateTimeParts,
  getTimezoneShortLabel,
  validateAppointmentDateTime,
} from '../../utils/timezone';
import {
  validateEmergencyPhone,
  validatePatientAddress,
  validatePrimaryPhone,
} from './patientValidation';

interface FrontDeskViewProps {
  initialTab?: 'register' | 'queue' | 'appointments';
}

const QUICK_SYMPTOMS: { label: string; symptom: string }[] = [
  { label: 'Fever & Cold', symptom: 'Fever' },
  { label: 'Chest Pain', symptom: 'Chest Pain' },
  { label: 'Ortho / Fracture', symptom: 'Foot Pain' },
  { label: 'Pediatric', symptom: 'Pediatric Fever' },
  { label: 'Dermatology', symptom: 'Skin Rash' },
];

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

const GENDERS: Gender[] = ['Male', 'Female', 'Other'];

export const FrontDeskView: React.FC<FrontDeskViewProps> = ({ initialTab = 'register' }) => {
  const { currentUser, effectiveRole, navigate, startRolePreview } = useAuth();
  const {
    patients,
    appointments,
    hospitalTimezone,
    focusedAppointmentId,
    registerPatient,
    updatePatientProfile,
    updatePatientStatus,
    updateAppointment,
    doctors,
    setSelectedPatientId,
    setPrintDoc,
    findPatientsByPhone,
    checkOutPatient,
  } = useEMR();
  const { departments: hospitalDepartments, doctorProfiles } = useAdmin();

  const openNurseTriage = (patientId: string) => {
    setSelectedPatientId(patientId);
    if (isAdminPortalRole(currentUser?.role)) {
      startRolePreview('Nurse');
    } else if (effectiveRole === 'Nurse') {
      navigate('/nurse/dashboard');
    } else {
      const target = patients.find((p) => p.id === patientId);
      if (target && target.status === 'REGISTERED') {
        updatePatientStatus(patientId, 'WAITING_FOR_NURSE', 'Routed to Nurse Triage by Front Desk');
      }
      setUpdateFeedback(
        `${target?.name || 'Patient'} has been routed to the Nurse Triage queue.`
      );
      setTimeout(() => setUpdateFeedback(null), 5000);
    }
  };

  const [layoutMode, setLayoutMode] = useState<'split' | 'queue' | 'appointments'>(
    initialTab === 'queue' ? 'queue' : initialTab === 'appointments' ? 'appointments' : 'split'
  );
  const [successPatient, setSuccessPatient] = useState<Patient | null>(null);
  const [historyModalPatient, setHistoryModalPatient] = useState<Patient | null>(null);
  const [showAdditionalDemographics, setShowAdditionalDemographics] = useState(false);

  // Sync layout mode when sidebar route changes between Register/Dashboard, Appointments, and Patient Queue
  useEffect(() => {
    setLayoutMode(
      initialTab === 'queue' ? 'queue' : initialTab === 'appointments' ? 'appointments' : 'split'
    );
  }, [initialTab]);

  // Auto-open Appointments tab when navigated from a notification
  useEffect(() => {
    if (focusedAppointmentId) {
      setLayoutMode('appointments');
    }
  }, [focusedAppointmentId]);

  // Queue Filter State
  const [queueFilter, setQueueFilter] = useState<
    'ALL' | 'IN' | 'OUT' | 'WALKIN' | 'APPOINTMENT' | 'URGENT'
  >('IN');
  const [queueDoctorFilter, setQueueDoctorFilter] = useState<string>('ALL');
  const [queueSearchQuery, setQueueSearchQuery] = useState('');

  const hospNow = getHospitalDateTimeParts(Date.now(), hospitalTimezone);
  const tzLabel = getTimezoneShortLabel(hospitalTimezone);

  // Form State (real hospital intake & appointment scheduling)
  const [existingPatientId, setExistingPatientId] = useState<string | null>(null);
  const [isEditingExistingRecord, setIsEditingExistingRecord] = useState(false);
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [dob, setDob] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [complaintQuery, setComplaintQuery] = useState('');
  const [department, setDepartment] = useState('General Medicine');
  const [manualDepartmentOverride, setManualDepartmentOverride] = useState(false);
  const [showAllDoctorsOverride, setShowAllDoctorsOverride] = useState(false);
  const [doctor, setDoctor] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Normal');
  const [appointmentType, setAppointmentType] = useState<AppointmentType>('Walk-in');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [appointmentNotes, setAppointmentNotes] = useState('');
  const [checkInNow, setCheckInNow] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    phone?: string;
    address?: string;
    emergencyContact?: string;
    appointmentDate?: string;
    appointmentTime?: string;
  }>({});

  // Unified list of active doctors (EMRContext + any Admin DoctorProfiles not yet synced)
  const routableDoctors = useMemo<Doctor[]>(() => {
    const merged: Doctor[] = [...doctors];
    doctorProfiles.forEach((dp) => {
      if (!dp.name) return;
      const alreadyPresent = merged.some(
        (d) =>
          d.name.trim().toLowerCase() === dp.name.trim().toLowerCase() ||
          d.id === dp.doctorCode
      );
      if (!alreadyPresent) {
        merged.push({
          id: dp.doctorCode || dp.id,
          name: dp.name,
          department: dp.department,
          specialization: dp.specialization,
          room: dp.room,
          phone: dp.phone,
          status: dp.status || (dp.isAcceptingPatients ? 'Available' : 'Off Duty'),
          queueCount: 0,
          hospitalId: dp.hospitalId,
        });
      }
    });
    return merged;
  }, [doctors, doctorProfiles]);

  // Merged list of active departments (configured active hospital departments first; deactivated departments excluded)
  const inactiveCanonDepartments = useMemo(() => {
    return new Set(
      hospitalDepartments
        .filter((d) => d.isActive === false)
        .map((d) => normalizeDepartmentName(d.name))
    );
  }, [hospitalDepartments]);

  const allDepartments = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addDept = (raw?: string) => {
      const trimmed = (raw || '').trim();
      if (!trimmed) return;
      const canon = normalizeDepartmentName(trimmed);
      if (inactiveCanonDepartments.has(canon) || seen.has(canon)) return;
      seen.add(canon);
      list.push(trimmed);
    };
    hospitalDepartments
      .filter((d) => d.isActive !== false)
      .forEach((d) => addDept(d.name));
    routableDoctors.forEach((d) => addDept(d.department));
    if (hospitalDepartments.length === 0) {
      DEPARTMENTS_LIST.forEach((d) => addDept(d));
    }
    return list;
  }, [hospitalDepartments, routableDoctors, inactiveCanonDepartments]);

  // Keep selected department aligned with active hospital departments (e.g. "General medicine" vs "General Medicine")
  useEffect(() => {
    if (allDepartments.length === 0) return;
    const matched = allDepartments.find((d) => departmentsMatch(d, department));
    if (matched && matched !== department) {
      setDepartment(matched);
    } else if (!matched && !manualDepartmentOverride) {
      setDepartment(allDepartments[0]);
    }
  }, [allDepartments, department, manualDepartmentOverride]);

  // Live Chief Complaint -> Department & Doctor routing result
  const complaintRouting = useMemo(
    () =>
      matchComplaintToDepartmentsAndDoctors({
        complaints: symptoms,
        liveQuery: complaintQuery,
        departments: hospitalDepartments,
        doctors: routableDoctors,
      }),
    [symptoms, complaintQuery, hospitalDepartments, routableDoctors]
  );

  // Sync selected doctor with live tenant doctors list if current selection isn't present
  useEffect(() => {
    if (routableDoctors.length === 0) return;
    const deptMatches = routableDoctors.filter((d) =>
      departmentsMatch(d.department, department)
    );
    const pool =
      complaintRouting.hasInput && complaintRouting.hasClearMatch && !manualDepartmentOverride && !showAllDoctorsOverride
        ? complaintRouting.matchedDoctors
        : deptMatches.length > 0 || manualDepartmentOverride
        ? deptMatches
        : routableDoctors;
    if (pool.length > 0 && !pool.some((d) => d.name === doctor)) {
      setDoctor(pool[0].name);
    }
  }, [routableDoctors, department, doctor, complaintRouting, manualDepartmentOverride, showAllDoctorsOverride]);

  // Multi-patient mobile lookup
  const matchedFamilyMembers = useMemo(() => {
    return findPatientsByPhone(phone);
  }, [phone, findPatientsByPhone]);

  // Format symptoms options for SmartAutocomplete (map suggestedDepartment to hospital's configured department name if present)
  const symptomOptions = useMemo(() => {
    return SYMPTOMS_DATA.map((s) => {
      const configured = hospitalDepartments.find(
        (d) => d.isActive !== false && departmentsMatch(d.name, s.suggestedDepartment)
      );
      return {
        value: s.name,
        label: s.name,
        category: s.category,
        secondary: configured ? configured.name : s.suggestedDepartment,
      };
    });
  }, [hospitalDepartments]);

  const applyComplaintRouting = (nextSymptoms: string[], nextQuery: string) => {
    const routing = matchComplaintToDepartmentsAndDoctors({
      complaints: nextSymptoms,
      liveQuery: nextQuery,
      departments: hospitalDepartments,
      doctors: routableDoctors,
    });

    if (routing.hasInput && routing.hasClearMatch && routing.primaryDepartment) {
      setManualDepartmentOverride(false);
      setShowAllDoctorsOverride(false);
      setDepartment(routing.primaryDepartment);
      if (routing.matchedDoctors.length > 0) {
        if (!routing.matchedDoctors.some((d) => d.name === doctor)) {
          setDoctor(routing.matchedDoctors[0].name);
        }
      } else {
        setDoctor('');
      }
    }
  };

  // Update recommended department whenever symptoms change
  const handleSymptomsChange = (newSymptoms: string[]) => {
    setSymptoms(newSymptoms);
    setShowAllDoctorsOverride(false);
    if (newSymptoms.length > 0 || complaintQuery.trim()) {
      applyComplaintRouting(newSymptoms, complaintQuery);
    } else {
      setManualDepartmentOverride(false);
    }
  };

  const handleComplaintQueryChange = (nextQuery: string) => {
    setComplaintQuery(nextQuery);
    setShowAllDoctorsOverride(false);
    if (symptoms.length > 0 || nextQuery.trim()) {
      applyComplaintRouting(symptoms, nextQuery);
    } else {
      setManualDepartmentOverride(false);
    }
  };

  // One-tap quick symptom toggle (reuses handleSymptomsChange)
  const handleQuickSymptomClick = (symptomName: string) => {
    if (symptoms.includes(symptomName)) {
      const remaining = symptoms.filter((s) => s !== symptomName);
      handleSymptomsChange(remaining);
    } else {
      handleSymptomsChange([
        symptomName,
        ...symptoms.filter((s) => s !== symptomName && s !== 'Fever'),
      ]);
    }
  };

  const handleDepartmentChange = (newDept: string) => {
    setManualDepartmentOverride(true);
    setShowAllDoctorsOverride(false);
    setDepartment(newDept);
    const matchDoc = routableDoctors.find((d) => departmentsMatch(d.department, newDept));
    setDoctor(matchDoc ? matchDoc.name : '');
  };

  // Doctors matching selected department or Chief Complaint filter
  const departmentDoctors = useMemo(
    () => routableDoctors.filter((d) => departmentsMatch(d.department, department)),
    [routableDoctors, department]
  );

  const isFilteredByComplaint =
    !showAllDoctorsOverride &&
    !manualDepartmentOverride &&
    complaintRouting.hasInput &&
    complaintRouting.hasClearMatch;

  const isUnmatchedComplaint =
    !showAllDoctorsOverride &&
    !manualDepartmentOverride &&
    complaintRouting.hasInput &&
    !complaintRouting.hasClearMatch;

  const displayDoctors = useMemo(() => {
    if (showAllDoctorsOverride) return routableDoctors;
    if (manualDepartmentOverride) return departmentDoctors;
    if (complaintRouting.hasInput) {
      if (complaintRouting.hasClearMatch) {
        return complaintRouting.matchedDoctors;
      }
      return routableDoctors;
    }
    return departmentDoctors.length > 0 ? departmentDoctors : routableDoctors;
  }, [
    showAllDoctorsOverride,
    manualDepartmentOverride,
    complaintRouting,
    departmentDoctors,
    routableDoctors,
  ]);

  // Compute live waiting count per doctor from actual patients array
  const activeCountByDoctor = useMemo(() => {
    const map: Record<string, number> = {};
    patients.forEach((p) => {
      if (!isPatientCheckedOut(p)) {
        map[p.doctor] = (map[p.doctor] || 0) + 1;
      }
    });
    return map;
  }, [patients]);

  const computeQuickSlot = (offsetMinutes: number) => {
    const future = getHospitalDateTimeParts(Date.now() + offsetMinutes * 60_000, hospitalTimezone);
    setAppointmentDate(future.dateStr);
    setAppointmentTime(future.timeStr);
    setFieldErrors((prev) => ({ ...prev, appointmentDate: undefined, appointmentTime: undefined }));
  };

  const handleArrivalTypeSwitch = (nextType: AppointmentType) => {
    setAppointmentType(nextType);
    if (nextType === 'Appointment') {
      if (!appointmentDate) setAppointmentDate(hospNow.dateStr);
      if (!appointmentTime) {
        const nextSlot = getHospitalDateTimeParts(Date.now() + 15 * 60_000, hospitalTimezone);
        setAppointmentDate(nextSlot.dateStr);
        setAppointmentTime(nextSlot.timeStr);
      }
    } else {
      setFieldErrors((prev) => ({
        ...prev,
        appointmentDate: undefined,
        appointmentTime: undefined,
      }));
    }
  };

  const resetIntakeForm = () => {
    setExistingPatientId(null);
    setIsEditingExistingRecord(false);
    setName('');
    setPhone('');
    setAge('');
    setGender('Male');
    setDob('');
    setAddress('');
    setEmergencyContact('');
    setBloodGroup('O+');
    setSymptoms([]);
    setComplaintQuery('');
    setManualDepartmentOverride(false);
    setShowAllDoctorsOverride(false);
    setPriority('Normal');
    setAppointmentType('Walk-in');
    setAppointmentDate('');
    setAppointmentTime('');
    setAppointmentNotes('');
    setCheckInNow(false);
    setFormError(null);
    setFieldErrors({});
  };

  // Select an existing patient record for a new clinical visit
  const handleSelectFamilyMember = (p: Patient) => {
    setExistingPatientId(p.id);
    setIsEditingExistingRecord(false);
    setName(p.name);
    setPhone(p.phone);
    setAge(p.age ? p.age.toString() : '');
    setGender(p.gender);
    setDob(p.dob || '');
    setAddress(p.address || '');
    setEmergencyContact(p.emergencyContact || '');
    setBloodGroup(p.bloodGroup || 'O+');
    setSymptoms([]);
    setFormError(null);
    setFieldErrors({});
    setUpdateFeedback(null);
  };

  // Open an existing patient profile directly in Edit mode from the queue
  const handleEditPatientRecord = (p: Patient) => {
    setLayoutMode('split');
    setExistingPatientId(p.id);
    setIsEditingExistingRecord(true);
    setName(p.name);
    setPhone(p.phone);
    setAge(p.age.toString());
    setGender(p.gender);
    setDob(p.dob || '');
    setAddress(p.address || '');
    setEmergencyContact(p.emergencyContact || '');
    setBloodGroup(p.bloodGroup || 'O+');
    setSymptoms(p.symptoms && p.symptoms.length > 0 ? p.symptoms : ['General Checkup']);
    setDepartment(p.department || 'General Medicine');
    setDoctor(p.doctor || '');
    setPriority(p.priority || 'Normal');
    setAppointmentType(p.appointmentType || 'Walk-in');
    setAppointmentDate(p.appointmentDate || '');
    setAppointmentTime(p.appointmentTime || '');
    setAppointmentNotes('');
    setCheckInNow(p.appointmentStatus === 'Checked In');
    setFormError(null);
    setFieldErrors({});
    setUpdateFeedback(null);
  };

  // Register another patient under this shared mobile number
  const handleNewFamilyMember = () => {
    setExistingPatientId(null);
    setIsEditingExistingRecord(false);
    setName('');
    setAge('');
    setGender('Male');
    setDob('');
    setAddress('');
    setEmergencyContact('');
    setSymptoms([]);
    setFormError(null);
    setFieldErrors({});
    setUpdateFeedback(null);
  };

  const resolvedEffectiveSymptoms = useMemo(() => {
    const trimmed = complaintQuery.trim();
    if (!trimmed) return symptoms;
    if (symptoms.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return symptoms;
    return [...symptoms, trimmed];
  }, [symptoms, complaintQuery]);

  const validateIntakeFields = (): boolean => {
    if (!name.trim()) {
      setFormError('Please enter the patient name.');
      return false;
    }

    const parsedAge = Number(age);
    if (!age.trim() || !Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setFormError('Please enter a valid patient age (0 to 120).');
      return false;
    }

    const phoneErr = validatePrimaryPhone(phone);
    const addressErr = validatePatientAddress(address);
    const emergencyErr = validateEmergencyPhone(emergencyContact);

    let apptDateErr: string | undefined;
    let apptTimeErr: string | undefined;
    if (appointmentType === 'Appointment') {
      const existingPat = existingPatientId
        ? patients.find((p) => p.id === existingPatientId)
        : undefined;
      const keepUnchangedSchedule = Boolean(
        isEditingExistingRecord &&
          existingPat &&
          existingPat.appointmentDate === appointmentDate &&
          existingPat.appointmentTime === appointmentTime
      );
      const apptVal = validateAppointmentDateTime(
        appointmentDate,
        appointmentTime,
        hospitalTimezone,
        { allowPast: keepUnchangedSchedule }
      );
      if (!apptVal.valid) {
        apptDateErr = apptVal.dateError;
        apptTimeErr = apptVal.timeError;
      }
    }

    setFieldErrors({
      phone: phoneErr || undefined,
      address: addressErr || undefined,
      emergencyContact: emergencyErr || undefined,
      appointmentDate: apptDateErr,
      appointmentTime: apptTimeErr,
    });

    if (phoneErr) {
      setFormError(phoneErr);
      return false;
    }
    if (addressErr) {
      setFormError(addressErr);
      return false;
    }
    if (emergencyErr) {
      setFormError(emergencyErr);
      return false;
    }
    if (apptDateErr || apptTimeErr) {
      setFormError(apptDateErr || apptTimeErr || 'Please check appointment date and time.');
      return false;
    }
    if (resolvedEffectiveSymptoms.length === 0) {
      setFormError('Please specify at least one symptom or problem.');
      return false;
    }

    setFormError(null);
    return true;
  };

  const handleSaveProfileUpdate = () => {
    if (!existingPatientId) return;
    if (!validateIntakeFields()) return;

    const existingPat = patients.find((p) => p.id === existingPatientId);
    const updated = updatePatientProfile(existingPatientId, {
      name: name.trim(),
      phone: phone.trim(),
      age: Number(age),
      gender,
      dob,
      address: address.trim(),
      emergencyContact: emergencyContact.trim(),
      bloodGroup,
      symptoms: resolvedEffectiveSymptoms,
      department,
      doctor,
      priority,
      appointmentType,
      ...(appointmentType === 'Appointment'
        ? {
            appointmentDate: appointmentDate.trim(),
            appointmentTime: appointmentTime.trim(),
            appointmentTimezone: hospitalTimezone,
          }
        : {}),
    });

    if (appointmentType === 'Appointment' && existingPat?.appointmentId) {
      updateAppointment(existingPat.appointmentId, {
        appointmentDate: appointmentDate.trim(),
        appointmentTime: appointmentTime.trim(),
        timezone: hospitalTimezone,
        department,
        doctor,
        priority,
        symptoms: resolvedEffectiveSymptoms,
        notes: appointmentNotes,
        changeReason: 'Updated from Front Desk Patient Profile',
      });
    }

    if (updated) {
      setUpdateFeedback(
        `Saved updated profile for ${updated.name} (${updated.patientNumber || updated.id}). Address & Emergency Contact stored.`
      );
      resetIntakeForm();
      setTimeout(() => setUpdateFeedback(null), 5000);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateIntakeFields()) return;

    if (isEditingExistingRecord && existingPatientId) {
      handleSaveProfileUpdate();
      return;
    }

    const existingPatient = existingPatientId
      ? patients.find((p) => p.id === existingPatientId)
      : undefined;

    const newPat = registerPatient({
      id: existingPatientId || undefined,
      patientNumber: existingPatient?.patientNumber || undefined,
      name: name.trim(),
      phone: phone.trim(),
      age: Number(age),
      gender,
      dob,
      address: address.trim(),
      emergencyContact: emergencyContact.trim(),
      bloodGroup,
      symptoms: resolvedEffectiveSymptoms,
      department,
      doctor,
      priority,
      appointmentType,
      appointmentDate: appointmentType === 'Appointment' ? appointmentDate.trim() : undefined,
      appointmentTime: appointmentType === 'Appointment' ? appointmentTime.trim() : undefined,
      appointmentTimezone: appointmentType === 'Appointment' ? hospitalTimezone : undefined,
      appointmentNotes: appointmentType === 'Appointment' ? appointmentNotes.trim() : undefined,
      checkInNow: appointmentType === 'Appointment' ? checkInNow : true,
    });

    setSuccessPatient(newPat);
    setUpdateFeedback(null);
    resetIntakeForm();
  };

  // Real-time KPI counts (decoupled pharmacy_status from visit_status)
  const totalCount = patients.length;
  const inCount = patients.filter((p) => !isPatientCheckedOut(p)).length;
  const outCount = patients.filter((p) => isPatientCheckedOut(p)).length;
  const walkInCount = patients.filter((p) => p.appointmentType === 'Walk-in').length;
  const appointmentCount = appointments.length > 0
    ? appointments.length
    : patients.filter((p) => p.appointmentType === 'Appointment').length;
  const urgentCount = patients.filter((p) => p.priority === 'Urgent').length;

  // Unique doctors appearing in either doctors list or current patients list for queue dropdown
  const queueDoctorOptions = useMemo(() => {
    const names = new Set<string>();
    doctors.forEach((d) => {
      if (d.name) names.add(d.name);
    });
    patients.forEach((p) => {
      if (p.doctor) names.add(p.doctor);
    });
    return Array.from(names);
  }, [doctors, patients]);

  // Filtered Queue
  const filteredQueue = useMemo(() => {
    let list = [...patients];

    if (queueFilter === 'IN') {
      list = list.filter((p) => !isPatientCheckedOut(p));
    } else if (queueFilter === 'OUT') {
      list = list.filter((p) => isPatientCheckedOut(p));
    } else if (queueFilter === 'WALKIN') {
      list = list.filter((p) => p.appointmentType === 'Walk-in');
    } else if (queueFilter === 'APPOINTMENT') {
      list = list.filter((p) => p.appointmentType === 'Appointment');
    } else if (queueFilter === 'URGENT') {
      list = list.filter((p) => p.priority === 'Urgent');
    }

    if (queueDoctorFilter !== 'ALL') {
      list = list.filter((p) => p.doctor === queueDoctorFilter);
    }

    if (queueSearchQuery.trim()) {
      const q = queueSearchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.patientNumber && p.patientNumber.toLowerCase().includes(q)) ||
          p.token.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          p.doctor.toLowerCase().includes(q)
      );
    }

    return list;
  }, [patients, queueFilter, queueDoctorFilter, queueSearchQuery]);

  const handleKpiClick = (targetFilter: 'IN' | 'OUT' | 'WALKIN' | 'APPOINTMENT' | 'URGENT') => {
    setQueueFilter((prev) => (prev === targetFilter ? 'ALL' : targetFilter));
  };

  // Status badge helper for readable queue cards (decoupled pharmacy & visit states)
  const getStatusDisplay = (pat: Patient) => {
    const pharmStatus = getEffectivePharmacyStatus(pat);
    const visitStatus = pat.visitStatus || pat.status;

    if (visitStatus === 'CHECKED_OUT' || pat.status === 'CHECKED_OUT') {
      return {
        label: 'Checked Out',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }

    if (pharmStatus === 'PHARMACY_PENDING') {
      return {
        label: 'PHARMACY PENDING',
        cls: 'bg-purple-50 text-purple-700 border-purple-200',
      };
    }

    if (pharmStatus === 'PHARMACY_READY') {
      return {
        label: 'PHARMACY READY',
        cls: 'bg-purple-50 text-purple-700 border-purple-200',
      };
    }

    if (pharmStatus === 'DISPENSED' && pat.status !== 'COMPLETED') {
      return {
        label: 'Dispensed · Ready Check-Out',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }

    switch (visitStatus) {
      case 'DISCHARGED':
      case 'CLINICAL_COMPLETE':
      case 'COMPLETED':
        return {
          label: 'Checked Out',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };
      case 'IN_CONSULTATION':
        return {
          label: 'In Consult',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };
      case 'REFERRED_WAITING':
        return {
          label: 'Referred Waiting',
          cls: 'bg-purple-50 text-purple-700 border-purple-200',
        };
      case 'WAITING_FOR_DOCTOR':
        return {
          label: 'Vitals Done',
          cls: 'bg-blue-50 text-blue-700 border-blue-200',
        };
      case 'TRIAGE_IN_PROGRESS':
        return {
          label: 'In Triage',
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        };
      case 'WAITING_FOR_NURSE':
      case 'REGISTERED':
        return {
          label: 'Waiting',
          cls: 'bg-amber-50 text-amber-700 border-amber-200',
        };
      case 'IN_LAB':
      case 'LAB_ORDERED':
      case 'LAB_PROCESSING':
        return {
          label: 'In Lab',
          cls: 'bg-teal-50 text-teal-700 border-teal-200',
        };
      case 'LAB_REPORT_READY':
      case 'LAB_COMPLETED':
        return {
          label: 'Lab Report Ready',
          cls: 'bg-amber-50 text-amber-800 border-amber-200',
        };
      case 'PHARMACY_PENDING':
      case 'PHARMACY_READY':
        return {
          label: visitStatus.replace(/_/g, ' '),
          cls: 'bg-purple-50 text-purple-700 border-purple-200',
        };
      default:
        return {
          label: visitStatus.replace(/_/g, ' '),
          cls: 'bg-slate-100 text-slate-700 border-slate-200',
        };
    }
  };

  const getDoctorRoom = (doctorName: string) => {
    const found = doctors.find((d) => d.name === doctorName);
    return found?.room || '';
  };

  const formatVitalsSnippet = (p: Patient): string | null => {
    if (!p.vitals) return null;
    const parts: string[] = [];
    if (p.vitals.bpSystolic && p.vitals.bpDiastolic) {
      parts.push(`BP ${p.vitals.bpSystolic}/${p.vitals.bpDiastolic}`);
    }
    if (p.vitals.temperature) {
      parts.push(`Temp ${p.vitals.temperature}°F`);
    }
    if (p.vitals.spO2) {
      parts.push(`SpO2 ${p.vitals.spO2}%`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };

  const kpiCards: {
    key: 'IN' | 'WALKIN' | 'APPOINTMENT' | 'OUT' | 'URGENT';
    label: string;
    count: number;
    subtext: string;
    icon: React.ComponentType<{ className?: string }>;
    iconColor: string;
    subtextColor: string;
    dotColor: string;
    activeBorder: string;
  }[] = [
    {
      key: 'IN',
      label: 'Checked In (Active)',
      count: inCount,
      subtext: 'Inside OPD',
      icon: LogIn,
      iconColor: 'text-blue-600',
      subtextColor: 'text-blue-600',
      dotColor: 'bg-blue-600',
      activeBorder: 'border-blue-600 ring-2 ring-blue-500/15',
    },
    {
      key: 'WALKIN',
      label: 'Walk-in Queue',
      count: walkInCount,
      subtext: 'Unscheduled',
      icon: Footprints,
      iconColor: 'text-amber-500',
      subtextColor: 'text-amber-600',
      dotColor: 'bg-amber-500',
      activeBorder: 'border-amber-500 ring-2 ring-amber-500/15',
    },
    {
      key: 'APPOINTMENT',
      label: 'Appointments',
      count: appointmentCount,
      subtext: 'Scheduled slots',
      icon: CalendarClock,
      iconColor: 'text-purple-600',
      subtextColor: 'text-purple-600',
      dotColor: 'bg-purple-600',
      activeBorder: 'border-purple-600 ring-2 ring-purple-500/15',
    },
    {
      key: 'OUT',
      label: 'Checked Out',
      count: outCount,
      subtext: 'Discharged',
      icon: CheckCircle2,
      iconColor: 'text-emerald-600',
      subtextColor: 'text-emerald-600',
      dotColor: 'bg-emerald-600',
      activeBorder: 'border-emerald-600 ring-2 ring-emerald-500/15',
    },
    {
      key: 'URGENT',
      label: 'Urgent / Priority',
      count: urgentCount,
      subtext: 'Fast-track',
      icon: Siren,
      iconColor: 'text-rose-600',
      subtextColor: 'text-rose-600',
      dotColor: 'bg-rose-600',
      activeBorder: 'border-rose-500 ring-2 ring-rose-500/15',
    },
  ];

  const filterLabels: Record<typeof queueFilter, string> = {
    ALL: `All (${totalCount})`,
    IN: `Checked In (${inCount})`,
    OUT: `Checked Out (${outCount})`,
    WALKIN: `Walk-ins (${walkInCount})`,
    APPOINTMENT: `Appointments (${appointmentCount})`,
    URGENT: `Urgent (${urgentCount})`,
  };

  return (
    <div className="p-4 lg:p-5 space-y-4 max-w-[1600px] mx-auto">
      {/* TOP 5-CARD KPI FILTER BAR (Single-click filtering right inside the 1-screen workspace) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isActive = queueFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleKpiClick(card.key)}
              title={`Filter queue by ${card.label} (click again for All)`}
              className={`bg-white rounded-xl px-4 py-3 border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isActive
                  ? card.activeBorder
                  : 'border-slate-200 hover:border-slate-300 shadow-2xs'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 truncate">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${card.iconColor}`} />
                  <span className="truncate">{card.label}</span>
                </div>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                    {card.count}
                  </span>
                  <span className={`text-xs font-semibold truncate ${card.subtextColor}`}>
                    {card.subtext}
                  </span>
                </div>
              </div>
              <span className={`w-2 h-2 rounded-full shrink-0 ${card.dotColor}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {/* WORKSPACE MODE SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2 shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Front Desk Workspace Mode">
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'split'}
            onClick={() => setLayoutMode('split')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              layoutMode === 'split'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Intake & Live Queue</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'appointments'}
            onClick={() => setLayoutMode('appointments')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              layoutMode === 'appointments'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Appointments ({appointmentCount})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'queue'}
            onClick={() => setLayoutMode('queue')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              layoutMode === 'queue'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Full OPD Queue ({inCount})</span>
          </button>
        </div>

        <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-blue-600" />
          <span>Hospital Clock: <strong className="text-slate-700">{hospNow.formattedDateTime}</strong></span>
        </div>
      </div>

      {/* MAIN WORKSPACE: 1-Screen Split, Appointments Manager, or Full Queue Mode */}
      {layoutMode === 'appointments' ? (
        <AppointmentsManagerPanel
          onNewAppointmentClick={() => {
            setLayoutMode('split');
            handleArrivalTypeSwitch('Appointment');
          }}
        />
      ) : (
      <div
        className={
          layoutMode === 'split'
            ? 'grid grid-cols-1 xl:grid-cols-12 gap-4 items-start'
            : 'grid grid-cols-1 gap-4'
        }
      >
        {/* LEFT PANEL: RAPID PATIENT INTAKE & CHECK-IN */}
        {layoutMode === 'split' && (
          <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            {/* Card Header with Visit Type Switcher */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="text-base font-bold text-slate-900 tracking-tight truncate">
                  Rapid Patient Intake & Check-In
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200/70 rounded-md whitespace-nowrap shrink-0">
                  1-Screen Flow
                </span>
                {existingPatientId && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-md whitespace-nowrap">
                    <span>
                      {isEditingExistingRecord ? `Editing: ${existingPatientId}` : `Re-visit: ${existingPatientId}`}
                    </span>
                    <button
                      type="button"
                      onClick={resetIntakeForm}
                      className="hover:text-amber-950 ml-0.5"
                      title="Clear existing patient selection"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              {/* Visit / Arrival Type Segmented Switcher (maps to existing appointmentType) */}
              <div
                className="flex items-center bg-slate-100 p-1 rounded-lg gap-0.5"
                role="group"
                aria-label="Arrival / Visit Type"
              >
                {(
                  [
                    { value: 'Walk-in', label: '+ Walk-in' },
                    { value: 'Appointment', label: `Appointment (${appointmentCount})` },
                    { value: 'Emergency', label: 'Emergency' },
                  ] as { value: AppointmentType; label: string }[]
                ).map((tab) => {
                  const active = appointmentType === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => handleArrivalTypeSwitch(tab.value)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? tab.value === 'Emergency'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-5">
              {updateFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{updateFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpdateFeedback(null)}
                    className="text-emerald-600 hover:text-emerald-900"
                    aria-label="Dismiss update confirmation"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* APPOINTMENT DATE & TIME SCHEDULER (shown when Appointment mode selected) */}
              {appointmentType === 'Appointment' && (
                <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span className="text-xs font-bold text-indigo-950 tracking-wide">
                        Appointment Date & Time Scheduling
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold bg-white text-indigo-800 border border-indigo-200 rounded-md">
                      <Globe className="w-3 h-3 text-indigo-600" />
                      <span>TZ: {tzLabel} ({hospitalTimezone})</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="intake-appointment-date"
                        className="text-xs font-medium text-slate-700 flex items-center gap-1.5 mb-1"
                      >
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        <span>
                          Appointment Date <span className="text-rose-500">*</span>
                        </span>
                      </label>
                      <input
                        id="intake-appointment-date"
                        type="date"
                        required
                        min={isEditingExistingRecord ? undefined : hospNow.dateStr}
                        aria-label="Appointment Date"
                        value={appointmentDate}
                        onChange={(e) => {
                          setAppointmentDate(e.target.value);
                          if (fieldErrors.appointmentDate) {
                            setFieldErrors((prev) => ({ ...prev, appointmentDate: undefined }));
                          }
                        }}
                        className={`w-full px-3 py-2 bg-white border rounded-lg text-xs font-mono text-slate-900 outline-none focus:ring-2 transition-all ${
                          fieldErrors.appointmentDate
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                            : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-100'
                        }`}
                      />
                      {fieldErrors.appointmentDate && (
                        <p className="text-[11px] text-rose-600 mt-1 font-medium">
                          {fieldErrors.appointmentDate}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor="intake-appointment-time"
                        className="text-xs font-medium text-slate-700 flex items-center gap-1.5 mb-1"
                      >
                        <Clock className="w-3.5 h-3.5 text-indigo-600" />
                        <span>
                          Appointment Time ({tzLabel}) <span className="text-rose-500">*</span>
                        </span>
                      </label>
                      <input
                        id="intake-appointment-time"
                        type="time"
                        required
                        aria-label="Appointment Time"
                        value={appointmentTime}
                        onChange={(e) => {
                          setAppointmentTime(e.target.value);
                          if (fieldErrors.appointmentTime) {
                            setFieldErrors((prev) => ({ ...prev, appointmentTime: undefined }));
                          }
                        }}
                        className={`w-full px-3 py-2 bg-white border rounded-lg text-xs font-mono text-slate-900 outline-none focus:ring-2 transition-all ${
                          fieldErrors.appointmentTime
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                            : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-100'
                        }`}
                      />
                      {fieldErrors.appointmentTime && (
                        <p className="text-[11px] text-rose-600 mt-1 font-medium">
                          {fieldErrors.appointmentTime}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-3">
                      <span className="text-xs font-medium text-slate-700 block mb-1">
                        Quick Slots
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: 'Now', mins: 0 },
                          { label: '+15m', mins: 15 },
                          { label: '+30m', mins: 30 },
                          { label: '+1h', mins: 60 },
                        ].map((slot) => (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => computeQuickSlot(slot.mins)}
                            className="px-2 py-1 text-[11px] font-semibold bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md cursor-pointer"
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <input
                      type="text"
                      aria-label="Appointment scheduling notes"
                      placeholder="Optional appointment notes (e.g. Fasting blood draw prior, Wheelchair needed)"
                      value={appointmentNotes}
                      onChange={(e) => setAppointmentNotes(e.target.value)}
                      className="flex-1 min-w-[220px] px-3 py-1.5 bg-white border border-indigo-200/80 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-600"
                    />
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={checkInNow}
                        onChange={(e) => setCheckInNow(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Patient arrived (Check In immediately)</span>
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 1: MOBILE & MULTI-PATIENT LOOKUP */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span className="text-xs font-bold text-slate-800 tracking-wide">
                      Mobile & Multi-Patient Family Lookup
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5 relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      aria-label="Contact Mobile Number"
                      placeholder="Enter mobile number"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (fieldErrors.phone) {
                          setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                        }
                      }}
                      className={`w-full pl-9 pr-3 py-2.5 bg-white border rounded-lg text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 transition-all ${
                        fieldErrors.phone
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-7 relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      aria-label="Patient Full Name"
                      placeholder="Patient Full Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all"
                    />
                  </div>
                </div>

                {/* Live Matched Family Members */}
                {matchedFamilyMembers.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-blue-900">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          {matchedFamilyMembers.length} Family Member
                          {matchedFamilyMembers.length > 1 ? 's' : ''} matched for {phone}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleNewFamilyMember}
                        className="text-xs font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                      >
                        + Register New Family Member
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {matchedFamilyMembers.map((fam, famIdx) => {
                        const isSelected = existingPatientId === fam.id;
                        return (
                          <div
                            key={`${fam.id || 'fam'}-${famIdx}`}
                            className={`p-2.5 rounded-lg border text-xs transition-all ${
                              isSelected
                                ? 'bg-white border-blue-600 ring-2 ring-blue-500/15'
                                : 'bg-white border-slate-200 hover:border-blue-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-slate-900 truncate">{fam.name}</span>
                              <span className="font-mono text-[10px] font-bold text-blue-700 shrink-0">
                                {fam.patientNumber || fam.id}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                              {fam.age}Y · {fam.gender} · {fam.bloodGroup || 'N/A'}
                            </div>
                            <div className="mt-2 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSelectFamilyMember(fam)}
                                className={`flex-1 py-1 px-2 font-semibold rounded-md text-[11px] text-center transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                                }`}
                              >
                                {isSelected ? 'Selected' : 'Select Member'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryModalPatient(fam)}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                title="View Patient History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* STEP 2: DEMOGRAPHICS & TRIAGE DETAILS */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="text-xs font-bold text-slate-800 tracking-wide">
                      Demographics & Triage Details
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdditionalDemographics((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
                  >
                    <span>
                      {showAdditionalDemographics
                        ? 'Hide Date of Birth'
                        : '+ Add Date of Birth'}
                    </span>
                    {showAdditionalDemographics ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  {/* Age */}
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Age <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      required
                      placeholder="Age"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold font-mono tabular-nums text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  {/* Gender Segmented Control */}
                  <div className="sm:col-span-4">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Gender <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-3 bg-slate-100 p-0.5 rounded-lg border border-slate-200/70">
                      {GENDERS.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGender(g)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                            gender === g
                              ? 'bg-white text-blue-700 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Blood Group */}
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Blood Grp
                    </label>
                    <select
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold font-mono text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer"
                    >
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Triage Priority */}
                  <div className="sm:col-span-4">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Triage Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                      className={`w-full px-3 py-2 border rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer ${
                        priority === 'Urgent'
                          ? 'bg-rose-50 border-rose-300 text-rose-800'
                          : priority === 'Priority'
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
                      }`}
                    >
                      <option value="Normal">Normal Walk-in</option>
                      <option value="Priority">Priority (Senior / Fast-Track)</option>
                      <option value="Urgent">Urgent (Immediate Review)</option>
                    </select>
                  </div>
                </div>

                {/* Always-Visible Patient Address & Emergency Contact Number */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 bg-slate-50/80 border border-slate-200/90 rounded-xl items-start">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="intake-patient-address"
                      className="text-xs font-medium text-slate-700 flex items-center gap-1.5 mb-1"
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>
                        Complete Residential Address <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    <textarea
                      id="intake-patient-address"
                      rows={2}
                      required
                      maxLength={500}
                      aria-label="Patient Complete Address"
                      placeholder="House/Flat No., Street, Locality, City, State, Postal Code"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (fieldErrors.address) {
                          setFieldErrors((prev) => ({ ...prev, address: undefined }));
                        }
                      }}
                      className={`w-full px-3 py-2 bg-white border rounded-lg text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 transition-all resize-none ${
                        fieldErrors.address
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
                      }`}
                    />
                    {fieldErrors.address && (
                      <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.address}</p>
                    )}
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="intake-emergency-contact"
                      className="text-xs font-medium text-slate-700 flex items-center gap-1.5 mb-1"
                    >
                      <Phone className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        Emergency Contact Number <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    <input
                      id="intake-emergency-contact"
                      type="tel"
                      required
                      maxLength={25}
                      aria-label="Emergency Contact Number"
                      placeholder="Emergency contact phone number"
                      value={emergencyContact}
                      onChange={(e) => {
                        setEmergencyContact(e.target.value);
                        if (fieldErrors.emergencyContact) {
                          setFieldErrors((prev) => ({ ...prev, emergencyContact: undefined }));
                        }
                      }}
                      className={`w-full px-3 py-2 bg-white border rounded-lg text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 transition-all ${
                        fieldErrors.emergencyContact
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
                      }`}
                    />
                    {fieldErrors.emergencyContact ? (
                      <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.emergencyContact}</p>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-1">
                        7–15 digits (supports +, spaces, hyphens)
                      </p>
                    )}
                  </div>
                </div>

                {/* Optional Date of Birth */}
                {showAdditionalDemographics && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="max-w-xs">
                      <label className="text-xs font-medium text-slate-600 block mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* STEP 3: CHIEF COMPLAINT & LIVE DOCTOR ROUTING */}
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span className="text-xs font-bold text-slate-800 tracking-wide">
                      Chief Complaint & Live Doctor Routing
                    </span>
                  </div>

                  {/* Auto-Routed Department Selector (displays auto-routed dept and lets staff override directly) */}
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800">
                    <GitBranch className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="text-emerald-700 font-medium">Routed:</span>
                    <select
                      aria-label="Clinical Department"
                      value={department}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      className="bg-transparent font-bold text-emerald-900 outline-none cursor-pointer pr-1"
                    >
                      {allDepartments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Symptom Buttons + Existing SmartAutocomplete */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500 font-medium mr-1">Quick Symptoms:</span>
                  {QUICK_SYMPTOMS.map((qs) => {
                    const selected = symptoms.includes(qs.symptom);
                    return (
                      <button
                        key={qs.symptom}
                        type="button"
                        onClick={() => handleQuickSymptomClick(qs.symptom)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {qs.label}
                      </button>
                    );
                  })}
                </div>

                <SmartAutocomplete
                  placeholder="Type chief complaint (e.g., Fever, Cough, Leg Pain, Arm Pain)..."
                  value={symptoms}
                  onChange={handleSymptomsChange}
                  onQueryChange={handleComplaintQueryChange}
                  options={symptomOptions}
                  multiple={true}
                  required={true}
                  inputClassName="rounded-lg border-slate-200"
                />

                {/* Live Chief Complaint Routing Status Banner */}
                {isFilteredByComplaint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GitBranch className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        Showing <strong>{complaintRouting.primaryDepartment}</strong> doctors
                        {complaintRouting.matchReason ? ` (${complaintRouting.matchReason})` : ''}.
                      </span>
                    </div>
                    {routableDoctors.length > displayDoctors.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllDoctorsOverride(true)}
                        className="text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 underline shrink-0 cursor-pointer"
                      >
                        Show all doctors ({routableDoctors.length})
                      </button>
                    )}
                  </div>
                )}

                {isUnmatchedComplaint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        No exact department match found for &ldquo;
                        {[...symptoms, complaintQuery.trim()].filter(Boolean).join(', ')}
                        &rdquo;. Select a department manually above or choose from all available doctors below.
                      </span>
                    </div>
                  </div>
                )}

                {!complaintRouting.hasInput && !manualDepartmentOverride && !showAllDoctorsOverride && routableDoctors.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                    <span>
                      Enter or select a Chief Complaint above to automatically filter matching department doctors, or pick manually below.
                    </span>
                    {departmentDoctors.length > 0 && routableDoctors.length > departmentDoctors.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllDoctorsOverride(true)}
                        className="font-semibold text-blue-700 hover:text-blue-900 underline shrink-0 cursor-pointer"
                      >
                        Show all ({routableDoctors.length})
                      </button>
                    )}
                  </div>
                )}

                {showAllDoctorsOverride && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                    <span>Showing all {routableDoctors.length} available doctors across departments.</span>
                    <button
                      type="button"
                      onClick={() => setShowAllDoctorsOverride(false)}
                      className="font-semibold text-blue-700 hover:text-blue-950 underline shrink-0 cursor-pointer"
                    >
                      Re-apply department filter
                    </button>
                  </div>
                )}

                {/* Visual Doctor Routing Cards (replaces hidden dropdown; same consulting doctor selection) */}
                {displayDoctors.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {displayDoctors.map((doc) => {
                      const isSelected = doctor === doc.name;
                      const waitingCount = activeCountByDoctor[doc.name] ?? doc.queueCount ?? 0;
                      const estMinutes = waitingCount * 6;
                      return (
                        <button
                          key={doc.id || doc.name}
                          type="button"
                          onClick={() => {
                            setDoctor(doc.name);
                            if (doc.department && !departmentsMatch(doc.department, department)) {
                              setDepartment(doc.department);
                            }
                          }}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 ring-2 ring-blue-500/15 bg-blue-50/30'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {doc.name}
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {doc.department}{doc.specialization ? ` · ${doc.specialization}` : ''}
                              </div>
                            </div>
                            {doc.room && (
                              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 rounded-md shrink-0">
                                {doc.room}
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 flex items-center justify-between text-xs">
                            <span
                              className={`font-semibold tabular-nums ${
                                waitingCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                              }`}
                            >
                              {waitingCount > 0
                                ? `${waitingCount} Waiting (~${estMinutes}m)`
                                : 'No Wait · Available'}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              {doc.status}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      No doctors found for <strong>{department}</strong>. Select another department manually above or ask Hospital Admin to assign a doctor in Doctors Management.
                    </span>
                    {routableDoctors.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllDoctorsOverride(true)}
                        className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-md font-semibold text-[11px] shrink-0 cursor-pointer"
                      >
                        Show All Doctors ({routableDoctors.length})
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* BOTTOM ACTION BAR */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-800">{department}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-semibold text-blue-700">{doctor || 'Unassigned'}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {appointmentType}
                    {appointmentType === 'Appointment' && appointmentDate && appointmentTime
                      ? ` (${appointmentDate} · ${formatTime12h(appointmentTime)} ${tzLabel})`
                      : ''}
                    {' · '}
                    {priority} Priority
                    {existingPatientId ? ` · Re-visit ${existingPatientId}` : ' · New Visit Token'}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {existingPatientId && !isEditingExistingRecord && (
                    <button
                      type="button"
                      onClick={handleSaveProfileUpdate}
                      className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-blue-600" />
                      <span>Save Profile Only</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-semibold rounded-xl shadow-sm transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isEditingExistingRecord ? (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Save Patient Record</span>
                      </>
                    ) : (
                      <>
                        <Ticket className="w-4 h-4" />
                        <span>
                          {appointmentType === 'Appointment' && !checkInNow
                            ? 'Schedule Appointment'
                            : 'Register & Check-In Patient'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* RIGHT PANEL: LIVE OPD QUEUE & FLOOR CONTROL */}
        <section
          className={`${
            layoutMode === 'split' ? 'xl:col-span-5' : 'w-full'
          } bg-white border border-slate-200 rounded-2xl shadow-2xs flex flex-col overflow-hidden`}
        >
          {/* Queue Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 tracking-tight truncate">
                Live OPD Queue & Floor Control
              </h2>
              <span className="px-2 py-0.5 text-xs font-bold font-mono tabular-nums bg-slate-100 text-slate-700 rounded-md shrink-0">
                {filteredQueue.length}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Filter queue by doctor"
                value={queueDoctorFilter}
                onChange={(e) => setQueueDoctorFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 outline-none focus:border-blue-600 cursor-pointer max-w-[165px] truncate"
              >
                <option value="ALL">All Doctors</option>
                {queueDoctorOptions.map((docName) => (
                  <option key={docName} value={docName}>
                    {docName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setLayoutMode((m) => (m === 'split' ? 'queue' : 'split'))}
                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                title={
                  layoutMode === 'split'
                    ? 'Expand Queue Full Width'
                    : 'Return to 1-Screen Split View'
                }
              >
                {layoutMode === 'split' ? (
                  <List className="w-4 h-4" />
                ) : (
                  <Columns2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Compact Search + Active Filter Bar */}
          <div className="px-4 py-2.5 bg-slate-50/60 border-b border-slate-100 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Token, Patient ID, Name, Mobile..."
                value={queueSearchQuery}
                onChange={(e) => setQueueSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-600"
              />
              {queueSearchQuery && (
                <button
                  type="button"
                  onClick={() => setQueueSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                ['ALL', 'IN', 'OUT', 'WALKIN', 'APPOINTMENT', 'URGENT'] as const
              ).map((key) => {
                const active = queueFilter === key;
                // In split mode, keep filter bar crisp by showing ALL + active chip (since KPI bar above handles the other 5)
                if (layoutMode === 'split' && key !== 'ALL' && !active) return null;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQueueFilter(key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {filterLabels[key]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Patient Queue Cards List */}
          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {filteredQueue.length > 0 ? (
              filteredQueue.map((pat, patIdx) => {
                const effPharmStatus = getEffectivePharmacyStatus(pat);
                const isAwaitingPharmacy =
                  effPharmStatus === 'PHARMACY_PENDING' ||
                  effPharmStatus === 'PHARMACY_READY';
                const isCheckedOut = isPatientCheckedOut(pat);
                const statusInfo = getStatusDisplay(pat);
                const room = getDoctorRoom(pat.doctor);
                const vitalsText = formatVitalsSnippet(pat);
                const genderShort = pat.gender ? pat.gender.charAt(0).toUpperCase() : '';
                const checkInTime =
                  pat.checkedInAt ||
                  (pat.registeredAt ? pat.registeredAt.split(' ').slice(1).join(' ') : '');
                const needsTriage =
                  pat.status === 'WAITING_FOR_NURSE' ||
                  pat.status === 'REGISTERED' ||
                  pat.status === 'TRIAGE_IN_PROGRESS';

                return (
                  <div
                    key={`${pat.id || 'pat'}-${patIdx}`}
                    className="px-4 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Top Row: Token + Patient & Doctor + Status/Time */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {/* Dark Token Badge */}
                        <span className="px-2.5 py-1 bg-slate-900 text-white font-mono font-bold text-xs rounded-lg tabular-nums shrink-0 mt-0.5">
                          #{pat.token}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {pat.name}
                            </span>
                            <span className="text-xs font-medium text-slate-500 tabular-nums">
                              ({pat.age}
                              {genderShort})
                            </span>

                            {pat.priority === 'Urgent' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 rounded">
                                URGENT
                              </span>
                            )}
                            {pat.priority === 'Priority' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-700 rounded">
                                PRIORITY
                              </span>
                            )}
                            {pat.appointmentType === 'Appointment' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-100 text-indigo-700 rounded">
                                BOOKED{pat.appointmentStatus ? ` · ${pat.appointmentStatus.toUpperCase()}` : ''}
                              </span>
                            )}
                            {pat.appointmentType === 'Emergency' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 rounded">
                                EMERGENCY
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-600 mt-0.5 truncate">
                            <span className="font-semibold text-blue-700">{pat.doctor}</span>
                            {room && <span className="text-slate-400"> · {room}</span>}
                            <span className="text-slate-400"> · </span>
                            <span className="text-slate-600">
                              {pat.symptoms && pat.symptoms.length > 0
                                ? pat.symptoms.slice(0, 2).join(', ')
                                : pat.department}
                            </span>
                          </div>

                          {pat.appointmentType === 'Appointment' && pat.appointmentDate && pat.appointmentTime && (
                            <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 border border-indigo-200/80 text-indigo-800 font-mono text-[11px] font-semibold rounded">
                              <CalendarClock className="w-3 h-3 shrink-0" />
                              <span>
                                {pat.appointmentDate} · {formatTime12h(pat.appointmentTime)} (
                                {getTimezoneShortLabel(pat.appointmentTimezone || hospitalTimezone)})
                              </span>
                              {pat.appointmentStatus && (
                                <span
                                  className={`ml-1 px-1.5 py-0.2 rounded-full border text-[10px] font-sans font-bold ${getAppointmentStatusBadgeClass(
                                    pat.appointmentStatus
                                  )}`}
                                >
                                  {pat.appointmentStatus}
                                </span>
                              )}
                            </div>
                          )}

                          {vitalsText && (
                            <div className="mt-1.5 inline-block px-2 py-0.5 bg-emerald-50 border border-emerald-200/70 text-emerald-800 font-mono text-[11px] font-medium rounded tabular-nums">
                              {vitalsText}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right Status & Check-in Time */}
                      <div className="text-right shrink-0 space-y-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap ${statusInfo.cls}`}
                        >
                          {statusInfo.label}
                        </span>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums flex items-center justify-end gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{pat.checkedOutAt ? `Out ${pat.checkedOutAt}` : checkInTime || 'Today'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Patient ID & Phone + Actions */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-700">
                          {pat.patientNumber || pat.id}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>{pat.phone}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditPatientRecord(pat)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Patient Profile (Address & Emergency Contact)"
                          aria-label={`Edit ${pat.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setPrintDoc({ type: 'tokenSlip', patientId: pat.id })}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Print Token Slip"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setHistoryModalPatient(pat)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="View Medical History"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>

                        {!isCheckedOut && (
                          <>
                            {needsTriage ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isAwaitingPharmacy}
                                  onClick={() => checkOutPatient(pat.id)}
                                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  title={
                                    isAwaitingPharmacy
                                      ? 'Check-Out blocked until Pharmacy marks order DISPENSED'
                                      : 'Mark Patient Checked Out'
                                  }
                                >
                                  {isAwaitingPharmacy ? 'Pending Pharmacy' : 'Check-Out'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openNurseTriage(pat.id)}
                                  className="px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <span>Send to Triage</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openNurseTriage(pat.id)}
                                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  Triage
                                </button>
                                <button
                                  type="button"
                                  disabled={isAwaitingPharmacy}
                                  onClick={() => checkOutPatient(pat.id)}
                                  className="px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-100 border border-blue-200 disabled:bg-purple-50 disabled:text-purple-700 disabled:border-purple-200 disabled:cursor-not-allowed rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                  title={
                                    isAwaitingPharmacy
                                      ? 'Awaiting Pharmacy dispense before Check-Out'
                                      : 'Mark Patient Checked Out (Departure)'
                                  }
                                >
                                  <span>
                                    {isAwaitingPharmacy ? 'Awaiting Pharmacy' : 'Check-Out'}
                                  </span>
                                  {!isAwaitingPharmacy && <ArrowRight className="w-3 h-3" />}
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-16 px-6 text-center space-y-2">
                <div className="text-sm font-semibold text-slate-700">
                  {totalCount === 0 ? 'No patients found' : 'No patients in this queue view'}
                </div>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  {queueFilter !== 'ALL' || queueDoctorFilter !== 'ALL' || queueSearchQuery
                    ? 'Try clearing your active filter or search term to view registered patients.'
                    : 'Register a patient using the Rapid Patient Intake form to begin.'}
                </p>
                {(queueFilter !== 'ALL' || queueDoctorFilter !== 'ALL' || queueSearchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueueFilter('ALL');
                      setQueueDoctorFilter('ALL');
                      setQueueSearchQuery('');
                    }}
                    className="mt-2 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Show All Patients ({totalCount})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Queue Footer Legend */}
          <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Waiting</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                <span>Vitals / Nurse</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span>Consult / Out</span>
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-600 font-medium">
              Total Today: {totalCount}
            </span>
          </div>
        </section>
      </div>
      )}

      {/* Registration Success Modal (preserved existing flow) */}
      {successPatient && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 text-emerald-600">
                <CheckCircle2 className="w-7 h-7 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    {successPatient.appointmentType === 'Appointment' &&
                    successPatient.appointmentStatus === 'Scheduled'
                      ? 'Appointment Scheduled'
                      : 'Patient Registered & Checked In'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {successPatient.appointmentType === 'Appointment' &&
                    successPatient.appointmentStatus === 'Scheduled'
                      ? 'Saved to database. Front Desk will be notified at scheduled time.'
                      : 'Added to clinic census and routed to Nurse Station.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSuccessPatient(null)}
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs my-4">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">Patient ID:</span>
                <span className="font-mono text-base font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 tabular-nums">
                  {successPatient.patientNumber || successPatient.id}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Token Number:</span>
                <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  #{successPatient.token}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Patient Name:</span>
                <span className="font-semibold text-slate-900">{successPatient.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contact Number:</span>
                <span className="font-mono text-slate-800 tabular-nums">{successPatient.phone}</span>
              </div>
              {successPatient.emergencyContact && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Emergency Contact:</span>
                  <span className="font-mono text-rose-700 font-semibold tabular-nums">
                    {successPatient.emergencyContact}
                  </span>
                </div>
              )}
              {successPatient.address && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Address:</span>
                  <span className="text-slate-800 text-right">{successPatient.address}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Arrival Type:</span>
                <span className="font-medium text-slate-800">{successPatient.appointmentType}</span>
              </div>
              {successPatient.appointmentType === 'Appointment' &&
                successPatient.appointmentDate &&
                successPatient.appointmentTime && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Scheduled Slot:</span>
                      <span className="font-mono font-bold text-indigo-800">
                        {successPatient.appointmentDate} · {formatTime12h(successPatient.appointmentTime)} (
                        {getTimezoneShortLabel(successPatient.appointmentTimezone || hospitalTimezone)})
                      </span>
                    </div>
                    {successPatient.appointmentStatus && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Appointment Status:</span>
                        <span className="font-semibold text-indigo-700">
                          {successPatient.appointmentStatus}
                        </span>
                      </div>
                    )}
                  </>
                )}
              <div className="flex justify-between">
                <span className="text-slate-500">Assigned Doctor:</span>
                <span className="font-semibold text-blue-800">{successPatient.doctor}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPrintDoc({ type: 'tokenSlip', patientId: successPatient.id });
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Token Slip</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = successPatient.id;
                  setSuccessPatient(null);
                  openNurseTriage(targetId);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                {isAdminPortalRole(currentUser?.role)
                  ? 'Proceed to Nurse Triage →'
                  : 'Route to Nurse Triage →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Patient History Modal (preserved existing flow) */}
      {historyModalPatient && (
        <PatientHistoryModal
          patient={historyModalPatient}
          isOpen={!!historyModalPatient}
          onClose={() => setHistoryModalPatient(null)}
        />
      )}
    </div>
  );
};
