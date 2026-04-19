import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { UserManagementService } from '../../services/user-management.service';

@Component({
  selector: 'app-dashboard-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.css'
})
export class DashboardPageComponent {
  private readonly authService = inject(AuthService);
  private readonly userManagementService = inject(UserManagementService);

  protected readonly user = this.authService.user;
  protected readonly isAdmin = computed(() => this.authService.hasRole('ADMIN'));
  protected readonly adminStats = computed(() => {
    const users = this.userManagementService.users();

    return {
      totalUsers: users.length,
      activeUsers: users.filter((user) => user.status === 'ACTIVE').length,
      inactiveUsers: users.filter((user) => user.status === 'INACTIVE').length,
      admins: users.filter((user) => user.role === 'ADMIN').length
    };
  });
  protected readonly adminHighlights = computed(() =>
    this.userManagementService
      .users()
      .slice()
      .sort((a, b) => b.id - a.id)
      .slice(0, 3)
  );

  constructor() {
    if (this.isAdmin()) {
      this.userManagementService.refreshUsers().subscribe({
        error: () => undefined
      });
    }
  }
}
