import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'alerts',
    renderMode: RenderMode.Server
  },
  {
    path: 'profile',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/settings',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/committees',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/thresholds',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/deliverables/:id/edit',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/deliverables/:id',
    renderMode: RenderMode.Server
  },
  {
    path: 'admin/users/:id/edit',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/archive',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/committees',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/:id/committees',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/deliverables',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/deliverables/history/:projectId/:deliverableId',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/new',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/:id/edit',
    renderMode: RenderMode.Server
  },
  {
    path: 'projects/:id',
    renderMode: RenderMode.Server
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
