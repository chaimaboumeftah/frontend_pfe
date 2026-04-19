export const API_BASE_URL = 'http://localhost:8081/api';
export const API_HOST_URL = API_BASE_URL.replace(/\/api$/, '');

export const AUTH_API_ENDPOINTS = {
  login: `${API_BASE_URL}/auth/login`,
  register: `${API_BASE_URL}/auth/register`,
  forgotPassword: `${API_BASE_URL}/auth/forgot-password`,
  resetPassword: `${API_BASE_URL}/auth/reset-password`
};

export const ADMIN_USERS_API_ENDPOINTS = {
  list: `${API_BASE_URL}/admin/users`,
  create: `${API_BASE_URL}/admin/users`,
  update: (id: number) => `${API_BASE_URL}/admin/users/${id}`,
  delete: (id: number) => `${API_BASE_URL}/admin/users/${id}`
};

export const ADMIN_DELIVERABLES_API_ENDPOINTS = {
  list: `${API_BASE_URL}/admin/livrables`,
  getById: (id: number) => `${API_BASE_URL}/admin/livrables/${id}`,
  create: `${API_BASE_URL}/admin/livrables`,
  update: (id: number) => `${API_BASE_URL}/admin/livrables/${id}`,
  delete: (id: number) => `${API_BASE_URL}/admin/livrables/${id}`,
  byPhase: (phase: string) => `${API_BASE_URL}/admin/livrables/phase/${phase}`
};

export const ADMIN_COMMITTEES_API_ENDPOINTS = {
  getConfig: `${API_BASE_URL}/admin/comites/config`,
  createConfig: `${API_BASE_URL}/admin/comites/config`,
  updateCurrentConfig: `${API_BASE_URL}/admin/comites/config`,
  updateConfig: (id: number) => `${API_BASE_URL}/admin/comites/config/${id}`
};

export const ADMIN_THRESHOLDS_API_ENDPOINTS = {
  getConfig: `${API_BASE_URL}/admin/seuils/config`,
  createConfig: `${API_BASE_URL}/admin/seuils/config`,
  updateConfig: (id: number) => `${API_BASE_URL}/admin/seuils/config/${id}`
};

export const PILOTAGE_ALERTS_API_ENDPOINTS = {
  active: `${API_BASE_URL}/pilotage/projets/comites/alertes`,
  byProject: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/comites/alertes`,
  historyByProject: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/comites/alertes/historique`
};

export const PILOTAGE_PROJECTS_API_ENDPOINTS = {
  list: `${API_BASE_URL}/pilotage/projets`,
  archives: `${API_BASE_URL}/pilotage/projets/archives`,
  deliverableTemplates: `${API_BASE_URL}/pilotage/projets/livrables/modeles`,
  getById: (id: number) => `${API_BASE_URL}/pilotage/projets/${id}`,
  committeesFollowUp: `${API_BASE_URL}/pilotage/projets/comites/suivi`,
  projectCommitteesFollowUp: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/comites/suivi`,
  committeesScore: `${API_BASE_URL}/pilotage/projets/comites/score`,
  projectCommitteesScore: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/comites/score`,
  projectCommitteesMetrics: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/comites/metrics`,
  projectGlobalScore: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/score-global`,
  create: `${API_BASE_URL}/pilotage/projets`,
  update: (id: number) => `${API_BASE_URL}/pilotage/projets/${id}`,
  suspend: (id: number) => `${API_BASE_URL}/pilotage/projets/${id}/suspendre`,
  close: (id: number) => `${API_BASE_URL}/pilotage/projets/${id}/cloturer`,
  deliverables: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/livrables`,
  deliverablesScore: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/livrables/score`,
  createDeliverables: (projectId: number) => `${API_BASE_URL}/pilotage/projets/${projectId}/livrables`,
  updateDeliverable: (projectId: number, id: number) =>
    `${API_BASE_URL}/pilotage/projets/${projectId}/livrables/${id}`,
  deliverableHistory: (projectId: number, id: number) =>
    `${API_BASE_URL}/pilotage/projets/${projectId}/livrables/${id}/historique`,
  updateDeliverableStatus: (projectId: number, id: number) =>
    `${API_BASE_URL}/pilotage/projets/${projectId}/livrables/${id}/statut`
};
