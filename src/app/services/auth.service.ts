import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, mergeMap, of, tap, throwError } from 'rxjs';

import { AUTH_API_ENDPOINTS } from '../core/api.config';
import { departmentForRole, normalizeUserRole } from '../core/business-conventions';
import {
  AuthSession,
  AuthUser,
  BackendLoginRequest,
  BackendLoginResponse,
  BackendRegisterRequest,
  BackendRegisterResponse,
  LoginRequest,
  PasswordResetPayload,
  PasswordResetRequestResponse,
  PasswordResetResponse,
  PasswordResetRequest,
  RegisterRequest
  ,UserRole
} from '../models/auth.models';

const SESSION_STORAGE_KEY = 'uib-auth-session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly http = inject(HttpClient);
  private readonly sessionState = signal<AuthSession | null>(this.readSession());

  readonly session = computed(() => this.sessionState());
  readonly user = computed<AuthUser | null>(() => this.sessionState()?.user ?? null);
  readonly token = computed<string | null>(() => this.sessionState()?.token ?? null);

  loginResponse(credentials: LoginRequest): Observable<BackendLoginResponse> {
    const payload: BackendLoginRequest = {
      email: credentials.email,
      motDePasse: credentials.password
    };

    return this.http.post<BackendLoginResponse>(AUTH_API_ENDPOINTS.login, payload).pipe(
      catchError((error) => this.handleHttpError(error, 'Connexion impossible.'))
    );
  }

  login(credentials: LoginRequest): Observable<AuthSession> {
    return this.loginResponse(credentials).pipe(
      mergeMap((response) => {
        if (!response.success || !response.accessToken) {
          return throwError(() => new Error(response.message || 'Aucun compte trouve avec cet email.'));
        }

        return of(this.mapLoginResponseToSession(response, credentials.email));
      }),
      tap((session) => this.writeSession(session)),
      catchError((error) => this.handleHttpError(error, 'Connexion impossible.'))
    );
  }

  register(payload: RegisterRequest): Observable<BackendRegisterResponse> {
    const request: BackendRegisterRequest = {
      nomComplet: payload.fullName,
      email: payload.email,
      role: payload.role,
      motDePasse: payload.password,
      confirmationMotDePasse: payload.password
    };

    return this.http.post<BackendRegisterResponse>(AUTH_API_ENDPOINTS.register, request).pipe(
      map((response) => {
        if (!response.success) {
          throw new Error(response.message || 'Inscription impossible.');
        }

        return response;
      }),
      catchError((error) => this.handleHttpError(error, 'Inscription impossible.'))
    );
  }

  logout(): void {
    this.sessionState.set(null);

    if (this.browser) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  requestPasswordReset(payload: PasswordResetRequest): Observable<PasswordResetRequestResponse> {
    return this.http.post<PasswordResetRequestResponse>(AUTH_API_ENDPOINTS.forgotPassword, payload).pipe(
      catchError((error) =>
        this.handleHttpError(error, 'La demande de reinitialisation a echoue.')
      )
    );
  }

  resetPasswordResponse(payload: PasswordResetPayload): Observable<PasswordResetResponse> {
    return this.http.post<PasswordResetResponse>(AUTH_API_ENDPOINTS.resetPassword, payload).pipe(
      catchError((error) =>
        this.handleHttpError(error, 'La reinitialisation du mot de passe a echoue.')
      )
    );
  }

  resetPassword(payload: PasswordResetPayload): Observable<PasswordResetResponse> {
    return this.resetPasswordResponse(payload).pipe(
      mergeMap((response) => {
        if (response.success === false) {
          return throwError(() => new Error(response.message || 'La reinitialisation du mot de passe a echoue.'));
        }

        return of(response);
      })
    );
  }

  currentUser(): AuthUser | null {
    return this.user();
  }

  isAuthenticated(): boolean {
    return !!this.sessionState()?.token;
  }

  hasRole(role: UserRole): boolean {
    return this.sessionState()?.user.role === role;
  }

  redirectPathForCurrentUser(): string {
    if (this.isAuthenticated()) {
      return '/dashboard';
    }

    return '/login';
  }

  establishSessionFromLoginResponse(response: BackendLoginResponse, email: string): void {
    const session = this.mapLoginResponseToSession(response, email);
    this.writeSession(session);
  }

  private readSession(): AuthSession | null {
    if (!this.browser) {
      return null;
    }

    const raw = localStorage.getItem(SESSION_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as AuthSession;
    } catch {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
  }

  private writeSession(session: AuthSession): void {
    this.sessionState.set(session);

    if (this.browser) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  }

  private mapLoginResponseToSession(response: BackendLoginResponse, email: string): AuthSession {
    const role = normalizeUserRole(response.role);

    return {
      token: response.accessToken,
      user: {
        id: 0,
        fullName: response.nomComplet,
        email,
        role,
        status: 'ACTIVE',
        department: departmentForRole(role)
      }
    };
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
