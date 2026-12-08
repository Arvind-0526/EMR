import React, { useState } from 'react';
import { useAdmin } from '../../store/adminContext';
import { useAuth } from '../../store/authContext';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Check,
  Plus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Key,
  Users,
  Search,
} from 'lucide-react';
import { CustomRole } from '../../types/admin';

interface PermissionGroup {
  groupName: string;
  description: string;
  permissions: { key: string; label: string; desc: string }[];
}

const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    groupName: 'User & Staff Administration',
    description: 'Create and edit staff profiles, assign credentials, and account activation/lockout controls',
    permissions: [
      { key: 'users.view', label: 'View Users List', desc: 'Read-only access to user accounts and directory' },
      { key: 'users.create', label: 'Create User Accounts', desc: 'Provision new staff logins and initial passwords' },
      { key: 'users.update', label: 'Edit User Profiles', desc: 'Update staff contact, names, and departments' },
      { key: 'users.deactivate', label: 'Deactivate / Suspend Users', desc: 'Revoke login sessions and suspend user access' },
      { key: 'users.roles', label: 'Assign Roles', desc: 'Delegate role permissions to staff members' },
      { key: 'staff.manage', label: 'Manage Staff Profiles', desc: 'Full employment profile records editing' },
    ],
  },
  {
    groupName: 'Clinical & OPD Pipeline',
    description: 'Patient admissions, triage vitals, consultation charts, and discharge summaries',
    permissions: [
      { key: 'PATIENT_VIEW', label: 'View Patients', desc: 'Access patient list and search demographics' },
      { key: 'PATIENT_CREATE', label: 'Register Patients', desc: 'Admit new patients and generate intake tokens' },
      { key: 'QUEUE_VIEW', label: 'View Queue', desc: 'Track department queues and waiting status' },
      { key: 'TRIAGE_CREATE', label: 'Nurse Triage', desc: 'Record vitals, allergies, and nursing flags' },
      { key: 'CONSULTATION_VIEW', label: 'View Consultations', desc: 'Read clinical consultation case notes' },
      { key: 'CONSULTATION_EDIT', label: 'Conduct Consultations', desc: 'Write chief complaints and diagnosis notes' },
      { key: 'PRESCRIPTION_CREATE', label: 'Write Prescriptions', desc: 'Create digital RX orders with dosage and instructions' },
      { key: 'LAB_ORDER_CREATE', label: 'Order Diagnostics', desc: 'Requisition lab panels and diagnostic scans' },
      { key: 'DISCHARGE_CREATE', label: 'Discharge Patient', desc: 'Finalize discharge summaries and home advice' },
    ],
  },
  {
    groupName: 'Service Catalogue & Versioned Pricing',
    description: 'Hospital service definitions, consultation tariffs, and price version publications',
    permissions: [
      { key: 'services.view', label: 'View Service Catalogue', desc: 'Inspect available procedures, tests, and fees' },
      { key: 'services.manage', label: 'Manage Services', desc: 'Create, modify, and retire billable hospital services' },
      { key: 'pricing.view', label: 'View Price Lists', desc: 'Inspect current published rates and tariffs' },
      { key: 'pricing.change', label: 'Draft Price Changes', desc: 'Create scheduled price versions and adjustments' },
      { key: 'pricing.publish', label: 'Publish Effective Prices', desc: 'Authorized publication of new rate revisions' },
    ],
  },
  {
    groupName: 'Pharmacy & Diagnostic Lab',
    description: 'Dispensary fulfillment and clinical specimen diagnostic reporting',
    permissions: [
      { key: 'PHARMACY_VIEW', label: 'View Pharmacy Queue', desc: 'Access pending doctor prescription orders' },
      { key: 'PHARMACY_PROCESS', label: 'Dispense Medications', desc: 'Verify and mark prescriptions as dispensed' },
      { key: 'LAB_VIEW', label: 'View Lab Worklist', desc: 'Track sample collection and requisition list' },
      { key: 'LAB_RESULT_CREATE', label: 'Publish Lab Reports', desc: 'Enter diagnostic parameter test findings' },
    ],
  },
  {
    groupName: 'Governance, Auditing & Settings',
    description: 'System-wide configuration, medicolegal audit trail, and hospital setup',
    permissions: [
      { key: 'departments.manage', label: 'Manage Departments', desc: 'Configure hospital clinical wings and OPD rooms' },
      { key: 'doctors.manage', label: 'Manage Doctor Profiles', desc: 'Configure doctor consult slots and fees' },
      { key: 'roles.manage', label: 'Manage Roles & RBAC', desc: 'Create custom roles and modify permission matrix' },
      { key: 'audit.read', label: 'View Audit Logs', desc: 'Inspect searchable medicolegal administrative records' },
      { key: 'login_history.view', label: 'View Login History', desc: 'Monitor authentication events and lockout alerts' },
      { key: 'reports.view', label: 'Access Reports', desc: 'Generate staff, service, and revenue analytics' },
      { key: 'settings.manage', label: 'System Settings', desc: 'Manage hospital profile, currency, and timeouts' },
    ],
  },
];

export const RolesPermissionsView: React.FC = () => {
  const { roles, updateRolePermissions, createCustomRole } = useAdmin();
  const { users, currentUser } = useAuth();

  const currentHospId = currentUser?.hospitalId || 'HOSP-001';
  const tenantUsers = users.filter((u) => {
    if (u.role === 'Super Admin') return false;
    return u.hospitalId ? u.hospitalId === currentHospId : currentHospId === 'HOSP-001';
  });

  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || 'role-1');
  const [isSavedNotice, setIsSavedNotice] = useState(false);
  const [isNewRoleModalOpen, setIsNewRoleModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDisplayName, setNewRoleDisplayName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  const selectedRole = roles.find((r) => r.id === selectedRoleId) || roles[0];

  const handleTogglePermission = (permKey: string) => {
    if (!selectedRole || selectedRole.isSystemRole && selectedRole.name === 'Super Admin') {
      return; // Super Admin has wildcard full access
    }

    const currentPerms = selectedRole.permissions || [];
    let updated: string[];

    if (currentPerms.includes(permKey)) {
      updated = currentPerms.filter((p) => p !== permKey);
    } else {
      updated = [...currentPerms, permKey];
    }

    updateRolePermissions(selectedRole.id, updated);
    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 2000);
  };

  const handleSelectAllInGroup = (groupPerms: { key: string }[]) => {
    if (!selectedRole || (selectedRole.isSystemRole && selectedRole.name === 'Super Admin')) return;

    const currentPerms = new Set(selectedRole.permissions || []);
    const allInGroup = groupPerms.every((p) => currentPerms.has(p.key));

    if (allInGroup) {
      groupPerms.forEach((p) => currentPerms.delete(p.key));
    } else {
      groupPerms.forEach((p) => currentPerms.add(p.key));
    }

    updateRolePermissions(selectedRole.id, Array.from(currentPerms));
    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 2000);
  };

  const handleCreateRoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim() || !newRoleDisplayName.trim()) return;

    const created = createCustomRole({
      name: newRoleName.trim(),
      displayName: newRoleDisplayName.trim(),
      description: newRoleDesc.trim() || 'Custom hospital operational role',
      isSystemRole: false,
      isActive: true,
      permissions: ['PATIENT_VIEW', 'services.view'],
    });

    setSelectedRoleId(created.id);
    setIsNewRoleModalOpen(false);
    setNewRoleName('');
    setNewRoleDisplayName('');
    setNewRoleDesc('');
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-600" />
            <span>Role-Based Access Control (RBAC) & Permission Matrix</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Enforce granular operational permissions in backend authorization middleware and UI navigation (Phase 1 Specification · Section 6).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSavedNotice && (
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-3 py-1 rounded flex items-center gap-1.5 animate-fadeIn">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Permission Matrix Updated</span>
            </span>
          )}
          <button
            onClick={() => setIsNewRoleModalOpen(true)}
            className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors shadow-xs flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Create Custom Role</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Roles List Sidebar */}
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Hospital Roles</span>
            <span className="text-[10px] font-bold text-slate-400 font-mono">{roles.length} Roles</span>
          </div>

          <div className="space-y-1.5">
            {roles.map((r) => {
              const isSelected = selectedRole?.id === r.id;
              const assignedUserCount = tenantUsers.filter((u) => u.role === r.name).length;

              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`w-full text-left p-2.5 rounded transition-all border flex items-center justify-between text-xs ${
                    isSelected
                      ? 'bg-blue-50 border-blue-500 text-blue-900 font-bold ring-1 ring-blue-300 shadow-2xs'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      {r.name === 'Super Admin' || r.name === 'Admin' || r.name === 'Business Manager' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate">{r.displayName}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 font-normal mt-0.5 font-mono">
                      {r.name}
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-bold bg-slate-100 text-slate-600">
                      {assignedUserCount} users
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-500">
            <strong>Default Deny Principle:</strong> A user has zero operational access unless explicitly granted in their active role assignment.
          </div>
        </div>

        {/* Selected Role Permission Matrix */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-6">
          {selectedRole ? (
            <>
              {/* Role Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{selectedRole.displayName}</h2>
                    {selectedRole.isSystemRole ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        Protected System Role
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                        Custom User Role
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{selectedRole.description}</p>
                </div>

                {selectedRole.name === 'Super Admin' && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded font-medium flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Wildcard (*) Full Access granted by design</span>
                  </div>
                )}
              </div>

              {/* Grouped Permissions Matrix */}
              <div className="space-y-6">
                {PERMISSION_GROUPS.map((grp) => {
                  const currentPerms = new Set(selectedRole.permissions || []);
                  const isSuper = selectedRole.name === 'Super Admin' || currentPerms.has('*');
                  const countActive = grp.permissions.filter((p) => isSuper || currentPerms.has(p.key)).length;

                  return (
                    <div key={grp.groupName} className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-xs text-slate-800 flex items-center gap-2">
                            <span>{grp.groupName}</span>
                            <span className="text-[10px] font-normal text-slate-500">
                              ({countActive} of {grp.permissions.length} granted)
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{grp.description}</div>
                        </div>

                        {!isSuper && (
                          <button
                            type="button"
                            onClick={() => handleSelectAllInGroup(grp.permissions)}
                            className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            {countActive === grp.permissions.length ? 'Revoke All' : 'Grant All'}
                          </button>
                        )}
                      </div>

                      <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-white">
                        {grp.permissions.map((p) => {
                          const isChecked = isSuper || currentPerms.has(p.key);

                          return (
                            <label
                              key={p.key}
                              className={`flex items-start gap-3 p-2.5 rounded border text-xs cursor-pointer transition-colors ${
                                isChecked
                                  ? 'bg-blue-50/50 border-blue-200 text-slate-900'
                                  : 'bg-slate-50/40 border-slate-200 text-slate-600 hover:bg-slate-50'
                              } ${isSuper ? 'cursor-default opacity-85' : ''}`}
                            >
                              <input
                                type="checkbox"
                                disabled={isSuper}
                                checked={isChecked}
                                onChange={() => handleTogglePermission(p.key)}
                                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 shrink-0"
                              />
                              <div>
                                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                                  <span>{p.label}</span>
                                  <span className="text-[10px] text-slate-400 font-mono font-normal">
                                    ({p.key})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                  {p.desc}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-slate-500 text-xs">
              Select a role from the left menu to inspect and configure its permission matrix.
            </div>
          )}
        </div>
      </div>

      {/* Create Custom Role Modal */}
      {isNewRoleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 border border-slate-300">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-600" />
              <span>Create New Hospital Role</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Configure a custom access level for specialized hospital staff (e.g. Triage Coordinator, Billing Supervisor).
            </p>

            <form onSubmit={handleCreateRoleSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Display Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Billing Supervisor"
                  value={newRoleDisplayName}
                  onChange={(e) => {
                    setNewRoleDisplayName(e.target.value);
                    if (!newRoleName) {
                      setNewRoleName(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '_'));
                    }
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  System Role Identifier *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. billing_supervisor"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value.toLowerCase())}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600 font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Role Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Briefly state clinical or administrative responsibilities..."
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 mt-4">
                <button
                  type="button"
                  onClick={() => setIsNewRoleModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs"
                >
                  Create Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
