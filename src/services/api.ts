/**
 * MediFlow EMR - PHP + MySQL Backend API Client
 * Compatible with Hostinger Shared Hosting
 */

// Dynamically determine API endpoint:
// 1. VITE_API_URL if configured in .env
// 2. If deployed to a custom production host (not localhost or AI Studio preview), use same-origin /api
// 3. Otherwise return '' for clean standalone local browser persistence
export const API_BASE_URL = (() => {
  if (import.meta.env.VITE_API_URL && import.meta.env.VITE_API_URL.trim() !== '') {
    return import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    const origin = window.location.origin;
    const isLocalOrPreview =
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('.run.app') ||
      origin.includes('googleusercontent') ||
      origin.includes('aistudio');
    if (!isLocalOrPreview) {
      return `${origin}/api`;
    }
  }
  return '';
})();

interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  error?: string;
  code?: string;
  data?: T;
  [key: string]: any;
}

// Keep sensitive session credentials strictly in memory (never in localStorage/sessionStorage)
let inMemorySessionToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let onSessionUnauthorizedCallback: ((reason?: string) => void) | null = null;

export function setApiSessionCredentials(token: string | null, csrfToken: string | null) {
  inMemorySessionToken = token;
  inMemoryCsrfToken = csrfToken;
}

export function clearApiSessionCredentials() {
  inMemorySessionToken = null;
  inMemoryCsrfToken = null;
}

export function hasApiSessionToken(): boolean {
  return Boolean(inMemorySessionToken);
}

export function setOnSessionUnauthorized(callback: ((reason?: string) => void) | null) {
  onSessionUnauthorizedCallback = callback;
}

async function request<T = any>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  if (!API_BASE_URL) {
    return {
      success: false,
      error: 'Standalone local mode (no backend database configured).',
    };
  }

  const url = `${API_BASE_URL}/${endpoint.replace(/^\//, '')}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (inMemorySessionToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  }
  if (inMemoryCsrfToken && !headers['X-CSRF-Token']) {
    headers['X-CSRF-Token'] = inMemoryCsrfToken;
  }

  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      if (
        res.status === 401 &&
        inMemorySessionToken &&
        ['SESSION_REVOKED', 'SESSION_EXPIRED', 'SESSION_INVALID', 'UNAUTHORIZED'].includes(json?.code)
      ) {
        clearApiSessionCredentials();
        if (onSessionUnauthorizedCallback) {
          onSessionUnauthorizedCallback(json?.error || 'Session expired or terminated.');
        }
      }
      return json;
    } catch {
      console.warn(`[API] Non-JSON response from PHP backend at ${url}:`, text.slice(0, 300));
      return {
        success: false,
        error: res.ok
          ? `Invalid response from backend: ${text.slice(0, 150)}`
          : `HTTP ${res.status} from ${url}: ${text.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)}`,
        raw: text,
        statusCode: res.status,
      };
    }
  } catch (err: any) {
    console.warn(`[API] Network error connecting to PHP backend at ${url}:`, err.message);
    return {
      success: false,
      error: `Could not reach PHP API at ${url}. ${err.message}`,
    };
  }
}

// 1. Healthcheck
export async function checkBackendHealth() {
  return request('health.php');
}

// 2. Authentication
export async function apiLogin(username: string, password: string) {
  return request('auth.php?action=login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function apiGetCurrentSession() {
  return request('auth.php?action=me');
}

export async function apiLogout() {
  return request('sessions.php?action=logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function apiChangePassword(userId: string | number, newPassword: string) {
  return request('auth.php?action=change_password', {
    method: 'POST',
    body: JSON.stringify({ userId, newPassword }),
  });
}

// 2b. Session Management & Login History
export async function apiGetActiveSessions() {
  return request('sessions.php?action=active');
}

export async function apiGetSessionHistory(params: {
  search?: string;
  dateRange?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}) {
  const query = new URLSearchParams({ action: 'history' });
  if (params.search) query.set('search', params.search);
  if (params.dateRange) query.set('dateRange', params.dateRange);
  if (params.startDate) query.set('startDate', params.startDate);
  if (params.endDate) query.set('endDate', params.endDate);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  return request(`sessions.php?${query.toString()}`);
}

export async function apiSessionHeartbeat() {
  return request('sessions.php?action=heartbeat', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function apiRevokeSession(sessionId: string) {
  return request('sessions.php?action=revoke', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });
}

export async function apiRevokeAllSessions(includeCurrent: boolean) {
  return request('sessions.php?action=revoke_all', {
    method: 'POST',
    body: JSON.stringify({ includeCurrent }),
  });
}

// 3. Patients
export async function apiGetPatients() {
  return request('patients.php');
}

export async function apiGetPatient(id: string) {
  return request(`patients.php?id=${encodeURIComponent(id)}`);
}

export async function apiRegisterPatient(patient: any) {
  return request('patients.php', {
    method: 'POST',
    body: JSON.stringify(patient),
  });
}

export async function apiUpdatePatient(id: string, updates: any) {
  return request(`patients.php?id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

// 4. Doctors
export async function apiGetDoctors(hospitalId?: string) {
  const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return request(`doctors.php${qs}`);
}

export async function apiAddDoctor(doctor: any) {
  return request('doctors.php', {
    method: 'POST',
    body: JSON.stringify(doctor),
  });
}

export async function apiUpdateDoctor(doctor: any) {
  return request('doctors.php', {
    method: 'PUT',
    body: JSON.stringify(doctor),
  });
}

// 5. Vitals
export async function apiSaveVitals(patientId: string, vitals: any) {
  return request('vitals.php', {
    method: 'POST',
    body: JSON.stringify({ patientId, vitals }),
  });
}

// 6. Consultations & Doctor Prescription Favorites
export async function apiSaveConsultation(patientId: string, data: any, nextRoute: string) {
  return request('consultation.php', {
    method: 'POST',
    body: JSON.stringify({ patientId, data, nextRoute }),
  });
}

export async function apiGetDoctorRxFavorites(doctorId: string, hospitalId?: string) {
  const query = new URLSearchParams({ action: 'favorites', doctorId });
  if (hospitalId) query.set('hospitalId', hospitalId);
  return request(`consultation.php?${query.toString()}`);
}

export async function apiSaveDoctorRxFavorite(favorite: any) {
  return request('consultation.php?action=save_favorite', {
    method: 'POST',
    body: JSON.stringify(favorite),
  });
}

export async function apiDeleteDoctorRxFavorite(id: string, doctorId?: string) {
  return request('consultation.php?action=delete_favorite', {
    method: 'POST',
    body: JSON.stringify({ id, doctorId }),
  });
}

// 7. Pharmacy
export async function apiGetPharmacyOrders() {
  return request('pharmacy.php');
}

export async function apiFulfillPharmacyOrder(
  patientId: string,
  status = 'Dispensed',
  dispensedBy = 'Pharmacist',
  hospitalId?: string
) {
  return request('pharmacy.php', {
    method: 'PUT',
    body: JSON.stringify({ patientId, status, dispensedBy, hospitalId }),
  });
}

// 8. Laboratory
export async function apiGetLabOrders() {
  return request('lab.php');
}

export async function apiCompleteLabOrder(
  orderId: string,
  results: any[],
  technicianNotes = '',
  technicianName = 'Lab Tech',
  status: 'Sample Collected' | 'Processing' | 'Completed' = 'Completed'
) {
  return request('lab.php', {
    method: 'PUT',
    body: JSON.stringify({
      orderId,
      status,
      results,
      technicianNotes,
      technicianName,
    }),
  });
}

// 9. Staff Users
export async function apiGetUsers() {
  return request('users.php');
}

export async function apiCreateUser(user: any) {
  return request('users.php', {
    method: 'POST',
    body: JSON.stringify(user),
  });
}

export async function apiUpdateUser(userUpdates: {
  id?: string | number;
  username?: string;
  employeeId?: string;
  status?: string;
  password?: string;
  name?: string;
}) {
  return request('users.php', {
    method: 'PUT',
    body: JSON.stringify(userUpdates),
  });
}

export async function apiUpdateUserStatus(userIdentifier: {
  id?: string | number;
  username?: string;
  employeeId?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}) {
  return apiUpdateUser(userIdentifier);
}

// 10. Audit Logs
export async function apiGetAuditLogs() {
  return request('audit.php');
}

export async function apiAddAuditLog(log: any) {
  return request('audit.php', {
    method: 'POST',
    body: JSON.stringify(log),
  });
}

// 11. Hospital Instances & Super Admin Governance (MySQL Source of Truth)
export async function apiGetHospitals() {
  return request('hospitals.php?action=list');
}

export async function apiGetCurrentHospital() {
  return request('hospitals.php?action=current');
}

export async function apiGetSuperAdminAuditLogs() {
  return request('hospitals.php?action=audit_logs');
}

export async function apiProvisionHospital(payload: any) {
  return request('hospitals.php?action=provision', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiUpdateHospitalStatus(
  hospitalId: string,
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
  reason?: string
) {
  return request('hospitals.php?action=status', {
    method: 'PUT',
    body: JSON.stringify({ hospitalId, status, reason }),
  });
}

export async function apiUpdateHospitalDetails(hospitalId: string, updates: any) {
  return request('hospitals.php?action=update', {
    method: 'PUT',
    body: JSON.stringify({ hospitalId, updates }),
  });
}

export async function apiResetHospitalAdminPassword(hospitalId: string, newPassword: string) {
  return request('hospitals.php?action=reset_password', {
    method: 'PUT',
    body: JSON.stringify({ hospitalId, newPassword }),
  });
}

export async function apiDeleteHospital(hospitalId: string) {
  return request(`hospitals.php?id=${encodeURIComponent(hospitalId)}`, {
    method: 'DELETE',
  });
}

// 12. Phase 1 Admin Console & Synchronized Master Data
export async function apiGetAdminDashboardMetrics() {
  return request('admin.php?action=dashboard_metrics');
}

export async function apiGetHospitalSettings(hospitalId?: string) {
  const qs = hospitalId ? `&hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return request(`admin.php?action=get_settings${qs}`);
}

export async function apiSaveHospitalSettings(settings: any, updatedBy = 'Admin', hospitalId?: string) {
  return request('admin.php?action=save_settings', {
    method: 'POST',
    body: JSON.stringify({ settings, updatedBy, hospitalId: hospitalId || settings?.hospitalId }),
  });
}

export async function apiGetLoginEvents(limit = 100) {
  return request(`admin.php?action=get_login_events&limit=${limit}`);
}

export async function apiLogLoginEvent(event: any) {
  return request('admin.php?action=log_event', {
    method: 'POST',
    body: JSON.stringify(event),
  });
}

export async function apiGetDepartments(hospitalId?: string) {
  const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return request(`departments.php${qs}`);
}

export async function apiSeedDefaultDepartments(hospitalId?: string) {
  return request('departments.php?action=seed_defaults', {
    method: 'POST',
    body: JSON.stringify({ hospitalId }),
  });
}

export async function apiCreateDepartment(dept: any) {
  return request('departments.php?action=create', {
    method: 'POST',
    body: JSON.stringify(dept),
  });
}

export async function apiUpdateDepartment(dept: any) {
  return request('departments.php?action=update', {
    method: 'POST',
    body: JSON.stringify(dept),
  });
}

export async function apiGetServices() {
  return request('services.php?action=list');
}

export async function apiCreateService(service: any) {
  return request('services.php?action=create_service', {
    method: 'POST',
    body: JSON.stringify(service),
  });
}

export async function apiGetPriceHistory(serviceId: number | string) {
  return request(`services.php?action=price_history&service_id=${serviceId}`);
}

export async function apiPublishPrice(priceData: any) {
  return request('services.php?action=publish_price', {
    method: 'POST',
    body: JSON.stringify(priceData),
  });
}

// 12b. Dedicated Lab & Diagnostic Tests Catalogue
export async function apiGetLabTestsCatalog(hospitalId?: string, activeOnly = false) {
  const qs = new URLSearchParams();
  if (hospitalId) qs.set('hospitalId', hospitalId);
  if (activeOnly) qs.set('activeOnly', '1');
  const query = qs.toString();
  return request(`lab_tests_catalog.php${query ? `?${query}` : ''}`);
}

export async function apiCreateLabTestCatalog(test: any) {
  return request('lab_tests_catalog.php?action=create', {
    method: 'POST',
    body: JSON.stringify(test),
  });
}

export async function apiUpdateLabTestCatalog(test: any) {
  return request('lab_tests_catalog.php?action=update', {
    method: 'POST',
    body: JSON.stringify(test),
  });
}

export async function apiDeleteLabTestCatalog(idOrCode: { id?: string; testCode?: string; hospitalId?: string }) {
  return request('lab_tests_catalog.php?action=delete', {
    method: 'POST',
    body: JSON.stringify(idOrCode),
  });
}

// 13. Appointments & Synchronized Notifications
export async function apiGetAppointments(hospitalId?: string) {
  const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return request(`appointments.php${qs}`);
}

export async function apiCreateAppointment(appointment: any) {
  return request('appointments.php', {
    method: 'POST',
    body: JSON.stringify(appointment),
  });
}

export async function apiUpdateAppointment(id: string, updates: any) {
  return request(`appointments.php?id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function apiSyncNotifications(hospitalId?: string, role?: string) {
  const query = new URLSearchParams();
  if (hospitalId) query.set('hospitalId', hospitalId);
  if (role) query.set('role', role);
  const qs = query.toString();
  return request(`notifications.php${qs ? `?${qs}` : ''}`);
}

// 14. Pharmacy Inventory CSV Sync & Import Logs
export async function apiGetPharmacyInventory(hospitalId?: string) {
  const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return request(`pharmacy_inventory.php${qs}`);
}

export async function apiSyncPharmacyInventory(payload: {
  hospitalId?: string;
  uploadedBy: string;
  filename: string;
  snapshotDate: string;
  syncMode?: 'snapshot' | 'merge' | 'add';
  totalRecords: number;
  validRecords: number;
  warningRecords: number;
  rows: any[];
}) {
  return request('pharmacy_inventory.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiCreateNotification(notification: any) {
  return request('notifications.php', {
    method: 'POST',
    body: JSON.stringify(notification),
  });
}

export async function apiMarkNotificationRead(id: string) {
  return request('notifications.php?action=mark_read', {
    method: 'POST',
    body: JSON.stringify({ id }),
  });
}

export async function apiMarkAllNotificationsRead(hospitalId?: string) {
  return request('notifications.php?action=mark_all_read', {
    method: 'POST',
    body: JSON.stringify({ hospitalId }),
  });
}
