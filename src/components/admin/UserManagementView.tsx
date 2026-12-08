import React, { useState } from 'react';
import { useAuth } from '../../store/authContext';
import { useEMR } from '../../store/emrContext';
import { AppUser, UserRole, HOSPITAL_STAFF_ROLES, getRoleDisplayLabel } from '../../types/auth';
import { AddUserModal } from './AddUserModal';
import { SearchableSelect } from '../common/SearchableSelect';
import {
  Users,
  UserPlus,
  Search,
  Key,
  Ban,
  Download,
} from 'lucide-react';

export const UserManagementView: React.FC = () => {
  const {
    users,
    currentUser,
    deactivateUser,
    activateUser,
    resetUserPassword,
  } = useAuth();
  const { addAuditLog } = useEMR();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [defaultAddRole, setDefaultAddRole] = useState<UserRole>('Front Desk');

  // Deactivate modal state
  const [deactivatingUser, setDeactivatingUser] = useState<AppUser | null>(null);

  // Reset password state
  const [resettingUser, setResettingUser] = useState<AppUser | null>(null);
  const [newPasswordVal, setNewPasswordVal] = useState('tempPass123');
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  const tenantHospitalId = currentUser?.hospitalId || 'HOSP-001';
  const actorLabel = getRoleDisplayLabel(currentUser?.role);

  // Strict Multi-Tenant + Category Scoping:
  // Staff User Management manages ONLY Hospital Staff (Front Desk, Nurse, Doctor, Pharmacy, Laboratory).
  // Admin Staff (Business Admin & Business Managers) are managed separately under Admin Management.
  const hospitalStaffUsers = users.filter((u) => {
    if (!HOSPITAL_STAFF_ROLES.includes(u.role)) {
      return false;
    }
    if (u.hospitalId) {
      return u.hospitalId === tenantHospitalId;
    }
    return tenantHospitalId === 'HOSP-001';
  });

  // Filter users
  const filteredUsers = hospitalStaffUsers.filter((u) => {
    if (roleFilter !== 'All' && u.role !== roleFilter) return false;
    if (statusFilter !== 'All' && u.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeId.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportCSV = () => {
    const headers = [
      'Employee ID',
      'Full Name',
      'Username',
      'Email',
      'Phone',
      'Role',
      'Department',
      'Specialization',
      'Consultation Room',
      'License Number',
      'Status',
      'Created At',
      'Last Login',
    ];

    const escapeCsvCell = (val?: string | null) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = hospitalStaffUsers.map((u) => [
      escapeCsvCell(u.employeeId),
      escapeCsvCell(u.name),
      escapeCsvCell(u.username),
      escapeCsvCell(u.email),
      escapeCsvCell(u.phone || ''),
      escapeCsvCell(u.role),
      escapeCsvCell(u.department),
      escapeCsvCell(u.specialization || ''),
      escapeCsvCell(u.room || ''),
      escapeCsvCell(u.licenseNumber || ''),
      escapeCsvCell(u.status),
      escapeCsvCell(u.createdAt || ''),
      escapeCsvCell(u.lastLogin || 'Never'),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hospital_staff_${tenantHospitalId}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addAuditLog(
      'Staff Directory Exported (CSV)',
      `${actorLabel} exported ${hospitalStaffUsers.length} hospital staff account records to CSV.`
    );
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivatingUser) return;
    const targetKey = deactivatingUser.username || deactivatingUser.id;
    await deactivateUser(targetKey);
    addAuditLog(
      'User Deactivated',
      `${actorLabel} deactivated ${deactivatingUser.role} account: ${deactivatingUser.name} (${deactivatingUser.username}).`
    );
    setDeactivatingUser(null);
  };

  const handleConfirmResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !newPasswordVal.trim()) return;
    resetUserPassword(resettingUser.id, newPasswordVal.trim());
    addAuditLog(
      'Password Reset',
      `${actorLabel} reset password for ${resettingUser.role} user: ${resettingUser.name} (${resettingUser.username}).`
    );
    setResetSuccessMsg(`Password for ${resettingUser.username} has been updated.`);
    setTimeout(() => {
      setResettingUser(null);
      setResetSuccessMsg(null);
    }, 1500);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            <span>Staff User Management</span>
            <span className="text-xs px-2 py-0.5 rounded font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {hospitalStaffUsers.length} Hospital Staff
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage Hospital Staff accounts across Front Desk, Nurse, Doctor, Pharmacy, and Diagnostic Laboratory. (Business Admin &amp; Business Managers are managed in Admin Management.)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors shadow-2xs flex items-center gap-1.5"
            title="Export all Hospital Staff accounts to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => {
              setDefaultAddRole('Front Desk');
              setIsAddUserOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Add Staff Member</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by name, username, email, ID, department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded outline-none focus:bg-white focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Role:</span>
            <SearchableSelect
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'All', label: `All Hospital Staff (${hospitalStaffUsers.length})` },
                { value: 'Front Desk', label: 'Front Desk' },
                { value: 'Nurse', label: 'Nurse' },
                { value: 'Doctor', label: 'Doctor' },
                { value: 'Pharmacy', label: 'Pharmacy' },
                { value: 'Laboratory', label: 'Laboratory' },
              ]}
              placeholder="Filter role..."
              className="w-44 px-2.5 py-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Status:</span>
            <SearchableSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'All', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
                { value: 'SUSPENDED', label: 'Suspended' },
              ]}
              placeholder="Filter status..."
              className="w-36 px-2.5 py-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Users Data Table */}
      <div className="bg-white border border-slate-200 rounded-md shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Name & Employee ID</th>
                <th className="py-2.5 px-3">Username & Email</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Last Login</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((user) => {
                  const isActive = user.status === 'ACTIVE';
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{user.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{user.employeeId}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-slate-800 font-medium">{user.username}</div>
                        <div className="text-[10px] text-slate-400">{user.email}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            user.role === 'Doctor'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : user.role === 'Nurse'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : user.role === 'Front Desk'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : user.role === 'Pharmacy'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-teal-50 text-teal-800 border-teal-200'
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{user.department}</div>
                        {user.room && (
                          <div className="text-[10px] text-slate-400 font-mono">{user.room}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">
                        {user.lastLogin || 'Never'}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => {
                            setResettingUser(user);
                            setNewPasswordVal('pass1234');
                          }}
                          className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded"
                          title="Reset Password"
                        >
                          Reset Pass
                        </button>

                        {isActive ? (
                          <button
                            onClick={() => setDeactivatingUser(user)}
                            className="px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 border border-red-200 rounded"
                            title="Deactivate User"
                          >
                            Deactivate
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              const targetKey = user.username || user.id;
                              await activateUser(targetKey);
                              addAuditLog(
                                'User Activated',
                                `${actorLabel} activated ${user.role} account: ${user.name} (${user.username}).`
                              );
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-300 rounded"
                            title="Reactivate User"
                          >
                            Activate
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                    No hospital staff accounts found. Click "+ Add Staff Member" to onboard Doctors, Nurses, Front Desk, Pharmacy, or Lab staff.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      <AddUserModal
        isOpen={isAddUserOpen}
        onClose={() => setIsAddUserOpen(false)}
        defaultRole={defaultAddRole}
      />

      {/* Deactivate Confirmation Modal */}
      {deactivatingUser && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-5 border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
              <Ban className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">
                Deactivate {deactivatingUser.name}?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Deactivating preserves audit trails while preventing the user from signing in. They will see an "Account inactive" notice upon login.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeactivatingUser(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-300 rounded"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeactivate}
                className="px-4 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded shadow-xs"
              >
                Confirm Deactivate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-5 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Key className="w-4 h-4 text-blue-600" />
                <span>Reset Staff Password</span>
              </h3>
            </div>

            {resetSuccessMsg ? (
              <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-xs">
                {resetSuccessMsg}
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-500">Target User: </span>
                  <strong className="text-slate-900">{resettingUser.name}</strong> ({resettingUser.username})
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    New Temporary Password
                  </label>
                  <input
                    type="text"
                    required
                    value={newPasswordVal}
                    onChange={(e) => setNewPasswordVal(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResettingUser(null)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 border border-slate-300 rounded font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-white bg-blue-600 hover:bg-blue-700 rounded font-bold shadow-xs"
                  >
                    Save New Password
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
