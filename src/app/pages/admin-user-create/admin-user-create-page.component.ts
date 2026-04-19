import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { UserFormData } from '../../models/auth.models';
import { UserManagementService } from '../../services/user-management.service';

const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

@Component({
  selector: 'app-admin-user-create-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-user-create-page.component.html',
  styleUrl: './admin-user-create-page.component.css'
})
export class AdminUserCreatePageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly userManagementService = inject(UserManagementService);

  protected feedback = '';
  protected errorMessage = '';
  protected isSubmitting = false;
  protected showPassword = false;

  protected readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(4)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['' as UserFormData['role'], [Validators.required, Validators.minLength(2)]],
    status: ['ACTIVE' as UserFormData['status'], [Validators.required]],
    department: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(STRONG_PASSWORD_PATTERN)]]
  });

  protected saveUser(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.feedback = '';
    this.errorMessage = '';

    this.userManagementService.createUser(this.userForm.getRawValue()).subscribe({
      next: () => {
        this.feedback = 'Utilisateur cree avec succes.';
        this.isSubmitting = false;
        void this.router.navigateByUrl('/admin/users');
      },
      error: (error: Error) => {
        this.errorMessage = error.message;
        this.isSubmitting = false;
      }
    });
  }
}
