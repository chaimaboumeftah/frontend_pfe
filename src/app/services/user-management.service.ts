import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, tap, throwError } from 'rxjs';

import { ADMIN_USERS_API_ENDPOINTS } from '../core/api.config';
import {
  departmentForRole,
  mapUserStatusForRequest,
  normalizeUserRole,
  normalizeUserStatus,
} from '../core/business-conventions';
import {
  AdminBackendUserDto,
  AdminCreateUserRequest,
  AdminUserActionResponse,
  AdminUpdateUserRequest,
  UserFilters,
  UserFormData,
  UserListItem
} from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class UserManagementService {
  private readonly http = inject(HttpClient);
  private readonly usersState = signal<UserListItem[]>([]);

  readonly users = computed(() => this.usersState());

  listUsers(filters?: Partial<UserFilters>): Observable<UserListItem[]> {
    return this.fetchUsers().pipe(
      map((users) => this.applyFilters(users, filters))
    );
  }

  refreshUsers(): Observable<UserListItem[]> {
    return this.fetchUsers();
  }

  createUser(data: UserFormData): Observable<UserListItem> {
    const payload = this.mapCreateRequest(data);

    return this.http.post<AdminUserActionResponse>(ADMIN_USERS_API_ENDPOINTS.create, payload).pipe(
      map((response) => {
        if (!response.success || !response.utilisateur) {
          throw new Error(response.message || 'Creation utilisateur impossible.');
        }

        return this.mapBackendUser(response.utilisateur, data.department);
      }),
      tap((createdUser) => {
        this.usersState.update((users) => [createdUser, ...users]);
      }),
      catchError((error) => this.handleHttpError(error, 'Creation utilisateur impossible.'))
    );
  }

  updateUser(id: number, _data: UserFormData): Observable<UserListItem> {
    const payload = this.mapUpdateRequest(_data);

    return this.http.put<AdminUserActionResponse>(ADMIN_USERS_API_ENDPOINTS.update(id), payload).pipe(
      map((response) => {
        if (!response.success || !response.utilisateur) {
          throw new Error(response.message || 'Modification utilisateur impossible.');
        }

        return this.mapBackendUser(response.utilisateur, _data.department);
      }),
      tap((updatedUser) => {
        this.usersState.update((users) => users.map((user) => (user.id === id ? updatedUser : user)));
      }),
      catchError((error) => this.handleHttpError(error, 'Modification utilisateur impossible.'))
    );
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<AdminUserActionResponse>(ADMIN_USERS_API_ENDPOINTS.delete(id)).pipe(
      map((response) => {
        if (!response.success) {
          throw new Error(response.message || 'Suppression utilisateur impossible.');
        }

        return void 0;
      }),
      tap(() => {
        this.usersState.update((users) => users.filter((user) => user.id !== id));
      }),
      catchError((error) => this.handleHttpError(error, 'Suppression utilisateur impossible.'))
    );
  }

  findByEmail(email: string): UserListItem | undefined {
    return this.usersState().find((user) => user.email.toLowerCase() === email.toLowerCase());
  }

  private fetchUsers(): Observable<UserListItem[]> {
    return this.http.get<AdminBackendUserDto[]>(ADMIN_USERS_API_ENDPOINTS.list).pipe(
      map((users) => users.map((user) => this.mapBackendUser(user))),
      tap((users) => this.usersState.set(users)),
      catchError((error) => this.handleHttpError(error, 'Chargement des utilisateurs impossible.'))
    );
  }

  private applyFilters(users: UserListItem[], filters?: Partial<UserFilters>): UserListItem[] {
    const search = filters?.search?.trim().toLowerCase() ?? '';
    const role = filters?.role?.trim().toLowerCase() ?? '';
    const status = filters?.status ?? 'ALL';

    return users.filter((user) => {
      const matchesSearch =
        !search ||
        user.fullName.toLowerCase().includes(search) ||
        user.email.toLowerCase().includes(search) ||
        user.department.toLowerCase().includes(search);

      const roleSearchSource =
        normalizeUserRole(user.role) === 'ADMIN'
          ? 'admin administrateur administration'
          : 'project_manager chef de projet pilotage';
      const matchesRole = !role || role === 'all' || roleSearchSource.includes(role);
      const matchesStatus = status === 'ALL' || user.status === status;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }

  private mapBackendUser(user: AdminBackendUserDto, fallbackDepartment?: string): UserListItem {
    const firstName = user.prenom?.trim() ?? '';
    const lastName = user.nom?.trim() ?? '';
    const fullName = `${firstName} ${lastName}`.trim() || user.email;
    const role = normalizeUserRole(user.role);
    const department =
      user.departement?.trim() ||
      user.department?.trim() ||
      fallbackDepartment?.trim() ||
      departmentForRole(role);

    return {
      id: user.id,
      fullName,
      email: user.email,
      role,
      status: normalizeUserStatus(user.statut ?? user.actif),
      department,
      lastLogin: this.resolveLastLogin(user)
    };
  }

  private mapCreateRequest(data: UserFormData): AdminCreateUserRequest {
    const nameParts = data.fullName.trim().split(/\s+/).filter(Boolean);
    const prenom = nameParts.shift() ?? '';
    const nom = nameParts.join(' ') || prenom;
    const password = data.password?.trim() ?? '';

    return {
      nom,
      prenom,
      email: data.email.trim(),
      role: data.role,
      statut: mapUserStatusForRequest(data.status),
      departement: data.department.trim(),
      motDePasse: password,
      confirmationMotDePasse: password
    };
  }

  private mapUpdateRequest(data: UserFormData): AdminUpdateUserRequest {
    const nameParts = data.fullName.trim().split(/\s+/).filter(Boolean);
    const prenom = nameParts.shift() ?? '';
    const nom = nameParts.join(' ') || prenom;
    const password = data.password?.trim() ?? '';

    return {
      nom,
      prenom,
      email: data.email.trim(),
      role: data.role,
      statut: mapUserStatusForRequest(data.status),
      departement: data.department.trim(),
      ...(password
        ? {
            motDePasse: password,
            confirmationMotDePasse: password
          }
        : {})
    };
  }

  private resolveLastLogin(user: AdminBackendUserDto): string {
    const rawValue = [
      user.lastLogin,
      user.lastLoginAt,
      user.lastConnection,
      user.lastConnectionAt,
      user.lastConnexion,
      user.lastConnexionAt,
      user.derniereConnexion,
      user.dateDerniereConnexion,
      user.dateDerniereCnx
    ].find((value) => typeof value === 'string' && value.trim());

    if (!rawValue || typeof rawValue !== 'string') {
      return 'Non disponible';
    }

    const parsed = new Date(rawValue);
    if (Number.isNaN(parsed.getTime())) {
      return rawValue;
    }

    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(parsed);
  }

  private handleHttpError(error: unknown, fallbackMessage: string): Observable<never> {
    if (error instanceof HttpErrorResponse) {
      const apiMessage =
        typeof error.error === 'string'
          ? error.error
          : error.error?.message ?? error.error?.error ?? fallbackMessage;

      return throwError(() => new Error(apiMessage));
    }

    if (error instanceof Error) {
      return throwError(() => new Error(error.message || fallbackMessage));
    }

    return throwError(() => new Error(fallbackMessage));
  }
}
