import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { labelProjectStatus } from '../../core/business-conventions';
import { ProjectItem, ProjectManagementService, ProjectStatus } from '../../services/project-management.service';

@Component({
  selector: 'app-projects-page',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './projects-page.component.html',
  styleUrl: './projects-page.component.css'
})
export class ProjectsPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly projectManagementService = inject(ProjectManagementService);

  protected readonly allProjects = this.projectManagementService.projects;
  protected readonly feedback = signal('');
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  protected readonly filtersForm = this.fb.nonNullable.group({
    search: [''],
    status: ['ALL']
  });

  private readonly filtersState = signal(this.filtersForm.getRawValue());
  protected readonly statusOptions: Array<ProjectStatus> = ['EN_COURS', 'SUSPENDU', 'TERMINE'];

  private readonly filteredProjects = computed(() => {
    const filters = this.filtersState();
    const search = filters.search.trim().toLowerCase();

    return this.allProjects().filter((item) => {
      const matchesSearch =
        !search ||
        item.name.toLowerCase().includes(search) ||
        item.code.toLowerCase().includes(search) ||
        item.campaignNature.toLowerCase().includes(search);

      const matchesStatus = filters.status === 'ALL' || item.status === filters.status;
      return matchesSearch && matchesStatus;
    });
  });

  protected readonly projects = computed(() =>
    this.filteredProjects().filter((item) => item.status !== 'TERMINE')
  );

  protected readonly stats = computed(() => {
    const items = this.allProjects();
    return {
      total: items.length,
      active: items.filter((item) => item.status === 'EN_COURS').length,
      suspended: items.filter((item) => item.status === 'SUSPENDU').length,
      closed: items.filter((item) => item.status === 'TERMINE').length
    };
  });

  constructor() {
    this.loadProjects();

    this.filtersForm.valueChanges.subscribe(() => {
      this.filtersState.set(this.filtersForm.getRawValue());
      this.loadProjects();
    });
  }

  protected createProject(): void {
    void this.router.navigateByUrl('/projects/new');
  }

  protected viewProject(project: ProjectItem): void {
    void this.router.navigateByUrl(`/projects/${project.id}`);
  }

  protected statusLabel(status: ProjectStatus): string {
    return labelProjectStatus(status);
  }

  private loadProjects(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.projectManagementService.refreshProjects(this.filtersForm.controls.search.value).subscribe({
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
