import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  DeliverablePhase,
  DeliverableReference,
  DeliverableRequirement,
  DeliverableManagementService
} from '../../services/deliverable-management.service';
import { ProjectManagementService } from '../../services/project-management.service';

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
  selector: 'app-project-create-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './project-create-page.component.html',
  styleUrl: './project-create-page.component.css'
})
export class ProjectCreatePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly projectManagementService = inject(ProjectManagementService);
  private readonly deliverableManagementService = inject(DeliverableManagementService);

  protected feedback = '';
  protected errorMessage = '';
  protected isSubmitting = false;
  protected readonly showDeliverables = signal(false);
  protected readonly deliverableDrafts = signal<ProjectDeliverableDraft[]>([]);
  protected deliverablesLoading = true;
  protected deliverablesError = '';
  protected readonly deliverableStatusOptions = ['SO', 'OUI', 'NON'];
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
    this.loadDeliverableTemplates();
  }

  protected createProject(): void {
    if (this.projectForm.invalid) {
      this.projectForm.markAllAsTouched();
      this.errorMessage = 'Veuillez renseigner les informations principales du projet.';
      this.feedback = '';
      return;
    }

    this.isSubmitting = true;

    this.projectManagementService.createProject(
      this.projectForm.getRawValue(),
      this.showDeliverables() ? this.mapDeliverableDraftsForRequest() : []
    ).subscribe({
      next: (project) => {
        this.feedback = 'Projet cree avec succes.';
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

  private loadDeliverableTemplates(): void {
    this.deliverablesLoading = true;
    this.deliverablesError = '';

    this.deliverableManagementService.refreshPilotageDeliverables().subscribe({
      next: (items) => {
        this.deliverableDrafts.set(items.map((item) => this.mapReferenceToDraft(item)));
        this.deliverablesLoading = false;
      },
      error: (error: Error) => {
        this.deliverablesLoading = false;
        this.deliverablesError = error.message;
      }
    });
  }

  private mapReferenceToDraft(item: DeliverableReference): ProjectDeliverableDraft {
    return {
      livrableModeleId: item.id,
      name: item.name,
      type: item.type,
      phase: item.phase,
      required: item.required,
      status: 'SO',
      comment: ''
    };
  }

  private mapDeliverableDraftsForRequest() {
    return this.deliverableDrafts().map((draft) => ({
      livrableModeleId: draft.livrableModeleId,
      statut: draft.status,
      commentaire: draft.comment
    }));
  }
}
