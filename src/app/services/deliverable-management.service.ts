import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, tap, throwError } from 'rxjs';

import { ADMIN_DELIVERABLES_API_ENDPOINTS, PILOTAGE_PROJECTS_API_ENDPOINTS } from '../core/api.config';

export type DeliverableType = 'DOCUMENT' | 'PRESENTATION' | 'PLAN' | 'PV' | 'ANNEXE';
export type DeliverablePhase = 'OPPORTUNITE' | 'CADRAGE' | 'EXECUTION' | 'CLOTURE';
export type DeliverableRequirement = 'YES' | 'NO' | 'SO';

export interface DeliverableReference {
  id: number;
  name: string;
  type: DeliverableType;
  phase: DeliverablePhase;
  required: DeliverableRequirement;
  description: string;
}

export interface DeliverableFormValue {
  name: string;
  type: DeliverableType;
  phase: DeliverablePhase;
  required: DeliverableRequirement;
  description: string;
}

interface DeliverableBackendDto {
  id: number;
  nom: string;
  typeLivrable: string;
  phase: string;
  obligatoire: boolean | string | null;
  description: string | null;
}

interface DeliverableApiErrorResponse {
  success?: boolean;
  message?: string;
}

interface DeliverableDeleteResponse {
  success: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class DeliverableManagementService {
  private readonly http = inject(HttpClient);
  private readonly deliverablesState = signal<DeliverableReference[]>([]);

  readonly deliverables = computed(() => this.deliverablesState());

  refreshDeliverables(): Observable<DeliverableReference[]> {
    return this.fetchDeliverables(ADMIN_DELIVERABLES_API_ENDPOINTS.list);
  }

  refreshPilotageDeliverables(): Observable<DeliverableReference[]> {
    return this.fetchDeliverables(PILOTAGE_PROJECTS_API_ENDPOINTS.deliverableTemplates);
  }

  getDeliverableById(id: number): Observable<DeliverableReference> {
    return this.http.get<DeliverableBackendDto | DeliverableApiErrorResponse>(ADMIN_DELIVERABLES_API_ENDPOINTS.getById(id)).pipe(
      map((response) => {
        if (!this.isDeliverableDto(response)) {
          throw new Error(response.message || 'Livrable introuvable.');
        }

        return this.mapBackendDeliverable(response);
      }),
      tap((deliverable) => {
        this.deliverablesState.update((items) => {
          const exists = items.some((item) => item.id === deliverable.id);
          if (exists) {
            return items.map((item) => (item.id === deliverable.id ? deliverable : item));
          }

          return [deliverable, ...items];
        });
      }),
      catchError((error) => this.handleHttpError(error, 'Chargement du livrable impossible.'))
    );
  }

  createDeliverable(data: DeliverableFormValue): Observable<DeliverableReference> {
    return this.http.post<DeliverableBackendDto | DeliverableApiErrorResponse>(
      ADMIN_DELIVERABLES_API_ENDPOINTS.create,
      this.mapRequest(data)
    ).pipe(
      map((response) => {
        if (!this.isDeliverableDto(response)) {
          throw new Error(response.message || 'Creation du livrable impossible.');
        }

        return this.mapBackendDeliverable(response);
      }),
      tap((created) => {
        this.deliverablesState.update((items) => [created, ...items]);
      }),
      catchError((error) => this.handleHttpError(error, 'Creation du livrable impossible.'))
    );
  }

  updateDeliverable(id: number, data: DeliverableFormValue): Observable<DeliverableReference> {
    return this.http.put<DeliverableBackendDto | DeliverableApiErrorResponse>(
      ADMIN_DELIVERABLES_API_ENDPOINTS.update(id),
      this.mapRequest(data)
    ).pipe(
      map((response) => {
        if (!this.isDeliverableDto(response)) {
          throw new Error(response.message || 'Modification du livrable impossible.');
        }

        return this.mapBackendDeliverable(response);
      }),
      tap((updated) => {
        this.deliverablesState.update((items) => items.map((item) => (item.id === id ? updated : item)));
      }),
      catchError((error) => this.handleHttpError(error, 'Modification du livrable impossible.'))
    );
  }

  deleteDeliverable(id: number): Observable<void> {
    return this.http.delete<DeliverableDeleteResponse | DeliverableApiErrorResponse>(ADMIN_DELIVERABLES_API_ENDPOINTS.delete(id)).pipe(
      map((response) => {
        if (!('success' in response) || !response.success) {
          throw new Error(response.message || 'Suppression du livrable impossible.');
        }

        return void 0;
      }),
      tap(() => {
        this.deliverablesState.update((items) => items.filter((item) => item.id !== id));
      }),
      catchError((error) => this.handleHttpError(error, 'Suppression du livrable impossible.'))
    );
  }

  private fetchDeliverables(url: string): Observable<DeliverableReference[]> {
    return this.http.get<DeliverableBackendDto[]>(url).pipe(
      map((items) => items.map((item) => this.mapBackendDeliverable(item))),
      tap((items) => this.deliverablesState.set(items)),
      catchError((error) => this.handleHttpError(error, 'Chargement des livrables impossible.'))
    );
  }

  private mapBackendDeliverable(item: DeliverableBackendDto): DeliverableReference {
    return {
      id: item.id,
      name: item.nom,
      type: this.normalizeType(item.typeLivrable),
      phase: this.normalizePhase(item.phase),
      required: this.normalizeRequirement(item.obligatoire),
      description: item.description ?? ''
    };
  }

  private mapRequest(data: DeliverableFormValue) {
    return {
      nom: data.name.trim(),
      typeLivrable: data.type.trim(),
      phase: data.phase.trim(),
      obligatoire: this.mapRequirementForRequest(data.required),
      description: data.description.trim() || null
    };
  }

  private normalizeType(value: string): DeliverableType {
    const normalized = value?.trim().toUpperCase();
    switch (normalized) {
      case 'DOCUMENT':
      case 'PRESENTATION':
      case 'PLAN':
      case 'PV':
        return normalized;
      default:
        return 'ANNEXE';
    }
  }

  private normalizePhase(value: string): DeliverablePhase {
    const normalized = value?.trim().toUpperCase();
    switch (normalized) {
      case 'OPPORTUNITE':
      case 'CADRAGE':
      case 'EXECUTION':
      case 'CLOTURE':
        return normalized;
      default:
        return 'CADRAGE';
    }
  }

  private normalizeRequirement(value: boolean | string | null | undefined): DeliverableRequirement {
    if (typeof value === 'boolean') {
      return value ? 'YES' : 'NO';
    }

    const normalized = value?.trim().toUpperCase();

    switch (normalized) {
      case 'YES':
      case 'OUI':
      case 'TRUE':
        return 'YES';
      case 'NO':
      case 'NON':
      case 'FALSE':
        return 'NO';
      case 'SO':
      case 'S/O':
      case 'SANS_OBJET':
      case 'SANS OBJET':
        return 'SO';
      default:
        return 'NO';
    }
  }

  private mapRequirementForRequest(value: DeliverableRequirement): string {
    switch (value) {
      case 'YES':
        return 'OUI';
      case 'NO':
        return 'NON';
      default:
        return 'SO';
    }
  }

  private isDeliverableDto(value: DeliverableBackendDto | DeliverableApiErrorResponse): value is DeliverableBackendDto {
    return 'id' in value && 'nom' in value && 'typeLivrable' in value && 'phase' in value && 'obligatoire' in value;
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
