import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';

import {
  DeliverablePhase,
  DeliverableReference,
  DeliverableRequirement,
  DeliverableManagementService
} from '../../services/deliverable-management.service';
import { ProjectManagementService, ProjectStatus } from '../../services/project-management.service';

interface ProjectDeliverableDraft {
  livrableModeleId: number;
  name: string;
  type: string;
  phase: string;
  required: DeliverableRequirement;
  status: string;
  comment: string;
}

@Component({
  selector: 'app-project-edit-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './project-edit-page.component.html',
  styleUrl: './project-edit-page.component.css'
})
export class ProjectEditPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly deliverableManagementService = inject(DeliverableManagementService);
  private readonly projectId = Number(this.route.snapshot.paramMap.get('id'));

  protected feedback = '';
  protected errorMessage = '';
  protected isLoading = true;
  protected isSubmitting = false;
  protected currentStatus: ProjectStatus = 'EN_COURS';
  protected readonly showDeliverables = signal(false);
  protected readonly deliverableDrafts = signal<ProjectDeliverableDraft[]>([]);
  protected deliverablesLoading = true;
  protected deliverablesError = '';
  protected readonly deliverableStatusOptions = ['OUI', 'NON', 'SO'];
  protected readonly deliverablePhaseOrder: DeliverablePhase[] = [
    'OPPORTUNITE',
    'CADRAGE',
    'EXECUTION',
    'CLOTURE'
  ];
  protected readonly projectPhaseOptions = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];

  protected readonly projectForm = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    manager: ['', [Validators.required]],
    campaignNature: [''],
    branchConcerned: [''],
    projectScope: [''],
    projectPhase: [''],
    startDate: ['', [Validators.required]],
    targetDate: [''],
    summary: ['', [Validators.minLength(10)]]
  });

  constructor() {
    this.loadProject();
    this.loadDeliverableConfiguration();
  }

  protected saveProject(): void {
    if (this.projectForm.invalid) {
      this.projectForm.markAllAsTouched();
      this.errorMessage = 'Veuillez renseigner les informations principales du projet.';
      this.feedback = '';
      return;
    }

    this.isSubmitting = true;

    this.projectManagementService
      .updateProject(
        this.projectId,
        this.projectForm.getRawValue(),
        this.currentStatus,
        this.showDeliverables() ? this.mapDeliverableDraftsForRequest() : []
      )
      .subscribe({
        next: (project) => {
          this.feedback = 'Projet modifie avec succes.';
          this.errorMessage = '';
          this.isSubmitting = false;
          void this.router.navigateByUrl(`/projects/${project.id}`);
        },
        error: (error: Error) => {
          this.errorMessage = error.message;
          this.feedback = '';
          this.isSubmitting = false;
        }
      });
  }

  protected cancelEdit(): void {
    void this.router.navigateByUrl(`/projects/${this.projectId}`);
  }

  protected hasError(controlName: keyof typeof this.projectForm.controls, errorCode?: string): boolean {
    const control = this.projectForm.controls[controlName];
    if (!control.touched && !control.dirty) {
      return false;
    }

    return errorCode ? control.hasError(errorCode) : control.invalid;
  }

  protected toggleDeliverables(): void {
    this.showDeliverables.update((value) => !value);
  }

  protected phaseLabel(phase: string): string {
    switch (phase) {
      case 'OPPORTUNITE':
        return 'Opportunite';
      case 'CADRAGE':
        return 'Cadrage';
      case 'EXECUTION':
        return 'Execution';
      default:
        return 'Cloture';
    }
  }

  protected requirementLabel(required: DeliverableRequirement): string {
    switch (required) {
      case 'YES':
        return 'Oui';
      case 'NO':
        return 'Non';
      default:
        return 'SO';
    }
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'OUI':
        return 'Oui';
      case 'NON':
        return 'Non';
      default:
        return 'SO';
    }
  }

  protected updateDeliverableStatus(livrableModeleId: number, status: string): void {
    this.deliverableDrafts.update((items) =>
      items.map((item) => (item.livrableModeleId === livrableModeleId ? { ...item, status } : item))
    );
  }

  protected updateDeliverableComment(livrableModeleId: number, comment: string): void {
    this.deliverableDrafts.update((items) =>
      items.map((item) => (item.livrableModeleId === livrableModeleId ? { ...item, comment } : item))
    );
  }

  protected draftsByPhase(phase: DeliverablePhase): ProjectDeliverableDraft[] {
    return this.deliverableDrafts().filter((item) => item.phase === phase);
  }

  private loadProject(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.projectManagementService
      .getProjectById(this.projectId)
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
          queueMicrotask(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (project) => {
          try {
            this.projectForm.patchValue({
              name: project.name ?? '',
              manager: project.manager ?? '',
              campaignNature: project.campaignNature ?? '',
              branchConcerned: project.branchConcerned ?? '',
              projectScope: project.projectScope ?? '',
              projectPhase: project.projectPhase ?? '',
              startDate: project.startDate ?? '',
              targetDate: project.targetDate ?? '',
              summary: project.summary ?? ''
            });
            this.currentStatus = project.status;
          } catch (error) {
            this.errorMessage =
              error instanceof Error ? error.message : 'Chargement du projet incomplet.';
          }
        },
        error: (error: Error) => {
          this.errorMessage = error.message;
          void this.router.navigateByUrl('/projects');
        }
      });
  }

  private loadDeliverableConfiguration(): void {
    this.deliverablesLoading = true;
    this.deliverablesError = '';

    forkJoin({
      templates: this.deliverableManagementService.refreshPilotageDeliverables(),
      projectDeliverables: this.projectManagementService.getProjectDeliverables(this.projectId)
    }).subscribe({
      next: ({ templates, projectDeliverables }) => {
        this.deliverableDrafts.set(
          templates.map((item) => {
            const current = projectDeliverables.find(
              (deliverable) => deliverable.livrableModeleId === item.id
            );

            return {
              livrableModeleId: item.id,
              name: item.name,
              type: item.type,
              phase: item.phase,
              required: item.required,
              status: this.normalizeDraftStatus(current?.status),
              comment: current?.comment || ''
            };
          })
        );
        this.deliverablesLoading = false;
      },
      error: (error: Error) => {
        this.deliverablesLoading = false;
        this.deliverablesError = error.message;
      }
    });
  }

  private mapDeliverableDraftsForRequest() {
    return this.deliverableDrafts().map((draft) => ({
      livrableModeleId: draft.livrableModeleId,
      statut: draft.status,
      commentaire: draft.comment
    }));
  }

  private normalizeDraftStatus(status?: string): string {
    const normalized = status?.trim().toUpperCase();

    if (
      normalized === 'OUI' ||
      normalized === 'YES' ||
      normalized === 'REALISE' ||
      normalized === 'VALIDE' ||
      normalized === 'TERMINE'
    ) {
      return 'OUI';
    }

    if (
      normalized === 'NON' ||
      normalized === 'NO' ||
      normalized === 'NON_REALISE' ||
      normalized === 'REJETE'
    ) {
      return 'NON';
    }

    return 'SO';
  }
}
