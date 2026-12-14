import React, { useEffect } from 'react';
import { AuthProvider, useAuth } from './store/authContext';
import { EMRProvider, useEMR } from './store/emrContext';
import { AdminProvider } from './store/adminContext';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { LoginView } from './components/auth/LoginView';
import { AccessDeniedView } from './components/auth/AccessDeniedView';
import { SessionWarningModal } from './components/auth/SessionWarningModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { UserManagementView } from './components/admin/UserManagementView';
import { AdminManagementView } from './components/admin/AdminManagementView';
import { RolesPermissionsView } from './components/admin/RolesPermissionsView';
import { DepartmentsView } from './components/admin/DepartmentsView';
import { DoctorsManagementView } from './components/admin/DoctorsManagementView';
import { ServiceCatalogueView } from './components/admin/ServiceCatalogueView';
import { LabTestsCatalogueView } from './components/admin/LabTestsCatalogueView';
import { PricingManagementView } from './components/admin/PricingManagementView';
import { PharmacyStockImportView } from './components/admin/PharmacyStockImportView';
import { LoginHistoryView } from './components/admin/LoginHistoryView';
import { SystemSettingsView } from './components/admin/SystemSettingsView';
import { FrontDeskView } from './components/frontdesk/FrontDeskView';
import { DueAppointmentAlertDock } from './components/frontdesk/DueAppointmentAlertDock';
import { NurseView } from './components/nurse/NurseView';
import { DoctorView } from './components/doctor/DoctorView';
import { PharmacyView } from './components/pharmacy/PharmacyView';
import { LaboratoryView } from './components/laboratory/LaboratoryView';
import { PatientPipelineView } from './components/workflow/PatientPipelineView';
import { ReportsView } from './components/reports/ReportsView';
import { AuditLogView } from './components/audit/AuditLogView';
import { DemoJourneyModal } from './components/workflow/DemoJourneyModal';
import { SuperAdminProvider } from './store/superAdminContext';
import { SuperAdminLayout } from './components/superadmin/SuperAdminLayout';
import { SuperAdminDashboard } from './components/superadmin/SuperAdminDashboard';
import { PrintableDocument } from './components/print/PrintableDocument';

const AppContent: React.FC = () => {
  const {
    currentUser,
    effectiveRole,
    currentRoute,
    canAccessRoute,
    navigate,
  } = useAuth();

  const { setCurrentRole } = useEMR();

  // Sync effective role to EMR context
  useEffect(() => {
    if (effectiveRole) {
      setCurrentRole(effectiveRole);
    }
  }, [effectiveRole, setCurrentRole]);

  // If unauthenticated or explicit login route, show Login Screen
  if (!currentUser || currentRoute === '/login') {
    return <LoginView />;
  }

  // SCOPED ACCESS: If Super Admin, render dedicated SuperAdminLayout (Zero PHI, Instance governance only)
  if (currentUser.role === 'Super Admin' || currentRoute.startsWith('/super-admin')) {
    return (
      <SuperAdminLayout>
        <SuperAdminDashboard />
      </SuperAdminLayout>
    );
  }

  // Check route access authorization
  const accessCheck = canAccessRoute(currentRoute);

  const renderCurrentView = () => {
    if (!accessCheck.allowed) {
      return (
        <AccessDeniedView
          reason={accessCheck.reason}
          requiredRole={accessCheck.requiredRole}
        />
      );
    }

    // Role-based route resolution (Phase 1 Admin screens)
    if (currentRoute === '/admin/dashboard') {
      return <AdminDashboard />;
    }
    if (currentRoute === '/admin/users') {
      return <UserManagementView />;
    }
    if (currentRoute === '/admin/staff') {
      return <AdminManagementView />;
    }
    if (currentRoute === '/admin/roles') {
      return <RolesPermissionsView />;
    }
    if (currentRoute === '/admin/departments') {
      return <DepartmentsView />;
    }
    if (currentRoute === '/admin/doctors') {
      return <DoctorsManagementView />;
    }
    if (currentRoute === '/admin/services') {
      return <ServiceCatalogueView />;
    }
    if (currentRoute === '/admin/lab-tests') {
      return <LabTestsCatalogueView />;
    }
    if (currentRoute === '/admin/pricing') {
      return <PricingManagementView />;
    }
    if (currentRoute === '/admin/pharmacy-stock') {
      return <PharmacyStockImportView />;
    }
    if (currentRoute === '/admin/login-events') {
      return <LoginHistoryView />;
    }
    if (currentRoute === '/admin/reports') {
      return <ReportsView />;
    }
    if (currentRoute === '/admin/audit' || currentRoute.startsWith('/admin/audit/')) {
      return <AuditLogView />;
    }
    if (currentRoute === '/admin/settings') {
      return <SystemSettingsView />;
    }

    // Clinical OPD Routes
    if (currentRoute === '/front-desk/dashboard') {
      return <FrontDeskView initialTab="register" />;
    }
    if (currentRoute === '/front-desk/register') {
      return <FrontDeskView initialTab="register" />;
    }
    if (currentRoute === '/front-desk/queue') {
      return <FrontDeskView initialTab="queue" />;
    }
    if (currentRoute === '/front-desk/appointments') {
      return <FrontDeskView initialTab="appointments" />;
    }

    if (currentRoute === '/nurse/dashboard' || currentRoute === '/nurse/triage') {
      return <NurseView />;
    }

    if (currentRoute === '/doctor/dashboard' || currentRoute === '/doctor/consultation') {
      return <DoctorView />;
    }

    if (currentRoute === '/pharmacy/dashboard' || currentRoute === '/pharmacy/orders') {
      return <PharmacyView />;
    }

    if (currentRoute === '/laboratory/dashboard' || currentRoute === '/laboratory/worklist') {
      return <LaboratoryView />;
    }

    if (currentRoute === '/workflow') {
      return <PatientPipelineView />;
    }

    // Default route fallbacks according to effective role
    if (effectiveRole === 'Admin' || effectiveRole === 'Business Manager') return <AdminDashboard />;
    if (effectiveRole === 'Front Desk') return <FrontDeskView />;
    if (effectiveRole === 'Nurse') return <NurseView />;
    if (effectiveRole === 'Doctor') return <DoctorView />;
    if (effectiveRole === 'Pharmacy') return <PharmacyView />;
    if (effectiveRole === 'Laboratory') return <LaboratoryView />;

    return <AdminDashboard />;
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900">
      <Header />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto bg-slate-50/70">
          <DueAppointmentAlertDock />
          {renderCurrentView()}
        </main>
      </div>

      {/* Global Interactive Overlays */}
      <DemoJourneyModal />
      <PrintableDocument />
      <SessionWarningModal />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <EMRProvider>
        <AdminProvider>
          <SuperAdminProvider>
            <AppContent />
          </SuperAdminProvider>
        </AdminProvider>
      </EMRProvider>
    </AuthProvider>
  );
}
