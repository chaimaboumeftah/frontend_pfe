import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { API_HOST_URL } from '../../core/api.config';
import {
  deliverableVisualState,
  isDeliverableCompleted,
  isDeliverableInProgress,
  labelDeliverableDecision,
  labelDeliverableRequirement,
  labelProjectStatus,
} from '../../core/business-conventions';
import { RealtimeEventDto, RealtimePilotageService } from '../../core/services/realtime-pilotage.service';
import { AuthService } from '../../services/auth.service';
import { DeliverableManagementService } from '../../services/deliverable-management.service';
import {
  DeliverableScoreLevel,
  ProjectDeliverableItem,
  ProjectDeliverableScore,
  ProjectItem,
  ProjectManagementService,
  ProjectStatus
} from '../../services/project-management.service';

@Component({
  selector: 'app-project-detail-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './project-detail-page.component.html',
  styleUrl: './project-detail-page.component.css'
})
export class ProjectDetailPageComponent {
  private readonly deliverablePhaseOrder = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly deliverableManagementService = inject(DeliverableManagementService);
  private readonly realtimePilotageService = inject(RealtimePilotageService);
  private readonly projectId = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly feedback = signal('');
  protected readonly errorMessage = signal('');
  protected readonly isLoading = signal(true);
  protected readonly isUpdating = signal(false);
  protected readonly isExportMenuOpen = signal(false);
  protected readonly project = signal<ProjectItem | null>(null);
  protected readonly deliverables = signal<ProjectDeliverableItem[]>([]);
  protected readonly deliverablesScore = signal<ProjectDeliverableScore | null>(null);
  protected readonly deliverablesError = signal('');
  protected readonly deliverablesLoading = signal(true);
  protected readonly deliverablesScoreError = signal('');
  protected readonly deliverablesScoreLoading = signal(true);
  protected readonly deliverableStats = computed(() => {
    const items = this.deliverables();
    const total = items.length;
    const completed = items.filter((item) => isDeliverableCompleted(item.status)).length;
    const inProgress = items.filter((item) => isDeliverableInProgress(item.status)).length;
    const lateComments = items.filter((item) => item.comment?.trim()).length;
    const required = items.filter((item) => labelDeliverableRequirement(item.required) === 'Oui').length;

    return {
      total,
      completed,
      inProgress,
      commented: lateComments,
      required,
      completionRate: total ? Math.round((completed / total) * 100) : 0
    };
  });
  protected readonly deliverableGroups = computed(() => {
    const grouped = new Map<string, ProjectDeliverableItem[]>();

    this.deliverables().forEach((item) => {
      const phase = item.phase?.trim().toUpperCase() || 'AUTRE_PHASE';
      const bucket = grouped.get(phase) ?? [];
      bucket.push(item);
      grouped.set(phase, bucket);
    });

    return Array.from(grouped.entries())
      .sort(([phaseA], [phaseB]) => this.compareDeliverablePhases(phaseA, phaseB))
      .map(([phase, items]) => ({
        phase,
        items: items.slice().sort((a, b) => a.name.localeCompare(b.name))
      }));
  });
  protected readonly latestDeliverableNotes = computed(() =>
    this.deliverables()
      .filter((item) => item.comment?.trim() || item.updatedAt?.trim())
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 5)
  );
  protected readonly scoreRules = [
    'Score livrables : (Oui / (Oui + Non)) x 100. Les statuts SO sont exclus du calcul.',
    'Si aucun livrable n est evaluable, le score est fixe a 0%.',
    'Le calcul par phase suit exactement la meme formule, puis le resultat est arrondi a 2 decimales.',
    'Niveau : >= seuil conforme = Conforme, >= seuil a surveiller = A surveiller, sinon = Critique.',
    'Score global projet : (score livrables % + score comitologie %) / 2, arrondi a 2 decimales.'
  ];

  constructor() {
    this.loadProject();
    this.loadDeliverables();
    this.loadDeliverablesScore();
    this.connectRealtime();
  }

  @HostListener('document:click', ['$event'])
  protected handleDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.export-menu')) {
      this.isExportMenuOpen.set(false);
    }
  }

  protected toggleExportMenu(): void {
    this.isExportMenuOpen.update((open) => !open);
  }

  protected exportProjectAsExcel(): void {
    const currentProject = this.project();
    if (!currentProject) {
      return;
    }

    this.isExportMenuOpen.set(false);

    const rows: string[][] = [
      ['Section', 'Champ', 'Valeur'],
      ['Projet', 'Identifiant', String(currentProject.id)],
      ['Projet', 'Nom du projet', currentProject.name],
      ['Projet', 'Chef de projet', currentProject.manager],
      ['Projet', 'Type de projet', currentProject.campaignNature || 'Non renseigne'],
      ['Projet', 'Filiale concernee', currentProject.branchConcerned || 'Non renseignee'],
      ['Projet', 'Projet local/regional/siege', currentProject.projectScope || 'Non renseigne'],
      ['Projet', 'Phase projet', currentProject.projectPhase || 'Non renseignee'],
      ['Projet', 'Date de debut', currentProject.startDate || 'Non renseignee'],
      ['Projet', 'Date de fin', currentProject.targetDate || 'Non renseignee'],
      ['Projet', 'Statut du projet', this.statusLabel(currentProject.status)],
      ['Projet', 'Derniere mise a jour', currentProject.updatedAt || 'Non disponible'],
      ['Projet', 'Taux d avancement', `${this.deliverableStats().completionRate} %`],
      [],
      [
        'Livrables',
        'Nom',
        'Type',
        'Phase',
        'Obligatoire',
        'Statut',
        'Commentaire',
        'Derniere mise a jour'
      ]
    ];

    this.deliverableGroups().forEach((group) => {
      group.items.forEach((deliverable) => {
        rows.push([
          'Livrable',
          deliverable.name,
          deliverable.type,
          this.phaseLabel(group.phase),
          this.requiredLabel(deliverable.required),
          this.deliverableStatusLabel(deliverable.status),
          deliverable.comment || 'Aucun commentaire renseigne.',
          deliverable.updatedAt || 'Non disponible'
        ]);
      });
    });

    const csvContent = '\ufeff' + rows.map((row) => row.map((value = '') => this.escapeCsvCell(value)).join(';')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const filename = this.buildExportFilename(currentProject.name, 'xlsx-compatible.csv');
    this.downloadBlob(blob, filename);
  }

  protected exportProjectAsPdf(): void {
    const currentProject = this.project();
    if (!currentProject) {
      return;
    }

    this.isExportMenuOpen.set(false);

    const popup = window.open('', '_blank', 'width=1200,height=900');
    if (!popup) {
      this.errorMessage.set("L export PDF a ete bloque par le navigateur.");
      this.feedback.set('');
      return;
    }

    const projectRows = [
      ['Identifiant', String(currentProject.id)],
      ['Nom du projet', currentProject.name],
      ['Chef de projet', currentProject.manager],
      ['Type de projet', currentProject.campaignNature || 'Non renseigne'],
      ['Filiale concernee', currentProject.branchConcerned || 'Non renseignee'],
      ['Projet local/regional/siege', currentProject.projectScope || 'Non renseigne'],
      ['Phase projet', currentProject.projectPhase || 'Non renseignee'],
      ['Date de debut', currentProject.startDate || 'Non renseignee'],
      ['Date de fin', currentProject.targetDate || 'Non renseignee'],
      ['Statut du projet', this.statusLabel(currentProject.status)],
      ['Derniere mise a jour', currentProject.updatedAt || 'Non disponible'],
      ['Taux d avancement', `${this.deliverableStats().completionRate} %`]
    ];

    const deliverableSections = this.deliverableGroups()
      .map((group) => {
        const rows = group.items
          .map(
            (deliverable) => `
              <tr>
                <td>${this.escapeHtml(deliverable.name)}</td>
                <td>${this.escapeHtml(deliverable.type)}</td>
                <td>${this.escapeHtml(this.requiredLabel(deliverable.required))}</td>
                <td>${this.escapeHtml(this.deliverableStatusLabel(deliverable.status))}</td>
                <td>${this.escapeHtml(deliverable.comment || 'Aucun commentaire renseigne.')}</td>
                <td>${this.escapeHtml(deliverable.updatedAt || 'Non disponible')}</td>
              </tr>
            `
          )
          .join('');

        return `
          <section class="phase-block">
            <div class="phase-head">
              <h3>${this.escapeHtml(this.phaseLabel(group.phase))}</h3>
              <span>${group.items.length} livrable(s)</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Livrable</th>
                  <th>Type</th>
                  <th>Obligatoire</th>
                  <th>Statut</th>
                  <th>Commentaire</th>
                  <th>Maj</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </section>
        `;
      })
      .join('');

    const html = `
      <!doctype html>
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>${this.escapeHtml(currentProject.name)} - Export projet</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 24px;
              color: #161a1d;
              background: #ffffff;
            }
            h1 {
              margin: 0 0 8px;
              color: #c6071a;
              font-family: "Times New Roman", Times, serif;
            }
            h2 {
              margin: 28px 0 14px;
              color: #161a1d;
              font-family: "Times New Roman", Times, serif;
            }
            .eyebrow {
              color: #c6071a;
              font-size: 12px;
              font-weight: 700;
              letter-spacing: 0.18em;
              text-transform: uppercase;
            }
            .project-grid {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              border: 1px solid #d9dde3;
              border-radius: 18px;
              overflow: hidden;
              margin-top: 18px;
            }
            .project-item {
              padding: 14px 16px;
              border-right: 1px solid #d9dde3;
              border-bottom: 1px solid #d9dde3;
            }
            .project-item:nth-child(3n) {
              border-right: none;
            }
            .project-item span {
              display: block;
              margin-bottom: 4px;
              color: #64748b;
              font-size: 12px;
            }
            .project-item strong {
              display: block;
              font-size: 14px;
            }
            .phase-block {
              margin-top: 16px;
              border: 1px solid #d9dde3;
              border-radius: 18px;
              overflow: hidden;
            }
            .phase-head {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 12px 16px;
              background: #f6f7f9;
            }
            .phase-head h3 {
              margin: 0;
              font-family: "Times New Roman", Times, serif;
            }
            .phase-head span {
              color: #64748b;
              font-size: 12px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
            }
            th, td {
              padding: 12px 14px;
              text-align: left;
              border-top: 1px solid #e5e7eb;
              vertical-align: top;
              font-size: 13px;
            }
            th {
              color: #64748b;
              font-size: 12px;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              background: #ffffff;
            }
            @media print {
              body {
                margin: 12px;
              }
            }
          </style>
        </head>
        <body>
          <span class="eyebrow">Informations du projet</span>
          <h1>${this.escapeHtml(currentProject.name)}</h1>
          <div class="project-grid">
            ${projectRows
              .map(
                ([label, value]) => `
                  <div class="project-item">
                    <span>${this.escapeHtml(label)}</span>
                    <strong>${this.escapeHtml(value)}</strong>
                  </div>
                `
              )
              .join('')}
          </div>
          <h2>Livrables du projet</h2>
          ${deliverableSections}
        </body>
      </html>
    `;

    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    popup.print();
  }

  protected suspendProject(): void {
    const current = this.project();
    if (!current || current.status !== 'EN_COURS' || this.isUpdating()) {
      return;
    }

    this.isUpdating.set(true);
    this.projectManagementService.suspendProject(current.id).subscribe({
      next: (project) => {
        this.project.set(project);
        this.feedback.set('Projet suspendu avec succes.');
        this.errorMessage.set('');
        this.isUpdating.set(false);
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.feedback.set('');
        this.isUpdating.set(false);
      }
    });
  }

  protected resumeProject(): void {
    const current = this.project();
    if (!current || current.status !== 'SUSPENDU' || this.isUpdating()) {
      return;
    }

    this.isUpdating.set(true);
    this.projectManagementService
      .updateProject(
        current.id,
        {
          name: current.name,
          manager: current.manager,
          campaignNature: current.campaignNature,
          branchConcerned: current.branchConcerned,
          projectScope: current.projectScope,
          projectPhase: current.projectPhase,
          startDate: current.startDate,
          targetDate: current.targetDate,
          summary: current.summary
        },
        'EN_COURS'
      )
      .subscribe({
        next: (project) => {
          this.project.set(project);
          this.feedback.set('Projet remis en cours avec succes.');
          this.errorMessage.set('');
          this.isUpdating.set(false);
        },
        error: (error: Error) => {
          this.errorMessage.set(error.message);
          this.feedback.set('');
          this.isUpdating.set(false);
        }
      });
  }

  protected closeProject(): void {
    const current = this.project();
    if (!current || this.isUpdating() || current.status === 'TERMINE') {
      return;
    }

    this.isUpdating.set(true);
    this.projectManagementService.closeProject(current.id).subscribe({
      next: (project) => {
        this.project.set(project);
        this.feedback.set('Projet cloture avec succes.');
        this.errorMessage.set('');
        this.isUpdating.set(false);
        void this.router.navigateByUrl('/projects');
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.feedback.set('');
        this.isUpdating.set(false);
      }
    });
  }

  protected statusLabel(status: ProjectStatus): string {
    return labelProjectStatus(status);
  }

  protected deliverableStatusLabel(status: string): string {
    const normalized = status.trim().toUpperCase();

    switch (normalized) {
      case 'A_FAIRE':
        return 'A faire';
      case 'PLANIFIE':
        return 'Planifie';
      case 'EN_ATTENTE':
        return 'En attente';
      case 'EN_COURS':
        return 'En cours';
      case 'REALISE':
      case 'TERMINE':
        return 'Realise';
      case 'VALIDE':
        return 'Valide';
      case 'REJETE':
        return 'Rejete';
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

  protected requiredLabel(required: string): string {
    return labelDeliverableRequirement(required);
  }

  protected phaseLabel(phase: string): string {
    const normalized = phase.trim().toUpperCase();

    switch (normalized) {
      case 'OPPORTUNITE':
        return 'Opportunite';
      case 'CADRAGE':
        return 'Cadrage';
      case 'EXECUTION':
        return 'Execution';
      case 'CLOTURE':
        return 'Cloture';
      case 'PILOTAGE':
        return 'Pilotage';
      case 'AUTRE_PHASE':
        return 'Autre phase';
      default:
        return phase;
    }
  }

  protected scoreLevelLabel(level: DeliverableScoreLevel): string {
    switch (level) {
      case 'CONFORME':
        return 'Conforme';
      case 'A_SURVEILLER':
        return 'A surveiller';
      case 'CRITIQUE':
        return 'Critique';
      default:
        return 'Non calcule';
    }
  }

  protected scoreLevelClass(level: DeliverableScoreLevel): string {
    switch (level) {
      case 'CONFORME':
        return 'score-badge--conforme';
      case 'A_SURVEILLER':
        return 'score-badge--surveiller';
      case 'CRITIQUE':
        return 'score-badge--critique';
      default:
        return 'score-badge--neutral';
    }
  }

  private buildExportFilename(projectName: string, extension: string): string {
    const safeName = projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `${safeName || 'projet'}-${new Date().toISOString().slice(0, 10)}.${extension}`;
  }

  private escapeCsvCell(value: string): string {
    const normalized = String(value ?? '').replace(/"/g, '""');
    return `"${normalized}"`;
  }

  private escapeHtml(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  private loadProject(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.isExportMenuOpen.set(false);

    this.projectManagementService.getProjectById(this.projectId).subscribe({
      next: (project) => {
        this.project.set(project);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(error.message);
        void this.router.navigateByUrl('/projects');
      }
    });
  }

  private loadDeliverables(): void {
    this.deliverablesLoading.set(true);
    this.deliverablesError.set('');

    forkJoin({
      projectDeliverables: this.projectManagementService.getProjectDeliverables(this.projectId),
      deliverableTemplates: this.deliverableManagementService.refreshPilotageDeliverables()
    }).subscribe({
      next: ({ projectDeliverables, deliverableTemplates }) => {
        const deliverables = this.projectManagementService.mergeDeliverablesWithTemplates(
          this.projectId,
          projectDeliverables,
          deliverableTemplates
        );

        this.deliverables.set(deliverables);
        this.deliverablesLoading.set(false);
      },
      error: (error: Error) => {
        this.deliverablesLoading.set(false);
        this.deliverablesError.set(error.message);
      }
    });
  }

  private loadDeliverablesScore(): void {
    this.deliverablesScoreLoading.set(true);
    this.deliverablesScoreError.set('');

    this.projectManagementService.getProjectDeliverablesScore(this.projectId).subscribe({
      next: (score) => {
        this.deliverablesScore.set(score);
        this.deliverablesScoreLoading.set(false);
      },
      error: (error: Error) => {
        this.deliverablesScoreLoading.set(false);
        this.deliverablesScoreError.set(error.message);
      }
    });
  }

  private compareDeliverablePhases(phaseA: string, phaseB: string): number {
    const indexA = this.deliverablePhaseOrder.indexOf(phaseA);
    const indexB = this.deliverablePhaseOrder.indexOf(phaseB);
    const normalizedIndexA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
    const normalizedIndexB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;

    if (normalizedIndexA !== normalizedIndexB) {
      return normalizedIndexA - normalizedIndexB;
    }

    return phaseA.localeCompare(phaseB);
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
    if (event.projetId !== this.projectId) {
      return;
    }

    if (
      ![
        'PROJET_UPDATED',
        'LIVRABLE_UPDATED',
        'LIVRABLE_STATUT_UPDATED',
        'SCORE_LIVRABLE_UPDATED',
        'SCORE_GLOBAL_UPDATED'
      ].includes(event.type)
    ) {
      return;
    }

    this.loadProject();
    this.loadDeliverables();
    this.loadDeliverablesScore();
  }
}
