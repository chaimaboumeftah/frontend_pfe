import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  DeliverableManagementService,
  DeliverablePhase,
  DeliverableReference,
  DeliverableRequirement,
  DeliverableType
} from '../../services/deliverable-management.service';

@Component({
  selector: 'app-admin-deliverable-detail-page',
  imports: [CommonModule],
  templateUrl: './admin-deliverable-detail-page.component.html',
  styleUrl: './admin-deliverable-detail-page.component.css'
})
export class AdminDeliverableDetailPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly deliverableManagementService = inject(DeliverableManagementService);
  private readonly deliverableId = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly deliverable = signal<DeliverableReference | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly isLoading = signal(true);

  constructor() {
    if (!this.deliverableId) {
      this.errorMessage.set('Livrable introuvable.');
      this.isLoading.set(false);
      return;
    }

    const cached = this.deliverableManagementService.deliverables().find((item) => item.id === this.deliverableId);
    if (cached) {
      this.deliverable.set(cached);
      this.isLoading.set(false);
      return;
    }

    this.deliverableManagementService.getDeliverableById(this.deliverableId).subscribe({
      next: (deliverable) => {
        this.deliverable.set(deliverable);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.errorMessage.set(error.message);
        this.isLoading.set(false);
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
        return 'SO';
    }
  }

  protected goBack(): void {
    void this.router.navigateByUrl('/admin/deliverables');
  }

  protected startEdit(): void {
    if (!this.deliverable()) {
      return;
    }

    void this.router.navigateByUrl(`/admin/deliverables/${this.deliverable()!.id}/edit`);
  }
}
