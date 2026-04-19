import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { CommitteeSettingsService } from '../../services/committee-settings.service';

@Component({
  selector: 'app-admin-committees-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-committees-page.component.html',
  styleUrl: './admin-committees-page.component.css'
})
export class AdminCommitteesPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly committeeSettingsService = inject(CommitteeSettingsService);

  protected feedback = '';
  protected errorMessage = '';
  protected isSubmitting = false;
  protected configId: number | null = null;

  protected readonly committeesForm = this.fb.nonNullable.group({
    coproFrequency: [7, [Validators.required, Validators.min(1)]],
    copilFrequency: [30, [Validators.required, Validators.min(1)]]
  });

  constructor() {
    this.committeeSettingsService.getConfig().subscribe({
      next: (config) => {
        if (!config) {
          return;
        }

        this.configId = config.id;
        this.committeesForm.reset({
          coproFrequency: config.coproFrequency,
          copilFrequency: config.copilFrequency
        });
      },
      error: (error: Error) => {
        this.errorMessage = error.message;
      }
    });
  }

  protected saveConfiguration(): void {
    if (this.committeesForm.invalid) {
      this.committeesForm.markAllAsTouched();
      this.feedback = '';
      this.errorMessage = 'Veuillez renseigner des frequences valides.';
      return;
    }

    this.isSubmitting = true;
    this.feedback = '';
    this.errorMessage = '';

    this.committeeSettingsService
      .saveConfig(this.committeesForm.getRawValue(), this.configId)
      .pipe(finalize(() => {
        this.resetSubmittingState();
      }))
      .subscribe({
        next: (config) => {
          this.configId = config.id;
          this.feedback = 'Parametrage des comites enregistre avec succes.';
          this.errorMessage = '';
        },
        error: (error: Error) => {
          this.feedback = '';
          this.errorMessage = error.message;
        }
      });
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
