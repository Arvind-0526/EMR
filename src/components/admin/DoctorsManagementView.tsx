import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useEMR } from '../../store/emrContext';
import { useAuth } from '../../store/authContext';
import {
  Stethoscope,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  DoorOpen,
  DollarSign,
  UserCheck,
  X,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { DoctorProfile } from '../../types/admin';
import { PasswordStrengthMeter, evaluatePasswordStrength } from './PasswordStrengthMeter';
import { SearchableSelect } from '../common/SearchableSelect';
import { DEPARTMENTS_LIST } from '../../data/doctors';
import { departmentsMatch, normalizeDepartmentName } from '../../utils/departmentRouting';

export const DoctorsManagementView: React.FC = () => {
  const { doctorProfiles, addDoctorProfile, updateDoctorProfile, departments, services } = useAdmin();
  const { doctors, addDoctor, updateDoctor } = useEMR();
  const { users, addUser, updateUser } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<DoctorProfile | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [department, setDepartment] = useState(departments[0]?.name || 'General Medicine');
  const [specialization, setSpecialization] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [room, setRoom] = useState('Room 101');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [isAcceptingPatients, setIsAcceptingPatients] = useState(true);
  const [consultationServiceId, setConsultationServiceId] = useState(
    services.find((s) => s.categoryCode === 'consultation')?.id || ''
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Consultation services for fee linking
  const consultationServices = services.filter((s) => s.categoryCode === 'consultation');

  // Merged department options: active hospital departments first, plus any existing doctor/standard departments (deduplicated by canonical name)
  const departmentOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const opts: { value: string; label: string }[] = [];
    const inactiveCanon = new Set(
      departments
        .filter((d) => !d.isActive)
        .map((d) => normalizeDepartmentName(d.name))
    );
    const addOpt = (rawName?: string, suffix = '') => {
      const trimmed = (rawName || '').trim();
      if (!trimmed) return;
      const canon = normalizeDepartmentName(trimmed);
      if (seen.has(canon)) return;
      seen.add(canon);
      opts.push({ value: trimmed, label: suffix ? `${trimmed} ${suffix}` : trimmed });
    };
    departments.filter((d) => d.isActive).forEach((d) => addOpt(d.name));
    if (departments.length === 0) {
      DEPARTMENTS_LIST.forEach((d) => addOpt(d));
    }
    doctorProfiles.forEach((d) => {
      if (!inactiveCanon.has(normalizeDepartmentName(d.department))) addOpt(d.department);
    });
    doctors.forEach((d) => {
      if (!inactiveCanon.has(normalizeDepartmentName(d.department))) addOpt(d.department);
    });
    if (department) {
      const isInact = inactiveCanon.has(normalizeDepartmentName(department));
      addOpt(department, isInact ? '(Inactive)' : '');
    }
    return opts;
  }, [departments, doctorProfiles, doctors, department]);

  // Unified doctor list: starts from doctorProfiles and includes any doctors from EMRContext/users not yet in doctorProfiles
  const displayDoctorProfiles = React.useMemo(() => {
    const list: DoctorProfile[] = [...doctorProfiles];
    const hasDoc = (nameStr: string, codeStr?: string) =>
      list.some(
        (dp) =>
          dp.name.trim().toLowerCase() === nameStr.trim().toLowerCase() ||
          (codeStr && dp.doctorCode.trim().toLowerCase() === codeStr.trim().toLowerCase())
      );

    doctors.forEach((d, idx) => {
      if (!d.name || hasDoc(d.name, d.id)) return;
      list.push({
        id: d.id || `emr-doc-${idx}`,
        userId: d.id,
        doctorCode: d.id.replace(/^HOSP-\d+-/, '') || `DOC-${idx + 1}`,
        name: d.name,
        specialization: d.specialization || 'Consultant Physician',
        department: d.department || departments[0]?.name || 'General Medicine',
        room: d.room || 'Room 101',
        phone: d.phone || '',
        registrationNumber: 'SYNCED',
        consultationDurationMinutes: 15,
        isAcceptingPatients: d.status !== 'Off Duty',
        status: d.status || 'Available',
        hospitalId: d.hospitalId,
        createdAt: new Date().toISOString().slice(0, 10),
      });
    });

    users
      .filter((u) => u.role === 'Doctor')
      .forEach((u, idx) => {
        if (!u.name || hasDoc(u.name)) return;
        list.push({
          id: `usr-doc-${u.id || idx}`,
          userId: u.id,
          doctorCode: u.employeeId || `DOC-${list.length + 1}`,
          name: u.name,
          specialization: u.specialization || 'Consultant Physician',
          department: u.department || departments[0]?.name || 'General Medicine',
          room: u.room || 'Room 101',
          phone: u.phone || '',
          registrationNumber: u.licenseNumber || 'SYNCED',
          consultationDurationMinutes: 15,
          isAcceptingPatients: u.status === 'ACTIVE',
          status: u.status === 'ACTIVE' ? 'Available' : 'Off Duty',
          hospitalId: u.hospitalId,
          createdAt: u.createdAt || new Date().toISOString().slice(0, 10),
        });
      });

    return list;
  }, [doctorProfiles, doctors, users, departments]);

  const filteredDoctors = displayDoctorProfiles.filter((doc) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      doc.name.toLowerCase().includes(term) ||
      doc.specialization.toLowerCase().includes(term) ||
      doc.department.toLowerCase().includes(term) ||
      doc.registrationNumber.toLowerCase().includes(term);

    const matchesDept = selectedDept === 'ALL' || departmentsMatch(doc.department, selectedDept);
    return matchesSearch && matchesDept;
  });

  const handleOpenAdd = () => {
    setEditingDoctor(null);
    setName('');
    setDepartment(departments[0]?.name || 'General Medicine');
    setSpecialization('Consultant Physician, MD');
    setRegNumber('MCI-2026-');
    setRoom('Room 101');
    setPhone('+91 98765 43210');
    setDurationMinutes(15);
    setIsAcceptingPatients(true);
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (doc: DoctorProfile) => {
    setEditingDoctor(doc);
    setName(doc.name);
    setDepartment(doc.department);
    setSpecialization(doc.specialization);
    setRegNumber(doc.registrationNumber);
    setRoom(doc.room);
    setPhone(doc.phone);
    setDurationMinutes(doc.consultationDurationMinutes);
    setIsAcceptingPatients(doc.isAcceptingPatients);
    setConsultationServiceId(doc.consultationServiceId || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !specialization.trim() || !regNumber.trim()) return;

    if (editingDoctor) {
      const updatedFields = {
        name: name.trim(),
        department: department.trim(),
        specialization: specialization.trim(),
        registrationNumber: regNumber.trim(),
        room: room.trim(),
        phone: phone.trim(),
        consultationDurationMinutes: Number(durationMinutes),
        isAcceptingPatients,
        consultationServiceId,
      };
      const existsInProfiles = doctorProfiles.some((dp) => dp.id === editingDoctor.id);
      if (existsInProfiles) {
        updateDoctorProfile(editingDoctor.id, updatedFields);
      } else {
        addDoctorProfile({
          userId: editingDoctor.userId,
          doctorCode: editingDoctor.doctorCode,
          ...updatedFields,
          status: editingDoctor.status || 'Available',
        });
      }
      updateDoctor(editingDoctor.doctorCode || editingDoctor.id, {
        oldName: editingDoctor.name,
        name: updatedFields.name,
        department: updatedFields.department,
        specialization: updatedFields.specialization,
        room: updatedFields.room,
        phone: updatedFields.phone,
        status: isAcceptingPatients ? 'Available' : 'Off Duty',
      });
      if (editingDoctor.userId) {
        updateUser(editingDoctor.userId, {
          name: updatedFields.name,
          department: updatedFields.department,
          specialization: updatedFields.specialization,
          room: updatedFields.room,
          phone: updatedFields.phone,
        });
      }
    } else {
      if (!username.trim()) {
        setFormError('Username is required for doctor login credentials.');
        return;
      }
      if (!password) {
        setFormError('Password is required for doctor login credentials.');
        return;
      }
      const strength = evaluatePasswordStrength(password);
      if (strength.score < 8) {
        setFormError(
          `Password strength must be at least 8 out of 10 points (currently ${strength.score}/10). Include uppercase, lowercase, numbers, and special characters.`
        );
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Password and Confirm Password do not match.');
        return;
      }

      const nextIndex = Math.max(doctorProfiles.length, doctors.length) + 1;
      const docCode = `DOC-${String(nextIndex).padStart(3, '0')}`;
      const userLogin = username.trim().toLowerCase();
      const canonicalDept =
        departments.find((d) => departmentsMatch(d.name, department))?.name || department.trim();

      // 1. Create AppUser login for Doctor
      const userResult = await addUser({
        name: name.trim(),
        username: userLogin,
        email: `${userLogin}@hospital.org`,
        password,
        role: 'Doctor',
        department: canonicalDept,
        phone,
        specialization,
        room,
        licenseNumber: regNumber,
      });

      if (!userResult.success) {
        setFormError(userResult.error || 'Failed to create doctor login account.');
        return;
      }

      // 2. Create Doctor Profile in Admin store
      addDoctorProfile({
        userId: userResult.user?.id || docCode,
        doctorCode: docCode,
        name: name.trim(),
        specialization: specialization.trim(),
        department: canonicalDept,
        room: room.trim(),
        phone: phone.trim(),
        registrationNumber: regNumber.trim(),
        consultationDurationMinutes: Number(durationMinutes),
        isAcceptingPatients,
        status: 'Available',
        consultationServiceId,
      });

      // 3. Sync to EMR Context DOCTORS list so Front Desk, Departments, and Nurses see doctor immediately
      addDoctor({
        id: docCode,
        name: name.trim(),
        department: canonicalDept,
        specialization: specialization.trim(),
        room: room.trim(),
        phone: phone.trim(),
        status: 'Available',
        queueCount: 0,
      });
    }

    setIsModalOpen(false);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-indigo-600" />
            <span>Consultant Doctors & Physicians</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-slate-100 text-slate-700">
              {displayDoctorProfiles.length} Doctors
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Clinical physician profiles, room assignments, consultation fees, and patient intake status (Phase 1 Specification · Section 3B).
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add Doctor</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by physician name, specialization, registration number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-600 outline-none"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>Department:</span>
          <SearchableSelect
            value={selectedDept}
            onChange={setSelectedDept}
            options={[
              { value: 'ALL', label: 'All Departments' },
              ...departmentOptions,
            ]}
            placeholder="Filter department..."
            className="w-44 px-2 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {/* Doctor Cards */}
      {filteredDoctors.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDoctors.map((doc, idx) => {
            const linkedService = services.find((s) => s.id === doc.consultationServiceId);

            return (
              <div
                key={`${doc.id || 'doc'}-${idx}`}
                className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col justify-between hover:border-slate-300 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {doc.doctorCode}
                      </span>
                      <h3 className="font-bold text-slate-900 text-sm mt-1">{doc.name}</h3>
                      <div className="text-[11px] text-indigo-700 font-medium">{doc.specialization}</div>
                    </div>

                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                        doc.isAcceptingPatients
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {doc.isAcceptingPatients ? 'Accepting Patients' : 'Intake Closed'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 mt-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Department:</span>
                      <span className="font-semibold text-slate-800">{doc.department}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Consult Room:</span>
                      <span className="font-semibold text-slate-800 flex items-center gap-1">
                        <DoorOpen className="w-3.5 h-3.5 text-slate-500" />
                        <span>{doc.room}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Slot Duration:</span>
                      <span className="font-mono text-slate-800 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        <span>{doc.consultationDurationMinutes} min / patient</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Medical Reg No:</span>
                      <span className="font-mono text-[11px] text-slate-800 font-bold">
                        {doc.registrationNumber}
                      </span>
                    </div>

                    {linkedService && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-400">Consultation Fee:</span>
                        <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                          {linkedService.currencyCode} {linkedService.currentPrice}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 mt-4 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">{doc.phone}</span>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(doc)}
                    className="p-1 text-slate-400 hover:text-blue-600 transition-colors flex items-center gap-1 text-xs font-semibold"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500 space-y-3">
          <Stethoscope className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="font-bold text-slate-800">No Doctor Profiles Found</div>
          <p className="max-w-md mx-auto">
            Click <strong>+ Add Doctor</strong> to provision your first consultant physician. A staff profile, user login credentials, and OPD consultation room will be created automatically.
          </p>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs"
          >
            + Add First Doctor
          </button>
        </div>
      )}

      {/* Add / Edit Doctor Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 border border-slate-300 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-indigo-600" />
                <span>{editingDoctor ? 'Edit Doctor Profile' : 'Add New Consultant Physician'}</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3.5 mt-4">
              {formError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Doctor Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Arun Kumar, MD"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Department *</label>
                  <SearchableSelect
                    value={department}
                    onChange={setDepartment}
                    options={departmentOptions}
                    placeholder="Select or type department..."
                    required
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Specialization *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Consultant Physician"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Medical Registration Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="MCI-2018-84201"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Consultation Room *</label>
                  <input
                    type="text"
                    required
                    placeholder="Room 101"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Contact Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Consultation Duration (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Linked Consultation Fee Service
                </label>
                <SearchableSelect
                  value={consultationServiceId}
                  onChange={setConsultationServiceId}
                  options={[
                    { value: '', label: '-- No specific tariff linked --' },
                    ...consultationServices.map((cs) => ({
                      value: cs.id,
                      label: `${cs.name} (${cs.currencyCode} ${cs.currentPrice})`,
                    })),
                  ]}
                  placeholder="Select or type consultation fee service..."
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Fees are maintained in the Service Catalogue & Pricing Engine rather than hardcoded in the doctor profile.
                </p>
              </div>

              {!editingDoctor && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                    Staff Login Credentials
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                      Username <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. dr.arun"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                        Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full pl-2.5 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                        Confirm Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full pl-2.5 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600"
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        >
                          {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <PasswordStrengthMeter password={password} confirmPassword={confirmPassword} />
                </div>
              )}

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={isAcceptingPatients}
                    onChange={(e) => setIsAcceptingPatients(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                  />
                  <span>Accepting OPD Patients & Token Routing</span>
                </label>
              </div>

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
                  {editingDoctor ? 'Save Changes' : 'Create Doctor & Provision Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
