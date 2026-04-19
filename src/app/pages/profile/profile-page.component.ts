import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.css'
})
export class ProfilePageComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.authService.user;
  protected readonly roleLabel = computed(() =>
    this.user()?.role === 'ADMIN' ? 'Administrateur' : 'Chef de projet'
  );
  protected readonly statusLabel = computed(() =>
    this.user()?.status === 'ACTIVE' ? 'Actif' : 'Inactif'
  );
  protected readonly accessLabel = computed(() =>
    this.user()?.role === 'ADMIN' ? 'Administration et pilotage' : 'Pilotage des projets'
  );
  protected readonly roleShortLabel = computed(() =>
    this.user()?.role === 'ADMIN' ? 'Admin' : 'Chef de projet'
  );
  protected readonly initials = computed(() => {
    const fullName = this.user()?.fullName?.trim() ?? '';

    if (!fullName) {
      return 'UI';
    }

    return fullName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  });

  protected readonly contactItems = computed(() => [
    { label: 'Email', value: this.user()?.email || 'Non renseigne' },
    { label: 'Departement', value: this.user()?.department || 'Non renseigne' },
    { label: 'Role', value: this.roleLabel() },
    { label: 'Statut', value: this.statusLabel() }
  ]);

  protected readonly sessionItems = computed(() => [
    { label: 'Acces actif', value: this.statusLabel(), accent: 'success' },
    { label: 'Perimetre', value: this.accessLabel(), accent: 'neutral' },
    { label: 'Compte', value: this.roleShortLabel(), accent: 'danger' }
  ]);

  protected logout(): void {
    this.authService.logout();
    void this.router.navigateByUrl('/login');
  }
}
