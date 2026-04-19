import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth.service';

const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

// Valide que les deux champs mot de passe sont identiques.
function passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;

  return password && confirmPassword && password !== confirmPassword ? { passwordMismatch: true } : null;
}

@Component({
  selector: 'app-register-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register-page.component.html',
  styleUrl: './register-page.component.css'
})
export class RegisterPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private messageTimeoutId?: ReturnType<typeof setTimeout>;

  protected loading = false;
  protected errorMessage = '';
  protected successMessage = '';
  protected showPassword = true;

  protected readonly form = this.fb.group(
    {
      fullName: ['', [Validators.required, Validators.minLength(4)]],
      email: ['', [Validators.required, Validators.email]],
      role: ['', [Validators.required, Validators.minLength(2)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(STRONG_PASSWORD_PATTERN)]],
      confirmPassword: ['', [Validators.required]]
    },
    { validators: passwordMatchValidator }
  );

  protected submit(): void {
    if (this.form.invalid) {
      this.showTemporaryError('Veuillez corriger les champs obligatoires avant de continuer.');
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    const { fullName, email, role, password } = this.form.getRawValue();

    const normalizedRole = (role ?? '').trim();
    const derivedDepartment =
      normalizedRole.toUpperCase().includes('ADMIN') ? 'Administration' : 'Pilotage des Projets';

    this.authService
      .register({
        fullName: fullName ?? '',
        email: email ?? '',
        department: derivedDepartment,
        password: password ?? '',
        role: normalizedRole
      })
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: () => {
          this.showTemporarySuccess('Compte cree avec succes. Vous pouvez maintenant vous connecter.');
          this.cdr.detectChanges();
          setTimeout(() => {
            void this.router.navigateByUrl('/login');
          }, 900);
        },
        error: (error: Error) => {
          this.showTemporaryError(error.message || 'Inscription impossible.');
          this.cdr.detectChanges();
        }
      });
  }

  private showTemporaryError(message: string): void {
    this.clearPendingMessageTimeout();
    this.successMessage = '';
    this.errorMessage = message;
    this.queueMessageClear();
  }

  private showTemporarySuccess(message: string): void {
    this.clearPendingMessageTimeout();
    this.errorMessage = '';
    this.successMessage = message;
    this.queueMessageClear();
  }

  private queueMessageClear(): void {
    this.messageTimeoutId = setTimeout(() => {
      this.errorMessage = '';
      this.successMessage = '';
      this.messageTimeoutId = undefined;
      this.cdr.detectChanges();
    }, 3500);
  }

  private clearPendingMessageTimeout(): void {
    if (this.messageTimeoutId) {
      clearTimeout(this.messageTimeoutId);
      this.messageTimeoutId = undefined;
    }
  }
}
