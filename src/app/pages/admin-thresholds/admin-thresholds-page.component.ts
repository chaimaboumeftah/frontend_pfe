import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { ThresholdSettingsService } from '../../services/threshold-settings.service';

@Component({
  selector: 'app-admin-thresholds-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-thresholds-page.component.html',
  styleUrl: './admin-thresholds-page.component.css'
})
export class AdminThresholdsPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly thresholdSettingsService = inject(ThresholdSettingsService);
  private readonly savedState = signal({
    conform: 80,
    watch: 50,
    critical: 0,
    updatedAt: null as string | null
  });

  protected feedback = '';
  protected errorMessage = '';
  protected isSubmitting = false;
  protected isEditMode = true;
  protected configId: number | null = null;

  protected readonly thresholdsForm = this.fb.nonNullable.group({
    conform: [80, [Validators.required, Validators.min(0), Validators.max(100)]],
    watch: [50, [Validators.required, Validators.min(0), Validators.max(100)]],
    critical: [0, [Validators.required, Validators.min(0), Validators.max(100)]]
  });

  protected readonly currentConfiguration = computed(() => this.savedState());

  constructor() {
    this.thresholdSettingsService.getConfig().subscribe({
      next: (config) => {
        if (!config) {
          return;
        }

        this.configId = config.id;
        this.savedState.set({
          conform: config.conform,
          watch: config.watch,
          critical: config.critical,
          updatedAt: config.updatedAt
        });
        this.thresholdsForm.reset({
          conform: config.conform,
          watch: config.watch,
          critical: config.critical
        });
      },
      error: (error: Error) => {
        this.errorMessage = error.message;
      }
    });
  }

  protected saveThresholds(): void {
    if (this.thresholdsForm.invalid) {
      this.thresholdsForm.markAllAsTouched();
      this.feedback = '';
      this.errorMessage = 'Valeur invalide. Les seuils doivent etre compris entre 0 et 100.';
      return;
    }

    const { conform, watch, critical } = this.thresholdsForm.getRawValue();

    if (!(conform > watch && watch > critical)) {
      this.feedback = '';
      this.errorMessage = 'Ordre des seuils incorrect : conforme > a surveiller > critique.';
      return;
    }

    this.isSubmitting = true;
    this.feedback = '';
    this.errorMessage = '';

    this.thresholdSettingsService
      .saveConfig({ conform, watch, critical }, this.configId)
      .pipe(finalize(() => this.resetSubmittingState()))
      .subscribe({
        next: (config) => {
          this.configId = config.id;
          this.savedState.set({
            conform: config.conform,
            watch: config.watch,
            critical: config.critical,
            updatedAt: config.updatedAt
          });
          this.thresholdsForm.reset({
            conform: config.conform,
            watch: config.watch,
            critical: config.critical
          });
          this.feedback = this.isEditMode
            ? 'Modification effectuee avec succes.'
            : 'Seuils enregistres avec succes.';
          this.errorMessage = '';
          this.isEditMode = true;
        },
        error: (error: Error) => {
          this.feedback = '';
          this.errorMessage = error.message;
        }
      });
  }

  protected enableEdit(): void {
    this.isEditMode = true;
    this.feedback = '';
    this.errorMessage = '';
  }

  protected resetForm(): void {
    const current = this.savedState();
    this.thresholdsForm.reset({
      conform: current.conform,
      watch: current.watch,
      critical: current.critical
    });
    this.feedback = '';
    this.errorMessage = '';
  }

  private resetSubmittingState(): void {
    this.isSubmitting = false;
    this.cdr.detectChanges();

    queueMicrotask(() => {
      this.isSubmitting = false;
      this.cdr.detectChanges();
    });
  }
}
