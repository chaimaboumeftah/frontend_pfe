import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { UserFilters, UserListItem } from '../../models/auth.models';
import { UserManagementService } from '../../services/user-management.service';

@Component({
  selector: 'app-admin-users-page',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './admin-users-page.component.html',
  styleUrl: './admin-users-page.component.css'
})
export class AdminUsersPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly userManagementService = inject(UserManagementService);
  private readonly usersState = signal<UserListItem[]>([]);

  protected feedback = '';
  protected errorMessage = '';
  protected readonly userToDelete = signal<UserListItem | null>(null);
  protected readonly users = computed(() => this.usersState());
  protected readonly stats = computed(() => {
    const users = this.usersState();

    return {
      total: users.length,
      active: users.filter((user) => user.status === 'ACTIVE').length,
      admins: users.filter((user) => user.role === 'ADMIN').length,
      inactive: users.filter((user) => user.status === 'INACTIVE').length
    };
  });
  protected readonly recentUsers = computed(() =>
    [...this.usersState()]
      .sort((a, b) => b.id - a.id)
      .slice(0, 2)
  );

  protected readonly filtersForm = this.fb.nonNullable.group({
    search: [''],
    role: ['' as UserFilters['role']],
    status: ['ALL' as UserFilters['status']]
  });

  constructor() {
    this.loadUsers();
    this.filtersForm.valueChanges.subscribe(() => this.loadUsers());
  }

  protected loadUsers(): void {
    this.userManagementService.listUsers(this.filtersForm.getRawValue()).subscribe((users) => {
      this.usersState.set(users);
    });
  }

  protected startCreate(): void {
    void this.router.navigateByUrl('/admin/users/new');
  }

  protected startEdit(user: UserListItem): void {
    void this.router.navigateByUrl(`/admin/users/${user.id}/edit`);
  }

  protected requestDelete(user: UserListItem): void {
    this.userToDelete.set(user);
  }

  protected confirmDelete(): void {
    const user = this.userToDelete();

    if (!user) {
      return;
    }

    this.feedback = '';
    this.errorMessage = '';

    this.userManagementService.deleteUser(user.id).subscribe({
      next: () => {
        this.feedback = `Le compte de ${user.fullName} a ete supprime avec succes.`;
        this.userToDelete.set(null);
        this.loadUsers();
      },
      error: (error: Error) => {
        this.userToDelete.set(null);
        this.errorMessage = error.message;
      }
    });
  }

  protected cancelDelete(): void {
    this.userToDelete.set(null);
  }
}
