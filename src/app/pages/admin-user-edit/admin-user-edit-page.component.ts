import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { UserFormData } from '../../models/auth.models';
import { UserManagementService } from '../../services/user-management.service';

const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

@Component({
  selector: 'app-admin-user-edit-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-user-edit-page.component.html',
  styleUrl: './admin-user-edit-page.component.css'
})
export class AdminUserEditPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly userManagementService = inject(UserManagementService);

  protected errorMessage = '';
  protected isSubmitting = false;
  protected userId: number | null = null;
  protected showPassword = false;

  protected readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(4)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['' as UserFormData['role'], [Validators.required, Validators.minLength(2)]],
    status: ['ACTIVE' as UserFormData['status'], [Validators.required]],
    department: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.minLength(8), Validators.pattern(STRONG_PASSWORD_PATTERN)]]
  });

  constructor() {
    const rawId = this.route.snapshot.paramMap.get('id');
    this.userId = rawId ? Number(rawId) : null;

    const currentUsers = this.userManagementService.users();
    const selectedUser = currentUsers.find((user) => user.id === this.userId);

    if (!selectedUser) {
      this.userManagementService.refreshUsers().subscribe({
        next: (users) => {
          const fetchedUser = users.find((user) => user.id === this.userId);

          if (!fetchedUser) {
            this.errorMessage = 'Utilisateur introuvable.';
            return;
          }

          this.fillForm(fetchedUser);
        },
        error: (error: Error) => {
          this.errorMessage = error.message;
        }
      });

      return;
    }

    this.fillForm(selectedUser);
  }

  protected saveUser(): void {
    if (!this.userId) {
      this.errorMessage = 'Utilisateur introuvable.';
      return;
    }

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.userManagementService.updateUser(this.userId, this.userForm.getRawValue()).subscribe({
      next: () => {
        this.isSubmitting = false;
        void this.router.navigateByUrl('/admin/users');
      },
      error: (error: Error) => {
        this.errorMessage = error.message;
        this.isSubmitting = false;
      }
    });
  }

  private fillForm(user: UserFormData): void {
    this.userForm.reset({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      department: user.department,
      password: ''
    });
  }
}
