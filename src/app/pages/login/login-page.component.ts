import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.css'
})
export class LoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private errorTimeoutId?: ReturnType<typeof setTimeout>;

  protected isSubmitting = false;
  protected errorMessage = '';
  protected showPassword = false;

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]]
  });

  constructor() {
    if (this.authService.isAuthenticated()) {
      void this.router.navigateByUrl(this.authService.redirectPathForCurrentUser());
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    const { email, password } = this.form.getRawValue();

    this.authService
      .loginResponse({ email, password })
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;

          if (!response?.success || !response?.accessToken) {
            this.showTemporaryError(response?.message || 'Aucun compte trouve avec cet email');
            this.cdr.detectChanges();
            return;
          }

          this.authService.establishSessionFromLoginResponse(response, email);
          this.cdr.detectChanges();
          void this.router.navigateByUrl(this.authService.redirectPathForCurrentUser());
        },
        error: (error: Error) => {
          this.isSubmitting = false;
          this.showTemporaryError(error.message || 'Aucun compte trouve avec cet email');
          this.cdr.detectChanges();
        }
      });
  }

  private showTemporaryError(message: string): void {
    this.errorMessage = message;

    if (this.errorTimeoutId) {
      clearTimeout(this.errorTimeoutId);
    }

    this.errorTimeoutId = setTimeout(() => {
      this.errorMessage = '';
      this.errorTimeoutId = undefined;
      this.cdr.detectChanges();
    }, 3500);
  }
}
