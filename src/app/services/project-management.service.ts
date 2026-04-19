import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, tap, throwError } from 'rxjs';

import { PILOTAGE_PROJECTS_API_ENDPOINTS } from '../core/api.config';
import {
  labelDeliverableRequirement,
  normalizeProjectStatus,
} from '../core/business-conventions';
import { DeliverableReference } from './deliverable-management.service';

export type ProjectStatus = 'EN_COURS' | 'SUSPENDU' | 'TERMINE';

export interface ProjectItem {
  id: number;
  code: string;
  name: string;
  manager: string;
  campaignNature: string;
  branchConcerned: string;
  projectScope: string;
  projectPhase: string;
  startDate: string;
  targetDate: string;
  status: ProjectStatus;
  summary: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectFormValue {
  name: string;
  manager: string;
  campaignNature: string;
  branchConcerned: string;
  projectScope: string;
  projectPhase: string;
  startDate: string;
  targetDate: string;
  summary: string;
}

export interface ProjectDeliverableFormValue {
  livrableModeleId: number;
  statut: string;
  commentaire: string;
}

export type DeliverableScoreLevel = 'CONFORME' | 'A_SURVEILLER' | 'CRITIQUE' | 'NON_CALCULE';

export interface ProjectDeliverablePhaseScore {
  phase: string;
  totalLivrables: number;
  totalOui: number;
  totalNon: number;
  totalSo: number;
  totalEvaluables: number;
  score: number;
  niveau: DeliverableScoreLevel;
}

export interface ProjectDeliverableScore {
  projetId: number;
  totalLivrables: number;
  totalOui: number;
  totalNon: number;
  totalSo: number;
  totalEvaluables: number;
  scoreGlobal: number;
  niveauGlobal: DeliverableScoreLevel;
  seuilConforme: number;
  seuilASurveiller: number;
  seuilCritique: number;
  scoresParPhase: ProjectDeliverablePhaseScore[];
}

interface ProjectBackendDto {
  idProjet: number;
  nomProjet: string;
  description?: string | null;
  dateDebut: string;
  dateFin?: string | null;
  chefProjet: string;
  typeProjet?: string | null;
  porteeProjet?: string | null;
  filialeConcernee?: string | null;
  phaseProjet?: string | null;
  statut?: string | null;
  dateModification?: string | null;
}

interface ProjectRequestPayload {
  nomProjet: string;
  description?: string | null;
  dateDebut: string;
  dateFin?: string | null;
  chefProjet: string;
  typeProjet?: string | null;
  porteeProjet?: string | null;
  filialeConcernee?: string | null;
  phaseProjet?: string | null;
  statut: string;
  livrables?: ProjectDeliverableRequestPayload[];
}

export interface ProjectDeliverableItem {
  id: number;
  projectId: number;
  livrableModeleId: number;
  name: string;
  type: string;
  phase: string;
  required: string;
  status: string;
  comment: string;
  plannedDate: string;
  completionDate: string;
  updatedAt: string;
}

interface ProjectDeliverableBackendDto {
  id: number;
  projetId: number;
  livrableModeleId: number;
  nomLivrable: string;
  typeLivrable: string;
  phase: string;
  obligatoire: string;
  statut: string;
  commentaire: string;
  datePrevue?: string | null;
  dateRealisation?: string | null;
  updatedAt?: string | null;
}

interface ProjectDeliverableStatusRequest {
  statut: string;
}

interface ProjectDeliverableUpdateRequest {
  statut: string;
  commentaire?: string | null;
  datePrevue?: string | null;
  dateRealisation?: string | null;
}

interface ProjectDeliverableRequestPayload {
  livrableModeleId: number;
  statut: string;
  commentaire?: string | null;
}

interface ProjectDeliverablePhaseScoreBackendDto {
  phase: string;
  totalLivrables: number;
  totalOui: number;
  totalNon: number;
  totalSo: number;
  totalEvaluables: number;
  score: number;
  niveau: DeliverableScoreLevel;
}

interface ProjectDeliverableScoreBackendDto {
  projetId: number;
  totalLivrables: number;
  totalOui: number;
  totalNon: number;
  totalSo: number;
  totalEvaluables: number;
  scoreGlobal: number;
  niveauGlobal: DeliverableScoreLevel;
  seuilConforme: number;
  seuilASurveiller: number;
  seuilCritique: number;
  scoresParPhase: ProjectDeliverablePhaseScoreBackendDto[];
}

@Injectable({ providedIn: 'root' })
export class ProjectManagementService {
  private readonly http = inject(HttpClient);
  private readonly projectsState = signal<ProjectItem[]>([]);
  private readonly archivedProjectsState = signal<ProjectItem[]>([]);

  readonly projects = computed(() =>
    this.projectsState().slice().sort((a, b) => b.id - a.id)
  );
  readonly archivedProjects = computed(() =>
    this.archivedProjectsState().slice().sort((a, b) => b.id - a.id)
  );

  refreshProjects(search = ''): Observable<ProjectItem[]> {
    const params = search.trim() ? new HttpParams().set('q', search.trim()) : undefined;

    return this.http.get<ProjectBackendDto[]>(PILOTAGE_PROJECTS_API_ENDPOINTS.list, { params }).pipe(
      map((items) => items.map((item) => this.mapBackendProject(item))),
      tap((items) => this.projectsState.set(items)),
      catchError((error) => this.handleHttpError(error, 'Chargement des projets impossible.'))
    );
  }

  refreshArchivedProjects(): Observable<ProjectItem[]> {
    return this.http.get<ProjectBackendDto[]>(PILOTAGE_PROJECTS_API_ENDPOINTS.archives).pipe(
      map((items) => items.map((item) => this.mapBackendProject(item))),
      tap((items) => this.archivedProjectsState.set(items)),
      catchError((error) => this.handleHttpError(error, 'Chargement des archives impossible.'))
    );
  }

  getProjectById(id: number): Observable<ProjectItem> {
    return this.http.get<ProjectBackendDto>(PILOTAGE_PROJECTS_API_ENDPOINTS.getById(id)).pipe(
      map((item) => this.mapBackendProject(item)),
      catchError((error) => this.handleHttpError(error, 'Chargement du projet impossible.'))
    );
  }

  createProject(data: ProjectFormValue, deliverables: ProjectDeliverableFormValue[] = []): Observable<ProjectItem> {
    return this.http.post<ProjectBackendDto>(
      PILOTAGE_PROJECTS_API_ENDPOINTS.create,
      this.mapProjectRequest(data, 'EN_COURS', deliverables)
    ).pipe(
      map((item) => this.mapBackendProject(item)),
      tap((created) => {
        this.projectsState.update((items) => [created, ...items.filter((item) => item.id !== created.id)]);
      }),
      catchError((error) => this.handleHttpError(error, 'Creation projet impossible.'))
    );
  }

  updateProject(
    id: number,
    data: ProjectFormValue,
    status: ProjectStatus,
    deliverables: ProjectDeliverableFormValue[] = []
  ): Observable<ProjectItem> {
    return this.http.put<ProjectBackendDto>(
      PILOTAGE_PROJECTS_API_ENDPOINTS.update(id),
      this.mapProjectRequest(data, status, deliverables)
    ).pipe(
      map((item) => this.mapBackendProject(item)),
      tap((updated) => this.replaceProject(updated)),
      catchError((error) => this.handleHttpError(error, 'Modification projet impossible.'))
    );
  }

  suspendProject(id: number): Observable<ProjectItem> {
    return this.http.patch<ProjectBackendDto>(PILOTAGE_PROJECTS_API_ENDPOINTS.suspend(id), {}).pipe(
      map((item) => this.mapBackendProject(item)),
      tap((updated) => this.replaceProject(updated)),
      catchError((error) => this.handleHttpError(error, 'Suspension projet impossible.'))
    );
  }

  closeProject(id: number): Observable<ProjectItem> {
    return this.http.patch<ProjectBackendDto>(PILOTAGE_PROJECTS_API_ENDPOINTS.close(id), {}).pipe(
      map((item) => this.mapBackendProject(item)),
      tap((updated) => {
        this.projectsState.update((items) => items.filter((item) => item.id !== updated.id));
        this.archivedProjectsState.update((items) => [
          updated,
          ...items.filter((item) => item.id !== updated.id)
        ]);
      }),
      catchError((error) => this.handleHttpError(error, 'Cloture projet impossible.'))
    );
  }

  getProjectDeliverables(projectId: number): Observable<ProjectDeliverableItem[]> {
    return this.http.get<ProjectDeliverableBackendDto[]>(PILOTAGE_PROJECTS_API_ENDPOINTS.deliverables(projectId)).pipe(
      map((items) => items.map((item) => this.mapBackendDeliverable(item))),
      catchError((error) => this.handleHttpError(error, 'Chargement des livrables projet impossible.'))
    );
  }

  createProjectDeliverable(
    projectId: number,
    data: ProjectDeliverableFormValue
  ): Observable<ProjectDeliverableItem> {
    return this.http.post<ProjectDeliverableBackendDto>(
      PILOTAGE_PROJECTS_API_ENDPOINTS.createDeliverables(projectId),
      {
        livrableModeleId: data.livrableModeleId,
        statut: data.statut.trim(),
        commentaire: this.normalizeOptionalText(data.commentaire)
      }
    ).pipe(
      map((item) => this.mapBackendDeliverable(item)),
      catchError((error) => this.handleHttpError(error, 'Creation du livrable projet impossible.'))
    );
  }

  getProjectDeliverablesScore(projectId: number): Observable<ProjectDeliverableScore> {
    return this.http
      .get<ProjectDeliverableScoreBackendDto>(PILOTAGE_PROJECTS_API_ENDPOINTS.deliverablesScore(projectId))
      .pipe(
        map((item) => this.mapBackendDeliverableScore(item)),
        catchError((error) => this.handleHttpError(error, 'Chargement du score des livrables impossible.'))
      );
  }

  updateProjectDeliverableStatus(projectId: number, id: number, status: string): Observable<ProjectDeliverableItem> {
    const payload: ProjectDeliverableStatusRequest = { statut: status };

    return this.http.put<ProjectDeliverableBackendDto>(
      PILOTAGE_PROJECTS_API_ENDPOINTS.updateDeliverableStatus(projectId, id),
      payload
    ).pipe(
      map((item) => this.mapBackendDeliverable(item)),
      catchError((error) => this.handleHttpError(error, 'Mise a jour du statut du livrable impossible.'))
    );
  }

  updateProjectDeliverable(
    projectId: number,
    id: number,
    data: { status: string; comment: string; plannedDate?: string; completionDate?: string }
  ): Observable<ProjectDeliverableItem> {
    const payload: ProjectDeliverableUpdateRequest = {
      statut: data.status,
      commentaire: this.normalizeOptionalText(data.comment),
      datePrevue: this.normalizeOptionalText(data.plannedDate),
      dateRealisation: this.normalizeOptionalText(data.completionDate)
    };

    return this.http.put<ProjectDeliverableBackendDto>(
      PILOTAGE_PROJECTS_API_ENDPOINTS.updateDeliverable(projectId, id),
      payload
    ).pipe(
      map((item) => this.mapBackendDeliverable(item)),
      catchError((error) => this.handleHttpError(error, 'Mise a jour du livrable impossible.'))
    );
  }

  private mapProjectRequest(
    data: ProjectFormValue,
    status: ProjectStatus = 'EN_COURS',
    deliverables: ProjectDeliverableFormValue[] = []
  ): ProjectRequestPayload {
    const payload: ProjectRequestPayload = {
      nomProjet: data.name.trim(),
      description: this.normalizeOptionalText(data.summary),
      dateDebut: data.startDate,
      dateFin: this.normalizeOptionalText(data.targetDate),
      chefProjet: data.manager.trim(),
      typeProjet: this.normalizeOptionalText(data.campaignNature),
      porteeProjet: this.normalizeOptionalText(data.projectScope),
      filialeConcernee: this.normalizeOptionalText(data.branchConcerned),
      phaseProjet: this.normalizeOptionalText(data.projectPhase),
      statut: status
    };

    const mappedDeliverables = deliverables.map((deliverable) => ({
        livrableModeleId: deliverable.livrableModeleId,
        statut: deliverable.statut.trim(),
        commentaire: this.normalizeOptionalText(deliverable.commentaire)
      }));

    if (mappedDeliverables.length > 0) {
      payload.livrables = mappedDeliverables;
    }

    return payload;
  }

  private mapBackendProject(item: ProjectBackendDto): ProjectItem {
    const projectId = item.idProjet ?? 0;
    const generatedCode = projectId ? `PRJ-${String(projectId).padStart(3, '0')}` : '';
    const updatedAt = item.dateModification ?? '';

    return {
      id: projectId,
      code: generatedCode,
      name: item.nomProjet ?? '',
      manager: item.chefProjet ?? '',
      campaignNature: item.typeProjet ?? '',
      branchConcerned: item.filialeConcernee ?? '',
      projectScope: item.porteeProjet ?? '',
      projectPhase: item.phaseProjet ?? '',
      startDate: item.dateDebut ?? '',
      targetDate: item.dateFin ?? '',
      status: normalizeProjectStatus(item.statut),
      summary: item.description ?? '',
      createdAt: updatedAt,
      updatedAt
    };
  }

  private mapBackendDeliverable(item: ProjectDeliverableBackendDto): ProjectDeliverableItem {
    return {
      id: item.id,
      projectId: item.projetId,
      livrableModeleId: item.livrableModeleId,
      name: item.nomLivrable,
      type: item.typeLivrable,
      phase: item.phase,
      required: item.obligatoire,
      status: item.statut,
      comment: item.commentaire,
      plannedDate: item.datePrevue ?? '',
      completionDate: item.dateRealisation ?? '',
      updatedAt: item.updatedAt ?? ''
    };
  }

  mergeDeliverablesWithTemplates(
    projectId: number,
    projectDeliverables: ProjectDeliverableItem[],
    templates: DeliverableReference[]
  ): ProjectDeliverableItem[] {
    const deliverablesByTemplateId = new Map(
      projectDeliverables.map((item) => [item.livrableModeleId, item])
    );

    const mergedTemplateItems = templates.map((template) => {
      const existing = deliverablesByTemplateId.get(template.id);

      if (existing) {
        return {
          ...existing,
          name: template.name,
          type: template.type,
          phase: template.phase,
          required: labelDeliverableRequirement(template.required)
        };
      }

      return {
        id: -template.id,
        projectId,
        livrableModeleId: template.id,
        name: template.name,
        type: template.type,
        phase: template.phase,
        required: labelDeliverableRequirement(template.required),
        status: 'SO',
        comment: '',
        plannedDate: '',
        completionDate: '',
        updatedAt: ''
      };
    });

    const orphanProjectItems = projectDeliverables.filter(
      (item) => !templates.some((template) => template.id === item.livrableModeleId)
    );

    return [...mergedTemplateItems, ...orphanProjectItems].sort((a, b) => {
      const phaseCompare = a.phase.localeCompare(b.phase);
      if (phaseCompare !== 0) {
        return phaseCompare;
      }

      return a.name.localeCompare(b.name);
    });
  }

  private mapBackendDeliverableScore(item: ProjectDeliverableScoreBackendDto): ProjectDeliverableScore {
    return {
      projetId: item.projetId,
      totalLivrables: item.totalLivrables ?? 0,
      totalOui: item.totalOui ?? 0,
      totalNon: item.totalNon ?? 0,
      totalSo: item.totalSo ?? 0,
      totalEvaluables: item.totalEvaluables ?? 0,
      scoreGlobal: item.scoreGlobal ?? 0,
      niveauGlobal: item.niveauGlobal ?? 'NON_CALCULE',
      seuilConforme: item.seuilConforme ?? 0,
      seuilASurveiller: item.seuilASurveiller ?? 0,
      seuilCritique: item.seuilCritique ?? 0,
      scoresParPhase: (item.scoresParPhase ?? []).map((phaseScore) => ({
        phase: phaseScore.phase,
        totalLivrables: phaseScore.totalLivrables ?? 0,
        totalOui: phaseScore.totalOui ?? 0,
        totalNon: phaseScore.totalNon ?? 0,
        totalSo: phaseScore.totalSo ?? 0,
        totalEvaluables: phaseScore.totalEvaluables ?? 0,
        score: phaseScore.score ?? 0,
        niveau: phaseScore.niveau ?? 'NON_CALCULE'
      }))
    };
  }

  private replaceProject(updated: ProjectItem): void {
    this.projectsState.update((items) => {
      const exists = items.some((item) => item.id === updated.id);
      if (!exists) {
        return [updated, ...items];
      }

      return items.map((item) => (item.id === updated.id ? updated : item));
    });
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

  private normalizeOptionalText(value: string | null | undefined): string | null {
    const normalized = value?.trim();
    return normalized ? normalized : null;
  }
}
