import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { API_HOST_URL } from '../../core/api.config';
import { RealtimeEventDto, RealtimePilotageService } from '../../core/services/realtime-pilotage.service';
import { AuthService } from '../../services/auth.service';
import { ProjectItem, ProjectManagementService } from '../../services/project-management.service';
import {
  ProjectCommitteeOverview,
  ProjectCommitteeService,
  ProjectCommitteeSummary
} from '../../services/project-committee.service';

@Component({
  selector: 'app-project-committees-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './project-committees-page.component.html',
  styleUrl: './project-committees-page.component.css'
})
export class ProjectCommitteesPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly projectCommitteeService = inject(ProjectCommitteeService);
  private readonly realtimePilotageService = inject(RealtimePilotageService);
  protected readonly projectId = signal(Number(this.route.snapshot.paramMap.get('id') ?? 0));

  protected readonly isProjectLoading = signal(true);
  protected readonly isProjectsListLoading = signal(true);
  protected readonly isCommitteesLoading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly committeesError = signal('');
  protected readonly project = signal<ProjectItem | null>(null);
  protected readonly committees = signal<ProjectCommitteeOverview | null>(null);
  protected readonly allProjects = this.projectManagementService.projects;
  protected readonly searchTerm = signal('');
  protected readonly filteredProjects = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();

    if (!query) {
      return [];
    }

    return this.allProjects()
      .filter((item) => {
        const name = item.name.toLowerCase();
        const code = item.code.toLowerCase();
        return name.includes(query) || code.includes(query);
      })
      .slice(0, 6);
  });
  protected readonly visibleSuggestedProjects = computed(() => {
    const currentProjectId = this.project()?.id;

    return this.filteredProjects().filter((item) => item.id !== currentProjectId);
  });

  protected readonly cards = computed(() => {
    const overview = this.committees();

    if (!overview) {
      return [];
    }

    return [overview.copro, overview.copil];
  });

  protected readonly mergedAlerts = computed(() => {
    const overview = this.committees();
    if (!overview) {
      return [];
    }

    const values = [
      ...overview.alerts,
      ...overview.copro.alerts,
      ...overview.copil.alerts
    ];

    return Array.from(new Set(values.filter((item) => Boolean(item.trim()))));
  });

  protected readonly mergedTechnicalErrors = computed(() => {
    const overview = this.committees();
    if (!overview) {
      return [];
    }

    const values = [
      ...overview.technicalErrors,
      ...overview.copro.technicalErrors,
      ...overview.copil.technicalErrors
    ];

    return Array.from(new Set(values.filter((item) => Boolean(item.trim()))));
  });

  constructor() {
    this.loadProjects();
    this.connectRealtime();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const nextProjectId = Number(params.get('id') ?? 0);
      this.projectId.set(nextProjectId);
      this.errorMessage.set('');
      this.committeesError.set('');
      this.project.set(null);
      this.committees.set(null);

      if (nextProjectId > 0) {
        this.isProjectLoading.set(true);
        this.isCommitteesLoading.set(true);
        this.loadProject(nextProjectId);
        this.loadCommittees(nextProjectId);
        return;
      }

      this.isProjectLoading.set(false);
      this.isCommitteesLoading.set(false);
    });
  }

  protected updateSearchTerm(value: string): void {
    this.searchTerm.set(value);
    this.errorMessage.set('');
  }

  protected searchProjectCommittee(): void {
    const query = this.searchTerm().trim().toLowerCase();

    if (!query) {
      this.errorMessage.set('Veuillez saisir le nom du projet.');
      return;
    }

    const exactMatch = this.allProjects().find((item) => {
      const name = item.name.trim().toLowerCase();
      const code = item.code.trim().toLowerCase();
      return name === query || code === query;
    });
    const partialMatch =
      exactMatch ??
      this.allProjects().find((item) => {
        const name = item.name.toLowerCase();
        const code = item.code.toLowerCase();
        return name.includes(query) || code.includes(query);
      });

    if (!partialMatch) {
      this.errorMessage.set('Aucun projet ne correspond a cette recherche.');
      return;
    }

    this.errorMessage.set('');
    this.openProjectCommittee(partialMatch);
  }

  protected openProjectCommittee(project: ProjectItem): void {
    this.searchTerm.set(project.name);
    this.project.set(null);
    this.committees.set(null);
    this.isProjectLoading.set(true);
    this.isCommitteesLoading.set(true);
    void this.router.navigateByUrl(`/projects/${project.id}/committees`);
  }

  protected scoreLabel(value: number | null): string {
    return value === null ? 'Non calcule' : `${Math.round(value)} %`;
  }

  protected frequencyLabel(value: number | null): string {
    return value === null ? 'Non configuree' : `${value} jour${value > 1 ? 's' : ''}`;
  }

  protected numericLabel(value: number | null): string {
    return value === null ? 'Non disponible' : String(value);
  }

  protected dateLabel(value: string): string {
    const normalized = value?.trim();
    if (!normalized) {
      return 'Non disponible';
    }

    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) {
      return normalized;
    }

    return new Intl.DateTimeFormat('fr-FR').format(parsed);
  }

  protected statusLabel(status?: string | null): string {
    const normalized = status?.trim().toUpperCase() ?? '';

    switch (normalized) {
      case 'CONFORME':
        return 'Conforme';
      case 'EN_RETARD':
        return 'En retard';
      case 'NON_CONFIGURE':
        return 'Non configure';
      case 'DOSSIER_INTROUVABLE':
        return 'Dossier introuvable';
      case 'DATE_INTROUVABLE':
        return 'Date introuvable';
      default:
        return normalized ? normalized.replace(/_/g, ' ') : 'Inconnu';
    }
  }

  protected riskLabel(value?: string | null): string {
    const normalized = value?.trim().toUpperCase() ?? '';

    switch (normalized) {
      case 'FAIBLE':
        return 'Faible';
      case 'MODERE':
      case 'MODEREE':
        return 'Modere';
      case 'ELEVE':
      case 'ELEVEE':
        return 'Eleve';
      case 'CRITIQUE':
        return 'Critique';
      default:
        return normalized ? normalized.replace(/_/g, ' ') : 'Inconnu';
    }
  }

  protected statusClass(status?: string | null): string {
    const normalized = status?.trim().toUpperCase() ?? '';

    if (normalized === 'CONFORME') {
      return 'status-badge--conforme';
    }

    if (normalized === 'EN_RETARD') {
      return 'status-badge--retard';
    }

    if (normalized === 'NON_CONFIGURE') {
      return 'status-badge--warning';
    }

    if (normalized === 'DOSSIER_INTROUVABLE' || normalized === 'DATE_INTROUVABLE') {
      return 'status-badge--critical';
    }

    return 'status-badge--neutral';
  }

  protected projectDisplayName(): string {
    const currentProject = this.project();
    const overview = this.committees();

    const code = overview?.projectCode || currentProject?.code || '';
    const name = overview?.projectName || currentProject?.name || '';

    if (code && name) {
      return `${code} - ${name}`;
    }

    return name || code || `Projet #${this.projectId()}`;
  }

  protected scoreTone(score: number | null): string {
    if (score === null) {
      return 'score-card--neutral';
    }

    if (score >= 80) {
      return 'score-card--good';
    }

    if (score >= 50) {
      return 'score-card--medium';
    }

    return 'score-card--critical';
  }

  protected trackCommittee(_: number, item: ProjectCommitteeSummary): string {
    return item.label;
  }

  private loadProject(projectId: number): void {
    this.isProjectLoading.set(true);
    this.errorMessage.set('');

    this.projectManagementService.getProjectById(projectId).subscribe({
      next: (project) => {
        this.project.set(project);
        this.searchTerm.set(project.name);
        this.isProjectLoading.set(false);
      },
      error: (error: Error) => {
        this.isProjectLoading.set(false);
        this.errorMessage.set(error.message);
        void this.router.navigateByUrl('/projects');
      }
    });
  }

  private loadCommittees(projectId: number): void {
    this.isCommitteesLoading.set(true);
    this.committeesError.set('');

    this.projectCommitteeService.getProjectCommittees(projectId).subscribe({
      next: (overview) => {
        this.committees.set(overview);
        this.isCommitteesLoading.set(false);
      },
      error: (error: Error) => {
        this.committeesError.set(error.message);
        this.isCommitteesLoading.set(false);
      }
    });
  }

  private loadProjects(): void {
    this.isProjectsListLoading.set(true);

    this.projectManagementService.refreshProjects().subscribe({
      next: () => {
        this.isProjectsListLoading.set(false);
      },
      error: () => {
        this.isProjectsListLoading.set(false);
      }
    });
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
    if (!this.projectId() || event.projetId !== this.projectId()) {
      return;
    }

    if (
      ![
        'PROJET_UPDATED',
        'SUIVI_COMITE_UPDATED',
        'SCORE_COMITOLOGIE_UPDATED',
        'SCORE_GLOBAL_UPDATED',
        'ALERTES_COMITE_UPDATED'
      ].includes(event.type)
    ) {
      return;
    }

    this.loadProject(this.projectId());
    this.loadCommittees(this.projectId());
  }
}
