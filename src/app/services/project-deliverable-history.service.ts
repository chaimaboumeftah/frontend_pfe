import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import { PILOTAGE_PROJECTS_API_ENDPOINTS } from '../core/api.config';

export interface ProjectDeliverableHistoryEntry {
  deliverableId: number;
  livrableModeleId: number;
  projectId: number;
  previousStatus: string;
  nextStatus: string;
  previousComment: string;
  nextComment: string;
  previousPlannedDate: string;
  nextPlannedDate: string;
  previousCompletionDate: string;
  nextCompletionDate: string;
  updatedAt: string;
  updatedBy: string;
}

interface ProjectDeliverableHistoryBackendDto {
  id?: number;
  projetId?: number;
  projectId?: number;
  livrableProjetId?: number;
  deliverableId?: number;
  livrableModeleId?: number;
  ancienStatut?: string | null;
  ANCIEN_STATUT?: string | null;
  nouveauStatut?: string | null;
  NOUVEAU_STATUT?: string | null;
  ancienCommentaire?: string | null;
  ANCIEN_COMMENTAIRE?: string | null;
  nouveauCommentaire?: string | null;
  NOUVEAU_COMMENTAIRE?: string | null;
  ancienneDatePrevue?: string | null;
  ANCIENNE_DATE_PREVUE?: string | null;
  nouvelleDatePrevue?: string | null;
  NOUVELLE_DATE_PREVUE?: string | null;
  ancienneDateRealisation?: string | null;
  ANCIENNE_DATE_REALISATION?: string | null;
  nouvelleDateRealisation?: string | null;
  NOUVELLE_DATE_REALISATION?: string | null;
  modifiedAt?: string | null;
  MODIFIED_AT?: string | null;
  updatedAt?: string | null;
  modifiedBy?: string | null;
  MODIFIED_BY?: string | null;
  updatedBy?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProjectDeliverableHistoryService {
  private readonly http = inject(HttpClient);

  getHistory(projectId: number, deliverableId: number): Observable<ProjectDeliverableHistoryEntry[]> {
    return this.http
      .get<ProjectDeliverableHistoryBackendDto[]>(
        PILOTAGE_PROJECTS_API_ENDPOINTS.deliverableHistory(projectId, deliverableId)
      )
      .pipe(
        map((entries) =>
          entries
            .map((entry) => this.mapBackendEntry(projectId, deliverableId, entry))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        ),
        catchError((error) => this.handleHttpError(error, 'Chargement de l historique du livrable impossible.'))
      );
  }

  appendEntry(entry: ProjectDeliverableHistoryEntry): void {
    void entry;
  }

  private mapBackendEntry(
    projectId: number,
    deliverableId: number,
    entry: ProjectDeliverableHistoryBackendDto
  ): ProjectDeliverableHistoryEntry {
    return {
      deliverableId: this.pickNumber(entry.deliverableId, entry.livrableProjetId, deliverableId),
      livrableModeleId: this.pickNumber(entry.livrableModeleId, 0),
      projectId: this.pickNumber(entry.projectId, entry.projetId, projectId),
      previousStatus: this.pickString(entry.ancienStatut, entry.ANCIEN_STATUT),
      nextStatus: this.pickString(entry.nouveauStatut, entry.NOUVEAU_STATUT),
      previousComment: this.pickString(entry.ancienCommentaire, entry.ANCIEN_COMMENTAIRE),
      nextComment: this.pickString(entry.nouveauCommentaire, entry.NOUVEAU_COMMENTAIRE),
      previousPlannedDate: this.pickString(entry.ancienneDatePrevue, entry.ANCIENNE_DATE_PREVUE),
      nextPlannedDate: this.pickString(entry.nouvelleDatePrevue, entry.NOUVELLE_DATE_PREVUE),
      previousCompletionDate: this.pickString(
        entry.ancienneDateRealisation,
        entry.ANCIENNE_DATE_REALISATION
      ),
      nextCompletionDate: this.pickString(
        entry.nouvelleDateRealisation,
        entry.NOUVELLE_DATE_REALISATION
      ),
      updatedAt: this.pickString(entry.modifiedAt, entry.MODIFIED_AT, entry.updatedAt),
      updatedBy: this.pickString(entry.modifiedBy, entry.MODIFIED_BY, entry.updatedBy)
    };
  }

  private pickString(...values: Array<string | null | undefined>): string {
    const found = values.find((value) => typeof value === 'string' && value.trim().length > 0);
    return found?.trim() ?? '';
  }

  private pickNumber(...values: Array<number | null | undefined>): number {
    const found = values.find((value) => typeof value === 'number' && Number.isFinite(value));
    return found ?? 0;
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
