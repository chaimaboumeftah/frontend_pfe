import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of, throwError } from 'rxjs';

import { ADMIN_COMMITTEES_API_ENDPOINTS } from '../core/api.config';

export interface CommitteeSettings {
  id: number;
  coproFrequency: number;
  copilFrequency: number;
  updatedAt: string;
}

export interface CommitteeSettingsFormValue {
  coproFrequency: number;
  copilFrequency: number;
}

interface CommitteeSettingsBackendDto {
  id: number;
  frequenceCoproJours: number;
  frequenceCopilJours: number;
  updatedAt: string;
}

interface CommitteeSettingsApiError {
  success?: boolean;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class CommitteeSettingsService {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<CommitteeSettings | null> {
    return this.http.get<CommitteeSettingsBackendDto | CommitteeSettingsApiError>(ADMIN_COMMITTEES_API_ENDPOINTS.getConfig).pipe(
      map((response) => {
        if (!this.isCommitteeConfig(response)) {
          if (response.message?.toLowerCase().includes('aucun parametrage')) {
            return null;
          }

          throw new Error(response.message || 'Chargement du parametrage impossible.');
        }

        return this.mapBackendConfig(response);
      }),
      catchError((error) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          return of(null);
        }

        return this.handleHttpError(error, 'Chargement du parametrage impossible.');
      })
    );
  }

  saveConfig(data: CommitteeSettingsFormValue, currentId?: number | null): Observable<CommitteeSettings> {
    const payload = {
      frequenceCoproJours: data.coproFrequency,
      frequenceCopilJours: data.copilFrequency
    };

    const request$ = currentId
      ? this.http.put<CommitteeSettingsBackendDto | CommitteeSettingsApiError>(
          ADMIN_COMMITTEES_API_ENDPOINTS.updateCurrentConfig,
          payload
        )
      : this.http.post<CommitteeSettingsBackendDto | CommitteeSettingsApiError>(
          ADMIN_COMMITTEES_API_ENDPOINTS.createConfig,
          payload
        );

    return request$.pipe(
      map((response) => {
        if (!this.isCommitteeConfig(response)) {
          throw new Error(response.message || 'Enregistrement du parametrage impossible.');
        }

        return this.mapBackendConfig(response);
      }),
      catchError((error) => this.handleHttpError(error, 'Enregistrement du parametrage impossible.'))
    );
  }

  private mapBackendConfig(config: CommitteeSettingsBackendDto): CommitteeSettings {
    return {
      id: config.id,
      coproFrequency: config.frequenceCoproJours,
      copilFrequency: config.frequenceCopilJours,
      updatedAt: config.updatedAt
    };
  }

  private isCommitteeConfig(
    value: CommitteeSettingsBackendDto | CommitteeSettingsApiError
  ): value is CommitteeSettingsBackendDto {
    return 'id' in value && 'frequenceCoproJours' in value && 'frequenceCopilJours' in value;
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
