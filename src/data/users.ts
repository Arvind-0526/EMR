import { AppUser, ROLE_PERMISSIONS } from '../types/auth';

export const INITIAL_USERS: AppUser[] = [
  {
    id: 'USR-GLOBAL-SUPER',
    name: 'Global Platform Super Admin',
    username: 'superadmin',
    email: 'superadmin@nexerawe.com',
    password: 'superadmin123',
    role: 'Super Admin',
    department: 'Global Platform Governance',
    employeeId: 'USR-SUPER-001',
    status: 'ACTIVE',
    phone: '+1 800 555 0199',
    permissions: ROLE_PERMISSIONS['Super Admin'],
    createdAt: '2026-01-01',
    lastLogin: '',
  },
];
