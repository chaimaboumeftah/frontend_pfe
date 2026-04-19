import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  DeliverableManagementService,
  DeliverablePhase,
  DeliverableRequirement,
  DeliverableReference,
  DeliverableType
} from '../../services/deliverable-management.service';

@Component({
  selector: 'app-admin-deliverables-page',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './admin-deliverables-page.component.html',
  styleUrl: './admin-deliverables-page.component.css'
})
export class AdminDeliverablesPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly deliverableManagementService = inject(DeliverableManagementService);

  protected readonly allDeliverables = this.deliverableManagementService.deliverables;

  protected readonly deliverableToDelete = signal<DeliverableReference | null>(null);
  protected isLoading = true;
  protected feedback = '';
  protected errorMessage = '';

  protected readonly filtersForm = this.fb.nonNullable.group({
    search: [''],
    phase: ['ALL'],
    type: ['ALL'],
    required: ['ALL']
  });
  private readonly filtersState = signal(this.filtersForm.getRawValue());

  protected readonly deliverables = computed(() => {
    const filters = this.filtersState();
    const search = filters.search.trim().toLowerCase();

    return this.allDeliverables().filter((item) => {
      const matchesSearch =
        !search ||
        item.name.toLowerCase().includes(search) ||
        item.description.toLowerCase().includes(search);

      const matchesPhase = filters.phase === 'ALL' || item.phase === filters.phase;
      const matchesType = filters.type === 'ALL' || item.type === filters.type;
      const matchesRequired =
        filters.required === 'ALL' ||
        item.required === filters.required;

      return matchesSearch && matchesPhase && matchesType && matchesRequired;
    });
  });

  protected readonly typeOptions: DeliverableType[] = ['DOCUMENT', 'PRESENTATION', 'PLAN', 'PV', 'ANNEXE'];
  protected readonly phaseOptions: DeliverablePhase[] = ['OPPORTUNITE', 'CADRAGE', 'EXECUTION', 'CLOTURE'];
  protected readonly requiredOptions: DeliverableRequirement[] = ['YES', 'NO', 'SO'];

  constructor() {
    this.filtersForm.valueChanges.subscribe(() => {
      this.filtersState.set(this.filtersForm.getRawValue());
    });

    this.loadDeliverables();
  }

  protected startCreate(): void {
    void this.router.navigateByUrl('/admin/deliverables/new');
  }

  protected startEdit(item: DeliverableReference): void {
    void this.router.navigateByUrl(`/admin/deliverables/${item.id}/edit`);
  }

  protected showDetails(item: DeliverableReference): void {
    void this.router.navigateByUrl(`/admin/deliverables/${item.id}`);
  }

  protected requestDelete(item: DeliverableReference): void {
    this.deliverableToDelete.set(item);
  }

  protected confirmDelete(): void {
    const target = this.deliverableToDelete();

    if (!target) {
      return;
    }

    this.deliverableManagementService.deleteDeliverable(target.id).subscribe({
      next: () => {
        this.deliverableToDelete.set(null);
        this.feedback = 'Livrable supprime avec succes.';
        this.errorMessage = '';
      },
      error: (error: Error) => {
        this.deliverableToDelete.set(null);
        this.errorMessage = error.message;
        this.feedback = '';
      }
    });
  }

  protected cancelDelete(): void {
    this.deliverableToDelete.set(null);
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

  private loadDeliverables(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.deliverableManagementService.refreshDeliverables().subscribe({
      next: () => {
        this.isLoading = false;
      },
      error: (error: Error) => {
        this.isLoading = false;
        this.errorMessage = error.message;
      }
    });
  }
}
