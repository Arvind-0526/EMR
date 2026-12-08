import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import {
  Building2,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { Department } from '../../types/admin';

export const DepartmentsView: React.FC = () => {
  const { departments, addDepartment, updateDepartment, toggleDepartmentStatus, staffProfiles } = useAdmin();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [headDoctorName, setHeadDoctorName] = useState('');

  const filteredDepts = departments.filter((d) => {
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
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dept: Department) => {
    setEditingDept(dept);
    setCode(dept.code);
    setName(dept.name);
    setDescription(dept.description);
    setHeadDoctorName(dept.headDoctorName || '');
    setIsModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;

    if (editingDept) {
      updateDepartment(editingDept.id, {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        headDoctorName: headDoctorName.trim() || undefined,
      });
    } else {
      addDepartment({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        headDoctorName: headDoctorName.trim() || undefined,
        isActive: true,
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

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex items-center justify-between">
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

        <div className="text-xs text-slate-500">
          Active: <strong className="text-slate-800">{departments.filter((d) => d.isActive).length}</strong> / {departments.length}
        </div>
      </div>

      {/* Departments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDepts.map((dept) => {
          const staffCount = staffProfiles.filter((s) => s.departmentName === dept.name).length;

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
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="truncate max-w-[140px] text-slate-800 font-medium">
                    {dept.headDoctorName ? `Head: ${dept.headDoctorName}` : 'No HOD Assigned'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-600">
                    {staffCount} {staffCount === 1 ? 'Staff' : 'Staff'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(dept)}
                    className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                    title="Edit Department"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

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
                  rows={3}
                  placeholder="Clinical procedures, conditions treated, and specialty coverage..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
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
