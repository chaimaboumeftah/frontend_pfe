export type CanonicalUserRole = 'ADMIN' | 'PROJECT_MANAGER';
export type CanonicalUserStatus = 'ACTIVE' | 'INACTIVE';
export type CanonicalProjectStatus = 'EN_COURS' | 'SUSPENDU' | 'TERMINE';
export type CanonicalDeliverableDecision = 'OUI' | 'NON' | 'SO';
export type CanonicalDeliverableRequirement = 'YES' | 'NO' | 'SO';

export function normalizeUserRole(value: string | null | undefined): CanonicalUserRole {
  return value?.trim().toUpperCase().includes('ADMIN') ? 'ADMIN' : 'PROJECT_MANAGER';
}

export function labelUserRole(value: string | null | undefined): string {
  return normalizeUserRole(value) === 'ADMIN' ? 'Administrateur' : 'Chef de projet';
}

export function departmentForRole(value: string | null | undefined): string {
  return normalizeUserRole(value) === 'ADMIN' ? 'Administration' : 'Pilotage des Projets';
}

export function normalizeUserStatus(value: string | boolean | null | undefined): CanonicalUserStatus {
  if (typeof value === 'boolean') {
    return value ? 'ACTIVE' : 'INACTIVE';
  }

  const normalized = value?.trim().toUpperCase() ?? '';
  return normalized === 'ACTIVE' || normalized === 'ACTIF' ? 'ACTIVE' : 'INACTIVE';
}

export function labelUserStatus(value: string | boolean | null | undefined): string {
  return normalizeUserStatus(value) === 'ACTIVE' ? 'Actif' : 'Inactif';
}

export function mapUserStatusForRequest(value: CanonicalUserStatus): 'ACTIF' | 'INACTIF' {
  return value === 'ACTIVE' ? 'ACTIF' : 'INACTIF';
}

export function normalizeProjectStatus(value: string | null | undefined): CanonicalProjectStatus {
  const normalized = value?.trim().toUpperCase() ?? '';

  if (normalized === 'SUSPENDU') {
    return 'SUSPENDU';
  }

  if (['TERMINE', 'CLOTURE', 'CLOTURÉ', 'CLOSED'].includes(normalized)) {
    return 'TERMINE';
  }

  return 'EN_COURS';
}

export function labelProjectStatus(value: string | null | undefined): string {
  switch (normalizeProjectStatus(value)) {
    case 'SUSPENDU':
      return 'Suspendu';
    case 'TERMINE':
      return 'Cloture';
    default:
      return 'En cours';
  }
}

export function normalizeDeliverableDecision(value: string | null | undefined): CanonicalDeliverableDecision {
  const normalized = value?.trim().toUpperCase() ?? '';

  if (['OUI', 'YES', 'REALISE', 'TERMINE', 'VALIDE'].includes(normalized)) {
    return 'OUI';
  }

  if (['NON', 'NO', 'NON_REALISE', 'REJETE'].includes(normalized)) {
    return 'NON';
  }

  return 'SO';
}

export function labelDeliverableDecision(value: string | null | undefined): string {
  switch (normalizeDeliverableDecision(value)) {
    case 'OUI':
      return 'Oui';
    case 'NON':
      return 'Non';
    default:
      return 'SO';
  }
}

export function normalizeDeliverableRequirement(
  value: string | boolean | null | undefined
): CanonicalDeliverableRequirement {
  if (typeof value === 'boolean') {
    return value ? 'YES' : 'NO';
  }

  const normalized = value?.trim().toUpperCase() ?? '';

  if (['YES', 'OUI', 'TRUE'].includes(normalized)) {
    return 'YES';
  }

  if (['NO', 'NON', 'FALSE'].includes(normalized)) {
    return 'NO';
  }

  return 'SO';
}

export function labelDeliverableRequirement(value: string | boolean | null | undefined): string {
  switch (normalizeDeliverableRequirement(value)) {
    case 'YES':
      return 'Oui';
    case 'NO':
      return 'Non';
    default:
      return 'SO';
  }
}

export function isDeliverableCompleted(value: string | null | undefined): boolean {
  const normalized = value?.trim().toUpperCase() ?? '';
  return ['REALISE', 'TERMINE', 'VALIDE', 'OUI', 'YES'].includes(normalized);
}

export function isDeliverableInProgress(value: string | null | undefined): boolean {
  const normalized = value?.trim().toUpperCase() ?? '';
  return ['EN_COURS', 'EN_ATTENTE', 'PLANIFIE'].includes(normalized);
}

export function deliverableVisualState(
  value: string | null | undefined
): 'closed' | 'active' | 'warning' | 'neutral' | '' {
  const normalized = value?.trim().toUpperCase() ?? '';

  if (isDeliverableCompleted(normalized)) {
    return 'closed';
  }

  if (isDeliverableInProgress(normalized)) {
    return 'active';
  }

  if (['REJETE', 'NON_REALISE', 'NON', 'NO'].includes(normalized)) {
    return 'warning';
  }

  if (['SO', 'NON_APPLICABLE'].includes(normalized)) {
    return 'neutral';
  }

  return '';
}
