import { CommonModule } from '@angular/common';
import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, HostListener, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { API_HOST_URL } from '../../core/api.config';
import { RealtimeEventDto, RealtimePilotageService } from '../../core/services/realtime-pilotage.service';
import { AuthService } from '../../services/auth.service';
import { AlertLevel, AlertService } from '../../services/alert.service';

@Component({
  selector: 'app-header',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './app-header.component.html',
  styleUrl: './app-header.component.css'
})
export class AppHeaderComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly alertService = inject(AlertService);
  private readonly realtimePilotageService = inject(RealtimePilotageService);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly currentUrl = signal(this.router.url);
  private readonly openMenu = signal<'admin' | 'pilotage' | null>(null);
  private readonly alertsOpen = signal(false);

  protected readonly user = this.authService.user;
  protected readonly latestAlerts = this.alertService.latestAlerts;
  protected readonly activeAlertsCount = this.alertService.activeAlertsCount;
  protected readonly isAdmin = computed(() => this.authService.hasRole('ADMIN'));
  protected readonly canAccessPilotage = computed(
    () => this.authService.hasRole('ADMIN') || this.authService.hasRole('PROJECT_MANAGER')
  );
  protected readonly activeSection = computed<'dashboard' | 'admin' | 'pilotage'>(() => {
    const url = this.currentUrl();

    if (url.startsWith('/admin')) {
      return 'admin';
    }

    if (url.startsWith('/projects')) {
      return 'pilotage';
    }

    return 'dashboard';
  });

  constructor() {
    if (this.browser) {
      this.alertService.refreshAlerts().subscribe({
        error: () => {
          return;
        }
      });
      this.connectRealtime();
    }

    this.router.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.openMenu.set(null);
        this.alertsOpen.set(false);
      });
  }

  @HostListener('document:click', ['$event'])
  protected handleDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;

    if (!target?.closest('.topbar')) {
      this.closeMenus();
      this.alertsOpen.set(false);
    }
  }

  protected isMenuOpen(menu: 'admin' | 'pilotage'): boolean {
    return this.openMenu() === menu;
  }

  protected toggleMenu(menu: 'admin' | 'pilotage'): void {
    this.openMenu.update((current) => (current === menu ? null : menu));
  }

  protected closeMenus(): void {
    this.openMenu.set(null);
  }

  protected isAlertsOpen(): boolean {
    return this.alertsOpen();
  }

  protected toggleAlerts(): void {
    this.openMenu.set(null);
    this.alertsOpen.update((open) => !open);
  }

  protected levelLabel(level: AlertLevel): string {
    switch (level) {
      case 'CRITIQUE':
        return 'Critique';
      case 'MAJEURE':
        return 'Majeure';
      case 'AVERTISSEMENT':
        return 'A surveiller';
      default:
        return 'Information';
    }
  }

  protected levelClass(level: AlertLevel): string {
    switch (level) {
      case 'CRITIQUE':
        return 'alert-tag--critique';
      case 'MAJEURE':
        return 'alert-tag--majeure';
      case 'AVERTISSEMENT':
        return 'alert-tag--warning';
      default:
        return 'alert-tag--info';
    }
  }

  protected projectLabel(projectCode: string, projectName: string): string {
    if (projectCode && projectName) {
      return `${projectCode} - ${projectName}`;
    }

    return projectName || projectCode || 'Projet non precise';
  }

  protected logout(): void {
    this.realtimePilotageService.disconnect();
    this.authService.logout();
    void this.router.navigateByUrl('/login');
  }

  private connectRealtime(): void {
    const token = this.authService.token()?.trim();

    if (!token) {
      return;
    }

    this.realtimePilotageService
      .connect(API_HOST_URL, token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => this.handleRealtimeEvent(event),
        error: () => {
          return;
        }
      });
  }

  private handleRealtimeEvent(event: RealtimeEventDto): void {
    if (event.type !== 'ALERTES_COMITE_UPDATED') {
      return;
    }

    this.alertService.refreshAlerts().subscribe({
      error: () => {
        return;
      }
    });
  }
}
