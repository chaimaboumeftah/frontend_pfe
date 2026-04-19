import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { AlertLevel, AlertService } from '../../services/alert.service';

@Component({
  selector: 'app-alerts-page',
  imports: [CommonModule],
  templateUrl: './alerts-page.component.html',
  styleUrl: './alerts-page.component.css'
})
export class AlertsPageComponent {
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly alertService = inject(AlertService);

  protected readonly isLoading = signal(true);
  protected readonly alerts = this.alertService.activeAlerts;
  protected readonly groupedAlerts = computed(() =>
    this.alerts()
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  );

  constructor() {
    this.alertService.refreshAlerts().subscribe({
      next: () => this.isLoading.set(false),
      error: () => this.isLoading.set(false)
    });
  }

  protected goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }

    void this.router.navigateByUrl('/dashboard');
  }

  protected levelLabel(level: AlertLevel): string {
    switch (level) {
      case 'CRITIQUE':
        return 'Critique';
      case 'MAJEURE':
        return 'Majeure';
      case 'AVERTISSEMENT':
        return 'A surveiller';
      default:
        return 'Information';
    }
  }

  protected levelClass(level: AlertLevel): string {
    switch (level) {
      case 'CRITIQUE':
        return 'alert-level--critique';
      case 'MAJEURE':
        return 'alert-level--majeure';
      case 'AVERTISSEMENT':
        return 'alert-level--warning';
      default:
        return 'alert-level--info';
    }
  }

  protected projectLabel(projectCode: string, projectName: string): string {
    if (projectCode && projectName) {
      return `${projectCode} - ${projectName}`;
    }

    return projectName || projectCode || 'Projet non precise';
  }
}
