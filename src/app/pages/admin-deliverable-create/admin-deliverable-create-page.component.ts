import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import {
  DeliverableManagementService,
  DeliverablePhase,
  DeliverableRequirement,
  DeliverableType
} from '../../services/deliverable-management.service';

@Component({
  selector: 'app-admin-deliverable-create-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-deliverable-create-page.component.html',
  styleUrl: './admin-deliverable-create-page.component.css'
})
export class AdminDeliverableCreatePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly deliverableManagementService = inject(DeliverableManagementService);

  protected feedback = '';
  protected errorMessage = '';
  protected isSubmitting = false;

  protected readonly typeOptions: DeliverableType[] = ['DOCUMENT', 'PRESENTATION', 'PLAN', 'PV', 'ANNEXE'];
  protected readonly phaseOptions: DeliverablePhase[] = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];
  protected readonly requiredOptions: DeliverableRequirement[] = ['YES', 'NO', 'SO'];
  protected readonly deliverableForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    type: ['DOCUMENT' as DeliverableType, [Validators.required]],
    phase: ['CADRAGE' as DeliverablePhase, [Validators.required]],
    required: ['YES' as DeliverableRequirement, [Validators.required]],
    description: ['']
  });

  protected saveDeliverable(): void {
    if (this.deliverableForm.invalid) {
      this.deliverableForm.markAllAsTouched();
      this.feedback = '';
      this.errorMessage = 'Champs obligatoires manquants.';
      return;
    }

    this.isSubmitting = true;
    this.feedback = '';
    this.errorMessage = '';

    this.deliverableManagementService.createDeliverable(this.deliverableForm.getRawValue()).subscribe({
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
}
