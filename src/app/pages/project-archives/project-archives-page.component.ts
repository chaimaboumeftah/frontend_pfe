import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { ProjectManagementService } from '../../services/project-management.service';

@Component({
  selector: 'app-project-archives-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './project-archives-page.component.html',
  styleUrl: './project-archives-page.component.css'
})
export class ProjectArchivesPageComponent {
  private readonly router = inject(Router);
  private readonly projectManagementService = inject(ProjectManagementService);

  protected readonly archivedProjects = this.projectManagementService.archivedProjects;
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  constructor() {
    this.loadProjects();
  }

  protected viewProject(projectId: number): void {
    void this.router.navigateByUrl(`/projects/${projectId}`);
  }

  private loadProjects(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.projectManagementService.refreshArchivedProjects().subscribe({
      next: () => {
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(error.message);
      }
    });
  }
}
