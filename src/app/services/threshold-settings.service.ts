import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of, throwError } from 'rxjs';

import { ADMIN_THRESHOLDS_API_ENDPOINTS } from '../core/api.config';

export interface ThresholdSettings {
  id: number;
  conform: number;
  watch: number;
  critical: number;
  updatedAt: string | null;
}

export interface ThresholdSettingsFormValue {
  conform: number;
  watch: number;
  critical: number;
}

interface ThresholdSettingsBackendDto {
  id: number;
  seuilConforme: number;
  seuilASurveiller: number;
  seuilCritique: number;
  updatedAt?: string | null;
}

interface ThresholdSettingsApiError {
  success?: boolean;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class ThresholdSettingsService {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<ThresholdSettings | null> {
    return this.http
      .get<ThresholdSettingsBackendDto | ThresholdSettingsApiError>(
        ADMIN_THRESHOLDS_API_ENDPOINTS.getConfig
      )
      .pipe(
        map((response) => {
          if (!this.isThresholdConfig(response)) {
            if (response.message?.toLowerCase().includes('aucun parametrage')) {
              return null;
            }

            throw new Error(response.message || 'Chargement du parametrage des seuils impossible.');
          }

          return this.mapBackendConfig(response);
        }),
        catchError((error) => {
          if (error instanceof HttpErrorResponse && error.status === 404) {
            return of(null);
          }

          return this.handleHttpError(error, 'Chargement du parametrage des seuils impossible.');
        })
      );
  }

  saveConfig(data: ThresholdSettingsFormValue, currentId?: number | null): Observable<ThresholdSettings> {
    const payload = {
      seuilConforme: data.conform,
      seuilASurveiller: data.watch,
      seuilCritique: data.critical
    };

    const request$ = currentId
      ? this.http.put<ThresholdSettingsBackendDto | ThresholdSettingsApiError>(
          ADMIN_THRESHOLDS_API_ENDPOINTS.updateConfig(currentId),
          payload
        )
      : this.http.post<ThresholdSettingsBackendDto | ThresholdSettingsApiError>(
          ADMIN_THRESHOLDS_API_ENDPOINTS.createConfig,
          payload
        );

    return request$.pipe(
      map((response) => {
        if (!this.isThresholdConfig(response)) {
          throw new Error(response.message || 'Enregistrement des seuils impossible.');
        }

        return this.mapBackendConfig(response);
      }),
      catchError((error) => this.handleHttpError(error, 'Enregistrement des seuils impossible.'))
    );
  }

  private mapBackendConfig(config: ThresholdSettingsBackendDto): ThresholdSettings {
    return {
      id: config.id,
      conform: Number(config.seuilConforme),
      watch: Number(config.seuilASurveiller),
      critical: Number(config.seuilCritique),
      updatedAt: config.updatedAt ?? null
    };
  }

  private isThresholdConfig(
    value: ThresholdSettingsBackendDto | ThresholdSettingsApiError
  ): value is ThresholdSettingsBackendDto {
    return (
      'id' in value &&
      'seuilConforme' in value &&
      'seuilASurveiller' in value &&
      'seuilCritique' in value
    );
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
