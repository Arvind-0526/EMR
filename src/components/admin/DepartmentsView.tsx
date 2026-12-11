import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import {
  Building2,
  Search,
  Plus,
  Edit2,
  Stethoscope,
  Users,
  X,
  DoorOpen,
  Phone,
  Power,
} from 'lucide-react';
import { Department } from '../../types/admin';
import { getDepartmentMembers } from '../../utils/departmentRouting';

export const DepartmentsView: React.FC = () => {
  const {
    departments,
    addDepartment,
    updateDepartment,
    toggleDepartmentStatus,
    staffProfiles,
    doctorProfiles,
  } = useAdmin();
  const { users, currentUser, updateUser, navigate } = useAuth();
  const { doctors, updateDoctor } = useEMR();
  const currentHospitalId = currentUser?.hospitalId || 'HOSP-001';

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [viewingDept, setViewingDept] = useState<Department | null>(null);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [headDoctorName, setHeadDoctorName] = useState('');
  const [isActive, setIsActive] = useState(true);

  const filteredDepts = departments.filter((d) => {
    if (statusFilter === 'ACTIVE' && !d.isActive) return false;
    if (statusFilter === 'INACTIVE' && d.isActive) return false;
    const term = searchTerm.toLowerCase();
    return (
      d.name.toLowerCase().includes(term) ||
      d.code.toLowerCase().includes(term) ||
      d.description.toLowerCase().includes(term) ||
      (d.headDoctorName && d.headDoctorName.toLowerCase().includes(term))
    );
  });

  const handleOpenAdd = () => {
    setEditingDept(null);
    setCode('');
    setName('');
    setDescription('');
    setHeadDoctorName('');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dept: Department) => {
    setEditingDept(dept);
    setCode(dept.code);
    setName(dept.name);
    setDescription(dept.description);
    setHeadDoctorName(dept.headDoctorName || '');
    setIsActive(dept.isActive);
    setIsModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;

    if (editingDept) {
      const nextName = name.trim();
      updateDepartment(editingDept.id, {
        code: code.trim().toUpperCase(),
        name: nextName,
        description: description.trim(),
        headDoctorName: headDoctorName.trim() || undefined,
        isActive,
      });
      if (nextName && nextName !== editingDept.name) {
        const oldLower = editingDept.name.trim().toLowerCase();
        doctors.forEach((doc) => {
          if (doc.department.trim().toLowerCase() === oldLower) {
            updateDoctor(doc.id, { oldName: doc.name, department: nextName });
          }
        });
        users.forEach((u) => {
          const uHosp = u.hospitalId || 'HOSP-001';
          if (uHosp === currentHospitalId && u.department.trim().toLowerCase() === oldLower) {
            updateUser(u.id, { department: nextName });
          }
        });
      }
    } else {
      addDepartment({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        headDoctorName: headDoctorName.trim() || undefined,
        isActive,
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
            <Building2 className="w-5 h-5 text-blue-600" />
            <span>Hospital Departments</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-slate-100 text-slate-700">
              {departments.length} Total
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Clinical departments, wings, and outpatient specialties (Phase 1 Specification · Section 3B).
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add Department</span>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search departments by name, code (e.g. CARD, GEN-MED), or head doctor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-600 outline-none"
          />
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200 text-[11px]">
            {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL'
                  ? `All (${departments.length})`
                  : st === 'ACTIVE'
                  ? `Active (${departments.filter((d) => d.isActive).length})`
                  : `Inactive (${departments.filter((d) => !d.isActive).length})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Departments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDepts.map((dept) => {
          const { doctors: deptDoctors, staff: deptStaff, allMembers } = getDepartmentMembers({
            departmentName: dept.name,
            doctorProfiles,
            doctors,
            staffProfiles,
            users,
            hospitalId: currentHospitalId,
          });
          const totalCount = allMembers.length;

          return (
            <div
              key={dept.id}
              className={`bg-white border rounded-lg p-4 transition-all shadow-xs flex flex-col justify-between ${
                dept.isActive ? 'border-slate-200' : 'border-slate-200 bg-slate-50/60 opacity-80'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      {dept.code}
                    </span>
                    <h3 className="font-bold text-slate-900 text-sm mt-1">{dept.name}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleDepartmentStatus(dept.id)}
                    className={`text-[10px] px-2 py-0.5 rounded font-bold transition-colors ${
                      dept.isActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {dept.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </button>
                </div>

                <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                  {dept.description || 'No description provided.'}
                </p>

                {/* Assigned Doctors List */}
                {deptDoctors.length > 0 && (
                  <div className="mb-3 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Assigned Doctors ({deptDoctors.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {deptDoctors.slice(0, 3).map((doc) => (
                        <span
                          key={doc.id || doc.name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200/80"
                          title={doc.specialization ? `${doc.name} · ${doc.specialization}` : doc.name}
                        >
                          <Stethoscope className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span className="truncate max-w-[145px]">{doc.name}</span>
                          {doc.room && (
                            <span className="text-[10px] font-mono text-indigo-600">· {doc.room}</span>
                          )}
                        </span>
                      ))}
                      {deptDoctors.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setViewingDept(dept)}
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                        >
                          +{deptDoctors.length - 3} more
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Stethoscope className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate max-w-[140px] text-slate-800 font-medium">
                    {dept.headDoctorName
                      ? `Head: ${dept.headDoctorName}`
                      : deptDoctors[0]
                      ? `Lead: ${deptDoctors[0].name}`
                      : 'No HOD Assigned'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingDept(dept)}
                    className={`font-mono px-2 py-0.5 rounded border transition-colors ${
                      totalCount > 0
                        ? 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100 font-semibold'
                        : 'text-slate-600 bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                    title="View doctors & staff in this department"
                  >
                    {deptDoctors.length > 0 && deptStaff.length > 0
                      ? `${deptDoctors.length} Doc · ${deptStaff.length} Staff`
                      : deptDoctors.length > 0
                      ? `${deptDoctors.length} ${deptDoctors.length === 1 ? 'Doctor' : 'Doctors'}`
                      : `${totalCount} Staff`}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDepartmentStatus(dept.id)}
                    className={`p-1 rounded border transition-colors ${
                      dept.isActive
                        ? 'text-amber-600 border-amber-200 hover:bg-amber-50'
                        : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                    }`}
                    title={dept.isActive ? 'Deactivate Department' : 'Activate Department'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(dept)}
                    className="p-1 text-slate-500 hover:text-blue-600 border border-slate-200 rounded hover:border-blue-200 transition-colors"
                    title="Edit Department & Scope"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* View Department Doctors & Staff Modal */}
      {viewingDept && (() => {
        const { doctors: modalDoctors, staff: modalStaff } = getDepartmentMembers({
          departmentName: viewingDept.name,
          doctorProfiles,
          doctors,
          staffProfiles,
          users,
          hospitalId: currentHospitalId,
        });
        return (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 border border-slate-300 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                    {viewingDept.code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">
                    {viewingDept.name} — Clinical Team
                  </h3>
                </div>
                <button onClick={() => setViewingDept(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 mt-4">
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-2">
                    <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Doctors ({modalDoctors.length})</span>
                  </div>
                  {modalDoctors.length > 0 ? (
                    <div className="space-y-2">
                      {modalDoctors.map((doc) => (
                        <div
                          key={doc.id || doc.name}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">{doc.name}</div>
                            <div className="text-[11px] text-indigo-700">
                              {doc.specialization || 'Consultant Physician'}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                              {doc.room && (
                                <span className="inline-flex items-center gap-1">
                                  <DoorOpen className="w-3 h-3" />
                                  {doc.room}
                                </span>
                              )}
                              {doc.phone && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Phone className="w-3 h-3" />
                                  {doc.phone}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            {doc.status || 'Available'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                      No doctors assigned to {viewingDept.name} yet.
                    </div>
                  )}
                </div>

                {modalStaff.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-2">
                      <Users className="w-3.5 h-3.5 text-blue-600" />
                      <span>Support Staff ({modalStaff.length})</span>
                    </div>
                    <div className="space-y-1.5">
                      {modalStaff.map((st) => (
                        <div
                          key={st.id || st.name}
                          className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">{st.name}</div>
                            <div className="text-[11px] text-slate-500">{st.role}</div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {st.status || 'ACTIVE'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200 mt-5">
                <button
                  type="button"
                  onClick={() => {
                    setViewingDept(null);
                    navigate('/admin/doctors');
                  }}
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs"
                >
                  Manage Doctors
                </button>
                <button
                  type="button"
                  onClick={() => setViewingDept(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add / Edit Department Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 border border-slate-300">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>{editingDept ? 'Edit Department' : 'Add New Department'}</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3.5 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Department Code * (Unique uppercase acronym)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CARD, NEURO, DENT"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Department Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cardiology & Vascular Science"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Head Doctor / Director (HOD)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Meera Patel, MD"
                  value={headDoctorName}
                  onChange={(e) => setHeadDoctorName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Scope & Description
                </label>
                <textarea
                  rows={4}
                  placeholder="Clinical procedures, conditions treated, and symptoms (used for Front Desk Chief Complaint routing)..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Conditions &amp; keywords entered here automatically power Front Desk Chief Complaint &amp; Live Doctor Routing.
                </p>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Department Status</div>
                  <div className="text-[11px] text-slate-500">
                    Inactive departments are hidden from Front Desk intake routing.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsActive((prev) => !prev)}
                  className={`px-3 py-1 rounded text-xs font-bold border transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                >
                  {isActive ? 'ACTIVE' : 'INACTIVE'}
                </button>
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
                  {editingDept ? 'Save Changes' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
