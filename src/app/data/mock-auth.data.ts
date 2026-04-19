import { UserListItem } from '../models/auth.models';

export const INITIAL_USERS: UserListItem[] = [
  {
    id: 1,
    fullName: 'Nadia Ben Salem',
    email: 'admin@uib.tn',
    role: 'ADMIN',
    status: 'ACTIVE',
    department: 'Direction Donnees & Projets',
    lastLogin: '2026-03-17 08:15'
  },
  {
    id: 2,
    fullName: 'Ahmed Trabelsi',
    email: 'chef.projet@uib.tn',
    role: 'PROJECT_MANAGER',
    status: 'ACTIVE',
    department: 'Pilotage des Projets',
    lastLogin: '2026-03-16 17:40'
  },
  {
    id: 3,
    fullName: 'Meriem Gharbi',
    email: 'meriem.gharbi@uib.tn',
    role: 'PROJECT_MANAGER',
    status: 'INACTIVE',
    department: 'Transformation Digitale',
    lastLogin: '2026-03-11 11:20'
  }
];

export const MOCK_CREDENTIALS: Record<string, string> = {
  'admin@uib.tn': 'Admin@123',
  'chef.projet@uib.tn': 'Chef@123'
};
