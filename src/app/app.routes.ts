import { Routes } from '@angular/router';

import { adminRoleGuard } from './guards/admin-role.guard';
import { authGuard } from './guards/auth.guard';
import { AlertsPageComponent } from './pages/alerts/alerts-page.component';
import { AdminCommitteesPageComponent } from './pages/admin-committees/admin-committees-page.component';
import { AdminDeliverableCreatePageComponent } from './pages/admin-deliverable-create/admin-deliverable-create-page.component';
import { AdminDeliverableDetailPageComponent } from './pages/admin-deliverable-detail/admin-deliverable-detail-page.component';
import { AdminDeliverableEditPageComponent } from './pages/admin-deliverable-edit/admin-deliverable-edit-page.component';
import { ProtectedLayoutComponent } from './layouts/protected-layout/protected-layout.component';
import { AdminDeliverablesPageComponent } from './pages/admin-deliverables/admin-deliverables-page.component';
import { AdminSettingsPageComponent } from './pages/admin-settings/admin-settings-page.component';
import { AdminThresholdsPageComponent } from './pages/admin-thresholds/admin-thresholds-page.component';
import { AdminUserCreatePageComponent } from './pages/admin-user-create/admin-user-create-page.component';
import { AdminUserEditPageComponent } from './pages/admin-user-edit/admin-user-edit-page.component';
import { AdminUsersPageComponent } from './pages/admin-users/admin-users-page.component';
import { DashboardPageComponent } from './pages/dashboard/dashboard-page.component';
import { ForgotPasswordPageComponent } from './pages/forgot-password/forgot-password-page.component';
import { ProjectCreatePageComponent } from './pages/project-create/project-create-page.component';
import { ProjectCommitteesPageComponent } from './pages/project-committees/project-committees-page.component';
import { ProjectArchivesPageComponent } from './pages/project-archives/project-archives-page.component';
import { ProjectDeliverableHistoryPageComponent } from './pages/project-deliverable-history/project-deliverable-history-page.component';
import { ProjectDeliverablesPageComponent } from './pages/project-deliverables/project-deliverables-page.component';
import { ProjectDetailPageComponent } from './pages/project-detail/project-detail-page.component';
import { ProjectEditPageComponent } from './pages/project-edit/project-edit-page.component';
import { ProjectsPageComponent } from './pages/projects/projects-page.component';
import { LoginPageComponent } from './pages/login/login-page.component';
import { ProfilePageComponent } from './pages/profile/profile-page.component';
import { RegisterPageComponent } from './pages/register/register-page.component';
import { ResetPasswordPageComponent } from './pages/reset-password/reset-password-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: LoginPageComponent },
  { path: 'register', component: RegisterPageComponent },
  { path: 'forgot-password', component: ForgotPasswordPageComponent },
  { path: 'reset-password', component: ResetPasswordPageComponent },
  {
    path: '',
    component: ProtectedLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: 'alerts', component: AlertsPageComponent },
      { path: 'dashboard', component: DashboardPageComponent },
      { path: 'profile', component: ProfilePageComponent },
      { path: 'projects/archive', component: ProjectArchivesPageComponent },
      { path: 'projects/committees', component: ProjectCommitteesPageComponent },
      { path: 'projects/:id/committees', component: ProjectCommitteesPageComponent },
      { path: 'projects/deliverables/history/:projectId/:deliverableId', component: ProjectDeliverableHistoryPageComponent },
      { path: 'projects/deliverables', component: ProjectDeliverablesPageComponent },
      { path: 'projects/new', component: ProjectCreatePageComponent },
      { path: 'projects/:id/edit', component: ProjectEditPageComponent },
      { path: 'projects/:id', component: ProjectDetailPageComponent },
      { path: 'projects', component: ProjectsPageComponent },
      { path: 'admin/settings', component: AdminSettingsPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/committees', component: AdminCommitteesPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/thresholds', component: AdminThresholdsPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/deliverables/new', component: AdminDeliverableCreatePageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/deliverables/:id/edit', component: AdminDeliverableEditPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/deliverables/:id', component: AdminDeliverableDetailPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/deliverables', component: AdminDeliverablesPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/users/new', component: AdminUserCreatePageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/users/:id/edit', component: AdminUserEditPageComponent, canActivate: [adminRoleGuard] },
      { path: 'admin/users', component: AdminUsersPageComponent, canActivate: [adminRoleGuard] }
    ]
  },
  { path: '**', redirectTo: 'login' }
];
