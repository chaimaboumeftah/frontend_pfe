import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Params, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { ProjectManagementService, ProjectDeliverableItem, ProjectItem } from '../../services/project-management.service';
import {
  ProjectDeliverableHistoryEntry,
  ProjectDeliverableHistoryService
} from '../../services/project-deliverable-history.service';

interface ProjectDeliverableSnapshotItem {
  deliverable: ProjectDeliverableItem;
  status: string;
  comment: string;
  plannedDate: string;
  completionDate: string;
  changedOnSelectedDate: boolean;
}

interface ProjectDeliverableDateHistoryItem extends ProjectDeliverableHistoryEntry {
  deliverableName: string;
  deliverableType: string;
  deliverablePhase: string;
  deliverableRequired: string;
}

@Component({
  selector: 'app-project-deliverable-history-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './project-deliverable-history-page.component.html',
  styleUrl: './project-deliverable-history-page.component.css'
})
export class ProjectDeliverableHistoryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly projectDeliverableHistoryService = inject(ProjectDeliverableHistoryService);
  private readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  private readonly deliverableId = Number(this.route.snapshot.paramMap.get('deliverableId'));
  private readonly historyDate = this.route.snapshot.queryParamMap.get('historyDate') ?? '';
  private readonly phaseOrder = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];

  protected readonly isDateSnapshotMode = Boolean(this.historyDate);
  protected readonly selectedHistoryDate = this.historyDate;
  protected readonly isLoading = signal(true);
  protected readonly isExportMenuOpen = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly project = signal<ProjectItem | null>(null);
  protected readonly deliverable = signal<ProjectDeliverableItem | null>(null);
  protected readonly historyEntries = signal<ProjectDeliverableHistoryEntry[]>([]);
  protected readonly deliverableSnapshots = signal<ProjectDeliverableSnapshotItem[]>([]);
  protected readonly dateHistoryEntries = signal<ProjectDeliverableDateHistoryItem[]>([]);
  protected readonly returnQueryParams: Params = this.route.snapshot.queryParams;
  protected readonly returnNavigationState =
    typeof window !== 'undefined' ? (window.history.state ?? {}) : {};
  protected readonly snapshotGroups = computed(() => {
    const items = this.deliverableSnapshots();
    const knownGroups = this.phaseOrder
      .map((phase) => ({
        phase,
        items: items.filter((item) => item.deliverable.phase === phase)
      }))
      .filter((group) => group.items.length > 0);

    const extraPhases = Array.from(
      new Set(items.map((item) => item.deliverable.phase).filter((phase) => !this.phaseOrder.includes(phase)))
    );

    return [
      ...knownGroups,
      ...extraPhases.map((phase) => ({
        phase,
        items: items.filter((item) => item.deliverable.phase === phase)
      }))
    ];
  });
  protected readonly dateHistoryGroups = computed(() => {
    const items = this.dateHistoryEntries();
    const knownGroups = this.phaseOrder
      .map((phase) => ({
        phase,
        items: items.filter((item) => item.deliverablePhase === phase)
      }))
      .filter((group) => group.items.length > 0);

    const extraPhases = Array.from(
      new Set(items.map((item) => item.deliverablePhase).filter((phase) => !this.phaseOrder.includes(phase)))
    );

    return [
      ...knownGroups,
      ...extraPhases.map((phase) => ({
        phase,
        items: items.filter((item) => item.deliverablePhase === phase)
      }))
    ];
  });

  constructor() {
    this.loadPage();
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

  protected projectStatusLabel(status: string): string {
    switch (status) {
      case 'TERMINE':
        return 'Cloture';
      case 'SUSPENDU':
        return 'Suspendu';
      default:
        return 'En cours';
    }
  }

  protected deliverableStatusLabel(status: string): string {
    const normalized = status.trim().toUpperCase();

    switch (normalized) {
      case 'OUI':
      case 'YES':
        return 'Oui';
      case 'NON':
      case 'NO':
        return 'Non';
      case 'SO':
      case 'NON_APPLICABLE':
        return 'SO';
      case 'A_FAIRE':
        return 'A faire';
      case 'EN_ATTENTE':
        return 'En attente';
      case 'EN_COURS':
        return 'En cours';
      case 'REALISE':
      case 'TERMINE':
        return 'Realise';
      default:
        return normalized.replace(/_/g, ' ');
    }
  }

  protected deliverableStatusClass(status: string): string {
    const normalized = status.trim().toUpperCase();

    if (['REALISE', 'TERMINE', 'VALIDE', 'OUI', 'YES'].includes(normalized)) {
      return 'closed';
    }

    if (['EN_COURS', 'EN_ATTENTE'].includes(normalized)) {
      return 'active';
    }

    if (['NON_REALISE', 'NON', 'NO'].includes(normalized)) {
      return 'warning';
    }

    if (['SO', 'NON_APPLICABLE'].includes(normalized)) {
      return 'neutral';
    }

    return '';
  }

  protected requiredLabel(required: string): string {
    const normalized = required.trim().toUpperCase();

    if (['OUI', 'YES'].includes(normalized)) {
      return 'Oui';
    }

    if (['NON', 'NO'].includes(normalized)) {
      return 'Non';
    }

    return 'SO';
  }

  protected phaseLabel(phase: string): string {
    switch (phase?.trim().toUpperCase()) {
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

  protected exportSnapshotAsExcel(): void {
    if (!this.isDateSnapshotMode || !this.project() || !this.deliverableSnapshots().length) {
      return;
    }

    this.isExportMenuOpen.set(false);

    const rows = [
      [
        'Phase',
        'Livrable',
        'Type',
        'Obligatoire',
        'Statut',
        'Commentaire',
        'Date prevue',
        'Date realisation',
        'Modifie le ' + this.selectedHistoryDate
      ],
      ...this.snapshotGroups().flatMap((group) =>
        group.items.map((item) => [
          this.phaseLabel(group.phase),
          item.deliverable.name,
          item.deliverable.type,
          this.requiredLabel(item.deliverable.required),
          this.deliverableStatusLabel(item.status),
          item.comment || 'Aucun commentaire',
          item.plannedDate || 'Non renseignee',
          item.completionDate || 'Non renseignee',
          item.changedOnSelectedDate ? 'Oui' : 'Non'
        ])
      )
    ];

    const csvContent =
      '\uFEFF' +
      rows
        .map((row) =>
          row
            .map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`)
            .join(';')
        )
        .join('\r\n');

    const projectCode = this.project()!.code || `PRJ-${this.project()!.id}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `livrables-${projectCode}-${this.selectedHistoryDate}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  protected exportSnapshotAsPdf(): void {
    if (!this.isDateSnapshotMode || !this.project() || !this.deliverableSnapshots().length) {
      return;
    }

    this.isExportMenuOpen.set(false);

    const currentProject = this.project()!;
    const deliverableSections = this.snapshotGroups()
      .map((group) => {
        const rows = group.items
          .map(
            (item) => `
              <tr>
                <td>${this.escapeHtml(item.deliverable.name)}</td>
                <td>${this.escapeHtml(item.deliverable.type)}</td>
                <td>${this.escapeHtml(this.requiredLabel(item.deliverable.required))}</td>
                <td>${this.escapeHtml(this.deliverableStatusLabel(item.status))}</td>
                <td>${this.escapeHtml(item.comment || 'Aucun commentaire')}</td>
                <td>${this.escapeHtml(item.plannedDate || 'Non renseignee')}</td>
                <td>${this.escapeHtml(item.completionDate || 'Non renseignee')}</td>
                <td>${item.changedOnSelectedDate ? 'Oui' : 'Non'}</td>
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
                  <th>Date prevue</th>
                  <th>Date realisation</th>
                  <th>Modifie le ${this.escapeHtml(this.selectedHistoryDate)}</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </section>
        `;
      })
      .join('');

    const popup = window.open('', '_blank', 'width=1200,height=900');
    if (!popup) {
      this.errorMessage.set("L export PDF a ete bloque par le navigateur.");
      return;
    }

    const html = `
      <!doctype html>
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>${this.escapeHtml(currentProject.name)} - Livrables au ${this.escapeHtml(this.selectedHistoryDate)}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 24px; color: #161a1d; background: #fff; }
            h1 { margin: 0 0 8px; color: #c6071a; font-family: "Times New Roman", Times, serif; }
            p { color: #64748b; }
            .eyebrow { color: #c6071a; font-size: 12px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; }
            .summary { margin: 0 0 18px; }
            .phase-block { margin-top: 16px; border: 1px solid #d9dde3; border-radius: 18px; overflow: hidden; }
            .phase-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #f6f7f9; }
            .phase-head h3 { margin: 0; font-family: "Times New Roman", Times, serif; }
            .phase-head span { color: #64748b; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 12px 14px; text-align: left; border-top: 1px solid #e5e7eb; vertical-align: top; font-size: 13px; }
            th { color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
          </style>
        </head>
        <body>
          <div class="summary">
            <span class="eyebrow">Informations du projet</span>
            <h1>${this.escapeHtml(currentProject.code)} - ${this.escapeHtml(currentProject.name)}</h1>
            <p>Chef de projet : ${this.escapeHtml(currentProject.manager)} | Etat des livrables au ${this.escapeHtml(this.selectedHistoryDate)}</p>
          </div>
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

  protected scrollToDateHistory(): void {
    if (typeof document === 'undefined') {
      return;
    }

    document.getElementById('date-history-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  private escapeHtml(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private loadPage(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.projectManagementService.getProjectById(this.projectId).subscribe({
      next: (project) => {
        this.project.set(project);
        if (this.isDateSnapshotMode) {
          this.loadDateSnapshot();
          return;
        }

        this.loadDeliverable();
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.isLoading.set(false);
      }
    });
  }

  private loadDeliverable(): void {
    this.projectManagementService.getProjectDeliverables(this.projectId).subscribe({
      next: (deliverables) => {
        this.deliverable.set(deliverables.find((item) => item.id === this.deliverableId) ?? null);

        if (!this.deliverable()) {
          this.errorMessage.set('Livrable introuvable.');
          this.isLoading.set(false);
          return;
        }

        this.loadHistory();
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.isLoading.set(false);
      }
    });
  }

  private loadHistory(): void {
    this.projectDeliverableHistoryService.getHistory(this.projectId, this.deliverableId).subscribe({
      next: (entries) => {
        this.historyEntries.set(
          this.historyDate
            ? entries.filter((entry) => entry.updatedAt.includes(this.historyDate))
            : entries
        );
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.isLoading.set(false);
      }
    });
  }

  private loadDateSnapshot(): void {
    this.projectManagementService.getProjectDeliverables(this.projectId).subscribe({
      next: (deliverables) => {
        this.deliverable.set(deliverables.find((item) => item.id === this.deliverableId) ?? null);

        if (!deliverables.length) {
          this.deliverableSnapshots.set([]);
          this.dateHistoryEntries.set([]);
          this.isLoading.set(false);
          return;
        }

        forkJoin(
          deliverables.map((deliverable) =>
            this.projectDeliverableHistoryService.getHistory(this.projectId, deliverable.id)
          )
        ).subscribe({
          next: (historyGroups) => {
            const snapshots = deliverables.map((deliverable, index) =>
              this.buildSnapshot(deliverable, historyGroups[index] ?? [])
            );

            const dateEntries = deliverables.flatMap((deliverable, index) =>
              (historyGroups[index] ?? [])
                .filter((entry) => this.isSameSelectedDate(entry.updatedAt))
                .map((entry) => ({
                  ...entry,
                  deliverableName: deliverable.name,
                  deliverableType: deliverable.type,
                  deliverablePhase: deliverable.phase,
                  deliverableRequired: deliverable.required
                }))
            );

            this.deliverableSnapshots.set(snapshots);
            this.dateHistoryEntries.set(
              dateEntries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            );
            this.isLoading.set(false);
          },
          error: (error: Error) => {
            this.errorMessage.set(error.message);
            this.isLoading.set(false);
          }
        });
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.isLoading.set(false);
      }
    });
  }

  private buildSnapshot(
    deliverable: ProjectDeliverableItem,
    historyEntries: ProjectDeliverableHistoryEntry[]
  ): ProjectDeliverableSnapshotItem {
    let status = deliverable.status;
    let comment = deliverable.comment;
    let plannedDate = deliverable.plannedDate;
    let completionDate = deliverable.completionDate;

    const sortedEntries = [...historyEntries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    for (const entry of sortedEntries) {
      if (this.isAfterSelectedDate(entry.updatedAt)) {
        status = entry.previousStatus;
        comment = entry.previousComment;
        plannedDate = entry.previousPlannedDate;
        completionDate = entry.previousCompletionDate;
      }
    }

    return {
      deliverable,
      status,
      comment,
      plannedDate,
      completionDate,
      changedOnSelectedDate: sortedEntries.some((entry) => this.isSameSelectedDate(entry.updatedAt))
    };
  }

  private isSameSelectedDate(value: string): boolean {
    return Boolean(value) && value.slice(0, 10) === this.selectedHistoryDate;
  }

  private isAfterSelectedDate(value: string): boolean {
    return Boolean(value) && value.slice(0, 10) > this.selectedHistoryDate;
  }
}
