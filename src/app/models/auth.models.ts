export type UserRole = 'ADMIN' | 'PROJECT_MANAGER';

export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  department: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  role: string;
  password: string;
  department?: string;
}

export interface BackendLoginRequest {
  email: string;
  motDePasse: string;
}

export interface BackendRegisterRequest {
  nomComplet: string;
  email: string;
  role: string;
  motDePasse: string;
  confirmationMotDePasse: string;
}

export interface BackendLoginResponse {
  success: boolean;
  message: string;
  role: string;
  nomComplet: string;
  accessToken: string;
  tokenType?: string;
}

export interface BackendRegisterResponse {
  success: boolean;
  message: string;
  role: string;
  nomComplet: string;
  email: string;
}

export interface AuthSession {
  token: string;
  refreshToken?: string;
  user: AuthUser;
}

export interface UserListItem extends AuthUser {
  lastLogin: string;
}

export interface AdminBackendUserDto {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  actif?: boolean;
  statut?: string;
  departement?: string | null;
  department?: string | null;
  lastLogin?: string | null;
  lastLoginAt?: string | null;
  lastConnection?: string | null;
  lastConnectionAt?: string | null;
  lastConnexion?: string | null;
  lastConnexionAt?: string | null;
  derniereConnexion?: string | null;
  dateDerniereConnexion?: string | null;
  dateDerniereCnx?: string | null;
  [key: string]: unknown;
}

export interface AdminCreateUserRequest {
  nom: string;
  prenom: string;
  email: string;
  role: string;
  statut: string;
  departement?: string;
  motDePasse: string;
  confirmationMotDePasse: string;
}

export interface AdminUpdateUserRequest {
  nom: string;
  prenom: string;
  email: string;
  role: string;
  statut: string;
  departement?: string;
  motDePasse?: string;
  confirmationMotDePasse?: string;
}

export interface AdminUserActionResponse {
  success: boolean;
  message: string;
  utilisateur?: AdminBackendUserDto;
}

export interface UserFormData {
  fullName: string;
  email: string;
  role: string;
  status: UserStatus;
  department: string;
  password?: string;
}

export interface UserFilters {
  search: string;
  role: string;
  status: UserStatus | 'ALL';
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetPayload {
  token: string;
  motDePasse: string;
}

export interface PasswordResetRequestResponse {
  message: string;
  token?: string;
}

export interface PasswordResetResponse {
  success?: boolean;
  message: string;
}
