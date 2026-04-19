import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

function passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;

  return password && confirmPassword && password !== confirmPassword ? { passwordMismatch: true } : null;
}

@Component({
  selector: 'app-reset-password-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './reset-password-page.component.html',
  styleUrl: './reset-password-page.component.css'
})
export class ResetPasswordPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private errorTimeoutId?: ReturnType<typeof setTimeout>;

  protected loading = false;
  protected errorMessage = '';
  protected successMessage = '';
  protected showPassword = false;

  protected readonly form = this.fb.group(
    {
      token: ['', [Validators.required]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]]
    },
    { validators: passwordMatchValidator }
  );

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { token, password } = this.form.getRawValue();
    this.zone.run(() => {
      this.loading = true;
      this.errorMessage = '';
      this.successMessage = '';
      this.cdr.detectChanges();
    });

    this.authService
      .resetPasswordResponse({ token: token ?? '', motDePasse: password ?? '' })
      .subscribe({
        next: (response) => {
          this.zone.run(() => {
            this.loading = false;

            if (response?.success === false) {
              this.showTemporaryError(response.message === 'Token expire' ? 'Ce code est expire' : response.message);
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = response.message;
            this.cdr.detectChanges();
            setTimeout(() => {
              void this.router.navigateByUrl('/login');
            }, 900);
          });
        },
        error: (error: Error) => {
          this.zone.run(() => {
            this.loading = false;
            this.showTemporaryError(error.message);
            this.cdr.detectChanges();
          });
        }
      });
  }

  private showTemporaryError(message: string): void {
    this.errorMessage = message;

    if (this.errorTimeoutId) {
      clearTimeout(this.errorTimeoutId);
    }

    this.errorTimeoutId = setTimeout(() => {
      this.zone.run(() => {
        this.errorMessage = '';
        this.errorTimeoutId = undefined;
        this.cdr.detectChanges();
      });
    }, 3500);
  }
}
