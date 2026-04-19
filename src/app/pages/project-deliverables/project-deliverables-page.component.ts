import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Params, RouterLink } from '@angular/router';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { API_HOST_URL } from '../../core/api.config';
import {
  deliverableVisualState,
  isDeliverableCompleted,
  labelDeliverableDecision,
  labelDeliverableRequirement,
  normalizeDeliverableDecision,
} from '../../core/business-conventions';
import { RealtimeEventDto, RealtimePilotageService } from '../../core/services/realtime-pilotage.service';
import { AuthService } from '../../services/auth.service';
import { DeliverableManagementService } from '../../services/deliverable-management.service';
import {
  ProjectDeliverableItem,
  ProjectItem,
  ProjectManagementService
} from '../../services/project-management.service';

@Component({
  selector: 'app-project-deliverables-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './project-deliverables-page.component.html',
  styleUrl: './project-deliverables-page.component.css'
})
export class ProjectDeliverablesPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly deliverableManagementService = inject(DeliverableManagementService);
  private readonly realtimePilotageService = inject(RealtimePilotageService);

  protected readonly allProjects = this.projectManagementService.projects;
  protected readonly isProjectsLoading = signal(true);
  protected readonly isDeliverablesLoading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly deliverablesError = signal('');
  protected readonly feedback = signal('');
  protected readonly deliverables = signal<ProjectDeliverableItem[]>([]);
  protected readonly updatingDeliverableIds = signal<number[]>([]);
  protected readonly isSavingAll = signal(false);
  protected readonly pendingStatuses = signal<Record<number, string>>({});
  protected readonly pendingComments = signal<Record<number, string>>({});
  protected readonly editingCommentIds = signal<number[]>([]);
  protected readonly showAllHistoryDates = signal(false);

  protected readonly filtersForm = this.fb.nonNullable.group({
    projectId: [''],
    codeProject: [''],
    projectType: [''],
    branchConcerned: [''],
    projectManager: [''],
    projectScope: [''],
    startDate: [''],
    deliverableDate: [''],
    search: [''],
    phase: ['ALL'],
    status: ['ALL']
  });

  private readonly filtersState = signal(this.filtersForm.getRawValue());
  protected readonly phaseOrder = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];

  protected readonly selectedProject = computed<ProjectItem | null>(() => {
    const projectId = Number(this.filtersState().projectId);
    if (!projectId) {
      return null;
    }

    return this.allProjects().find((project) => project.id === projectId) ?? null;
  });

  protected readonly filteredDeliverables = computed(() => {
    const filters = this.filtersState();
    const search = filters.search.trim().toLowerCase();
    const project = this.selectedProject();

    if (!project || !this.matchesProjectFilters(project, filters)) {
      return [];
    }

    return this.deliverables().filter((deliverable) => {
      const matchesSearch =
        !search ||
        deliverable.name.toLowerCase().includes(search) ||
        deliverable.type.toLowerCase().includes(search) ||
        deliverable.comment.toLowerCase().includes(search);

      const matchesPhase = filters.phase === 'ALL' || deliverable.phase === filters.phase;
      const matchesStatus = filters.status === 'ALL' || this.normalizeStatusFilter(deliverable.status) === filters.status;
      const matchesDeliverableDate = this.matchesDeliverableDate(deliverable, filters.deliverableDate);

      return matchesSearch && matchesPhase && matchesStatus && matchesDeliverableDate;
    });
  });

  protected readonly deliverableGroups = computed(() =>
    this.phaseOrder
      .map((phase) => ({
        phase,
        items: this.filteredDeliverables().filter((deliverable) => deliverable.phase === phase)
      }))
      .filter((group) => group.items.length > 0)
  );

  protected readonly statusOptions = ['OUI', 'NON', 'SO'];

  protected readonly stats = computed(() => {
    const items = this.filteredDeliverables();
    return {
      total: items.length,
      completed: items.filter((item) => isDeliverableCompleted(item.status)).length,
      pending: items.filter((item) =>
        ['A_FAIRE', 'EN_ATTENTE', 'EN_COURS', 'NON', 'NO'].includes(item.status.trim().toUpperCase())
      ).length
    };
  });
  protected readonly historyDateLinks = computed(() =>
    Array.from(
      this.filteredDeliverables()
        .filter((deliverable) => Boolean(deliverable.updatedAt))
        .reduce((accumulator, deliverable) => {
          const label = this.historyDateLabel(deliverable.updatedAt);
          const existing = accumulator.get(label);

          if (existing) {
            existing.deliverableCount += 1;
            existing.updatedAt = existing.updatedAt > deliverable.updatedAt ? existing.updatedAt : deliverable.updatedAt;
            return accumulator;
          }

          accumulator.set(label, {
            deliverableId: deliverable.id,
            updatedAt: deliverable.updatedAt,
            label,
            deliverableCount: 1
          });

          return accumulator;
        }, new Map<string, { deliverableId: number; updatedAt: string; label: string; deliverableCount: number }>())
        .values()
    ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  );
  protected readonly historyQueryParams = computed<Params>(() => {
    return {};
  });
  protected readonly visibleHistoryDateLinks = computed(() => {
    const items = this.historyDateLinks();
    return this.showAllHistoryDates() ? items : items.slice(0, 3);
  });
  protected readonly hasMoreHistoryDates = computed(() => this.historyDateLinks().length > 3);
  protected readonly historyNavigationState = computed(() => ({
    deliverablesFilters: this.filtersState()
  }));
  protected readonly hasPendingChanges = computed(() =>
    this.filteredDeliverables().some((deliverable) => this.hasDeliverablePendingChanges(deliverable))
  );

  constructor() {
    this.initializeFiltersFromNavigationState();
    this.loadProjects();
    this.connectRealtime();

    this.filtersForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      const previousProjectId = this.filtersState().projectId;
      this.filtersState.set(this.filtersForm.getRawValue());
      this.showAllHistoryDates.set(false);

      if (value.projectId && value.projectId !== previousProjectId) {
        this.syncProjectSearchFields(Number(value.projectId));
        this.loadProjectDeliverables(Number(value.projectId));
      }
    });
  }

  protected resetFilters(): void {
    this.filtersForm.patchValue({
      projectId: '',
      codeProject: '',
      projectType: '',
      branchConcerned: '',
      projectManager: '',
      projectScope: '',
      startDate: '',
      deliverableDate: '',
      search: '',
      phase: 'ALL',
      status: 'ALL'
    });
    this.filtersState.set(this.filtersForm.getRawValue());
    this.deliverables.set([]);
    this.deliverablesError.set('');
    this.showAllHistoryDates.set(false);
  }

  protected toggleHistoryDateLinks(): void {
    this.showAllHistoryDates.update((value) => !value);
  }

  protected phaseLabel(phase: string): string {
    switch (phase) {
      case 'OPPORTUNITE':
        return 'Opportunite';
      case 'CADRAGE':
        return 'Cadrage';
      case 'EXECUTION':
        return 'Execution';
      case 'CLOTURE':
        return 'Cloture';
      default:
        return phase;
    }
  }

  protected deliverableStatusLabel(status: string): string {
    const normalized = status.trim().toUpperCase();

    switch (normalized) {
      case 'A_FAIRE':
        return 'A faire';
      case 'EN_ATTENTE':
        return 'En attente';
      case 'EN_COURS':
        return 'En cours';
      case 'REALISE':
      case 'TERMINE':
        return 'Realise';
      case 'VALIDE':
        return 'Valide';
      case 'NON_REALISE':
        return 'Non realise';
      case 'NON_APPLICABLE':
        return 'SO';
      default:
        return labelDeliverableDecision(status);
    }
  }

  protected deliverableStatusClass(status: string): string {
    return deliverableVisualState(status);
  }

  protected statusSelectClass(status: string): string {
    const normalized = normalizeDeliverableDecision(status);

    if (normalized === 'OUI') {
      return 'status-select--oui';
    }

    if (normalized === 'NON') {
      return 'status-select--non';
    }

    return 'status-select--so';
  }

  protected requiredLabel(required: string): string {
    return labelDeliverableRequirement(required);
  }

  protected historyDateLabel(value: string): string {
    const normalized = value.trim();

    if (!normalized) {
      return 'Date non disponible';
    }

    return normalized.length >= 10 ? normalized.slice(0, 10) : normalized;
  }

  protected getPendingStatus(deliverable: ProjectDeliverableItem): string {
    return this.normalizeDeliverableStatus(this.pendingStatuses()[deliverable.id] ?? deliverable.status);
  }

  protected getPendingComment(deliverable: ProjectDeliverableItem): string {
    return this.pendingComments()[deliverable.id] ?? deliverable.comment ?? '';
  }

  protected onDeliverableStatusChange(deliverableId: number, value: string): void {
    this.pendingStatuses.update((state) => ({
      ...state,
      [deliverableId]: value
    }));
  }

  protected onDeliverableCommentChange(deliverableId: number, value: string): void {
    this.pendingComments.update((state) => ({
      ...state,
      [deliverableId]: value
    }));
  }

  protected startCommentEdit(deliverableId: number): void {
    if (this.editingCommentIds().includes(deliverableId)) {
      return;
    }

    this.editingCommentIds.update((ids) => [...ids, deliverableId]);
  }

  protected isCommentEditing(deliverableId: number): boolean {
    return this.editingCommentIds().includes(deliverableId);
  }

  protected saveDeliverableUpdate(deliverable: ProjectDeliverableItem): void {
    const nextStatus = this.normalizeDeliverableStatus(this.getPendingStatus(deliverable));

    if (!nextStatus || this.isDeliverableUpdating(deliverable.id)) {
      return;
    }

    this.updatingDeliverableIds.update((ids) => [...ids, deliverable.id]);
    this.deliverablesError.set('');

    this.saveDeliverable$(deliverable).subscribe({
      next: (updated) => {
        this.applyUpdatedDeliverable(deliverable, updated);
        this.feedback.set(`Livrable "${updated.name}" mis a jour avec succes.`);
        this.removeDeliverableUpdating(deliverable.id);
      },
      error: (error: Error) => {
        this.deliverablesError.set(error.message);
        this.feedback.set('');
        this.removeDeliverableUpdating(deliverable.id);
      }
    });
  }

  protected isDeliverableUpdating(deliverableId: number): boolean {
    return this.updatingDeliverableIds().includes(deliverableId);
  }

  protected saveAllDeliverables(): void {
    const deliverablesToSave = this.filteredDeliverables().filter((deliverable) =>
      this.hasDeliverablePendingChanges(deliverable)
    );

    if (!deliverablesToSave.length || this.isSavingAll()) {
      if (!deliverablesToSave.length) {
        this.feedback.set('Aucune modification a enregistrer.');
        this.deliverablesError.set('');
      }
      return;
    }

    this.isSavingAll.set(true);
    this.deliverablesError.set('');
    this.feedback.set('');
    this.updatingDeliverableIds.set(deliverablesToSave.map((item) => item.id));

    forkJoin(deliverablesToSave.map((deliverable) => this.saveDeliverable$(deliverable))).subscribe({
      next: (updatedItems) => {
        updatedItems.forEach((updated, index) => {
          this.applyUpdatedDeliverable(deliverablesToSave[index], updated);
        });

        this.feedback.set(
          `${updatedItems.length} livrable${updatedItems.length > 1 ? 's' : ''} mis a jour avec succes.`
        );
        this.isSavingAll.set(false);
        this.updatingDeliverableIds.set([]);
      },
      error: (error: Error) => {
        this.deliverablesError.set(error.message);
        this.feedback.set('');
        this.isSavingAll.set(false);
        this.updatingDeliverableIds.set([]);
      }
    });
  }

  private normalizeStatusFilter(status: string): string {
    const decision = normalizeDeliverableDecision(status);

    if (decision !== 'SO') {
      return decision;
    }

    if (['A_FAIRE', 'EN_ATTENTE', 'EN_COURS'].includes(status.trim().toUpperCase())) {
      return 'NON';
    }

    return 'SO';
  }

  private normalizeDeliverableStatus(status?: string): string {
    return normalizeDeliverableDecision(status);
  }

  private loadProjects(): void {
    this.isProjectsLoading.set(true);
    this.errorMessage.set('');

    this.projectManagementService.refreshProjects().subscribe({
      next: () => {
        const projectId = Number(this.filtersState().projectId);
        if (projectId) {
          this.syncProjectSearchFields(projectId);
          this.loadProjectDeliverables(projectId);
        }
        this.isProjectsLoading.set(false);
      },
      error: (error: Error) => {
        this.isProjectsLoading.set(false);
        this.errorMessage.set(error.message);
      }
    });
  }

  private syncProjectSearchFields(projectId: number): void {
    const project = this.allProjects().find((item) => item.id === projectId);

    if (!project) {
      return;
    }

    this.filtersForm.patchValue(
      {
        codeProject: project.code,
        projectType: project.campaignNature ?? '',
        branchConcerned: project.branchConcerned ?? '',
        projectManager: project.manager,
        projectScope: project.projectScope ?? '',
        startDate: project.startDate,
        deliverableDate: '',
        // Keep the deliverables view open across all phases by default.
        phase: 'ALL',
      },
      { emitEvent: false }
    );

    this.filtersState.set(this.filtersForm.getRawValue());
  }

  private matchesProjectFilters(project: ProjectItem, filters: ReturnType<typeof this.filtersForm.getRawValue>): boolean {
    const codeProject = filters.codeProject.trim().toLowerCase();
    const projectType = filters.projectType.trim().toLowerCase();
    const branchConcerned = filters.branchConcerned.trim().toLowerCase();
    const projectManager = filters.projectManager.trim().toLowerCase();
    const projectScope = filters.projectScope.trim().toLowerCase();
    const startDate = filters.startDate.trim().toLowerCase();
    const branchText = project.branchConcerned.toLowerCase();
    const scopeText = project.projectScope.toLowerCase();
    const typeText = project.campaignNature.toLowerCase();

    return (
      (!codeProject || project.code.toLowerCase().includes(codeProject)) &&
      (!projectType || typeText.includes(projectType)) &&
      (!branchConcerned || branchText.includes(branchConcerned)) &&
      (!projectManager || project.manager.toLowerCase().includes(projectManager)) &&
      (!startDate || project.startDate.toLowerCase().includes(startDate)) &&
      (!projectScope || scopeText.includes(projectScope))
    );
  }

  private matchesDeliverableDate(deliverable: ProjectDeliverableItem, deliverableDate: string): boolean {
    const normalizedSearch = deliverableDate.trim().toLowerCase();

    if (!normalizedSearch) {
      return true;
    }

    const valuesToMatch = [
      deliverable.plannedDate,
      deliverable.completionDate,
      deliverable.updatedAt
    ]
      .filter((value): value is string => Boolean(value && value.trim()))
      .map((value) => value.toLowerCase());

    return valuesToMatch.some((value) => value.includes(normalizedSearch));
  }

  private loadProjectDeliverables(projectId: number): void {
    this.isDeliverablesLoading.set(true);
    this.deliverablesError.set('');

    forkJoin({
      projectDeliverables: this.projectManagementService.getProjectDeliverables(projectId),
      deliverableTemplates: this.deliverableManagementService.refreshPilotageDeliverables()
    }).subscribe({
      next: ({ projectDeliverables, deliverableTemplates }) => {
        const deliverables = this.projectManagementService.mergeDeliverablesWithTemplates(
          projectId,
          projectDeliverables,
          deliverableTemplates
        );

        this.deliverables.set(deliverables);
        this.pendingStatuses.set(
          Object.fromEntries(
            deliverables.map((item) => [item.id, this.normalizeDeliverableStatus(item.status)])
          )
        );
        this.pendingComments.set(
          Object.fromEntries(deliverables.map((item) => [item.id, item.comment ?? '']))
        );
        this.isDeliverablesLoading.set(false);
      },
      error: (error: Error) => {
        this.deliverables.set([]);
        this.isDeliverablesLoading.set(false);
        this.deliverablesError.set(error.message);
      }
    });
  }

  private initializeFiltersFromNavigationState(): void {
    const navigationState =
      typeof window !== 'undefined'
        ? (window.history.state?.deliverablesFilters as Partial<ReturnType<typeof this.filtersForm.getRawValue>> | undefined)
        : undefined;

    this.filtersForm.patchValue(
      {
        projectId: navigationState?.projectId ?? '',
        codeProject: navigationState?.codeProject ?? '',
        projectType: navigationState?.projectType ?? '',
        branchConcerned: navigationState?.branchConcerned ?? '',
        projectManager: navigationState?.projectManager ?? '',
        projectScope: navigationState?.projectScope ?? '',
        startDate: navigationState?.startDate ?? '',
        deliverableDate: navigationState?.deliverableDate ?? '',
        search: navigationState?.search ?? '',
        phase: navigationState?.phase ?? 'ALL',
        status: navigationState?.status ?? 'ALL'
      },
      { emitEvent: false }
    );

    this.filtersState.set(this.filtersForm.getRawValue());
  }

  private removeDeliverableUpdating(deliverableId: number): void {
    this.updatingDeliverableIds.update((ids) => ids.filter((id) => id !== deliverableId));
  }

  private ensureProjectDeliverableId(deliverable: ProjectDeliverableItem): Observable<number> {
    if (deliverable.id > 0) {
      return of(deliverable.id);
    }

    return this.projectManagementService.createProjectDeliverable(deliverable.projectId, {
      livrableModeleId: deliverable.livrableModeleId,
      statut: this.normalizeDeliverableStatus(this.getPendingStatus(deliverable)),
      commentaire: this.getPendingComment(deliverable).trim()
    }).pipe(
      map((created) => created.id)
    );
  }

  private saveDeliverable$(deliverable: ProjectDeliverableItem): Observable<ProjectDeliverableItem> {
    const nextStatus = this.normalizeDeliverableStatus(this.getPendingStatus(deliverable));
    const nextComment = this.getPendingComment(deliverable).trim();

    return this.ensureProjectDeliverableId(deliverable).pipe(
      switchMap((resolvedId) =>
        this.projectManagementService.updateProjectDeliverable(deliverable.projectId, resolvedId, {
          status: nextStatus,
          comment: nextComment,
          plannedDate: deliverable.plannedDate,
          completionDate: deliverable.completionDate
        })
      )
    );
  }

  private applyUpdatedDeliverable(originalDeliverable: ProjectDeliverableItem, updated: ProjectDeliverableItem): void {
    this.deliverables.update((items) =>
      items.map((item) =>
        item.id === originalDeliverable.id || item.livrableModeleId === updated.livrableModeleId
          ? {
              ...item,
              ...updated,
              name: item.name,
              type: item.type,
              phase: item.phase,
              required: item.required
            }
          : item
      )
    );
    this.pendingStatuses.update((state) => {
      const nextState = { ...state };
      nextState[originalDeliverable.id] = updated.status;
      nextState[updated.id] = updated.status;
      return nextState;
    });
    this.pendingComments.update((state) => {
      const nextState = { ...state };
      nextState[originalDeliverable.id] = updated.comment ?? '';
      nextState[updated.id] = updated.comment ?? '';
      return nextState;
    });
    this.editingCommentIds.update((ids) => ids.filter((id) => id !== originalDeliverable.id));
  }

  private hasDeliverablePendingChanges(deliverable: ProjectDeliverableItem): boolean {
    return (
      this.normalizeDeliverableStatus(deliverable.status) !== this.getPendingStatus(deliverable) ||
      (deliverable.comment ?? '').trim() !== this.getPendingComment(deliverable).trim()
    );
  }

  private connectRealtime(): void {
    const token = this.authService.token()?.trim();

    if (!token) {
      return;
    }

    this.realtimePilotageService
      .connect(API_HOST_URL, token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => this.handleRealtimeEvent(event),
        error: () => {
          return;
        }
      });
  }

  private handleRealtimeEvent(event: RealtimeEventDto): void {
    const selectedProjectId = Number(this.filtersState().projectId);

    if (!selectedProjectId || event.projetId !== selectedProjectId) {
      return;
    }

    if (
      ![
        'PROJET_UPDATED',
        'LIVRABLE_UPDATED',
        'LIVRABLE_STATUT_UPDATED',
        'SCORE_LIVRABLE_UPDATED'
      ].includes(event.type)
    ) {
      return;
    }

    this.loadProjectDeliverables(selectedProjectId);
  }
}
