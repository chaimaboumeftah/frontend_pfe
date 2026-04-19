import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  DeliverableManagementService,
  DeliverablePhase,
  DeliverableRequirement,
  DeliverableReference,
  DeliverableType
} from '../../services/deliverable-management.service';

@Component({
  selector: 'app-admin-deliverable-edit-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-deliverable-edit-page.component.html',
  styleUrl: './admin-deliverable-edit-page.component.css'
})
export class AdminDeliverableEditPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly deliverableManagementService = inject(DeliverableManagementService);

  protected readonly typeOptions: DeliverableType[] = ['DOCUMENT', 'PRESENTATION', 'PLAN', 'PV', 'ANNEXE'];
  protected readonly phaseOptions: DeliverablePhase[] = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];
  protected readonly requiredOptions: DeliverableRequirement[] = ['YES', 'NO', 'SO'];
  protected errorMessage = '';
  protected isSubmitting = false;
  protected deliverableId: number | null = null;

  protected readonly deliverableForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    type: ['DOCUMENT' as DeliverableType, [Validators.required]],
    phase: ['CADRAGE' as DeliverablePhase, [Validators.required]],
    required: ['YES' as DeliverableRequirement, [Validators.required]],
    description: ['']
  });

  constructor() {
    const rawId = this.route.snapshot.paramMap.get('id');
    this.deliverableId = rawId ? Number(rawId) : null;

    if (!this.deliverableId) {
      this.errorMessage = 'Livrable introuvable.';
      return;
    }

    const currentDeliverable = this.deliverableManagementService
      .deliverables()
      .find((item) => item.id === this.deliverableId);

    if (currentDeliverable) {
      this.fillForm(currentDeliverable);
      return;
    }

    this.deliverableManagementService.getDeliverableById(this.deliverableId).subscribe({
      next: (deliverable) => {
        this.fillForm(deliverable);
      },
      error: (error: Error) => {
        this.errorMessage = error.message;
      }
    });
  }

  protected saveDeliverable(): void {
    if (!this.deliverableId) {
      this.errorMessage = 'Livrable introuvable.';
      return;
    }

    if (this.deliverableForm.invalid) {
      this.deliverableForm.markAllAsTouched();
      this.errorMessage = 'Champs obligatoires manquants.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.deliverableManagementService.updateDeliverable(this.deliverableId, this.deliverableForm.getRawValue()).subscribe({
      next: () => {
        this.isSubmitting = false;
        void this.router.navigateByUrl('/admin/deliverables');
      },
      error: (error: Error) => {
        this.isSubmitting = false;
        this.errorMessage = error.message;
      }
    });
  }

  protected typeLabel(type: DeliverableType): string {
    switch (type) {
      case 'DOCUMENT':
        return 'Document';
      case 'PRESENTATION':
        return 'Presentation';
      case 'PLAN':
        return 'Plan';
      case 'PV':
        return 'PV';
      default:
        return 'Annexe';
    }
  }

  protected phaseLabel(phase: DeliverablePhase): string {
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
        return 'SO (Sans objet)';
    }
  }

  private fillForm(deliverable: DeliverableReference): void {
    this.deliverableForm.reset({
      name: deliverable.name,
      type: deliverable.type,
      phase: deliverable.phase,
      required: deliverable.required,
      description: deliverable.description
    });
  }
}
