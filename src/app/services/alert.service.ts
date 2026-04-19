import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';

import { PILOTAGE_ALERTS_API_ENDPOINTS } from '../core/api.config';

export type AlertLevel = 'CRITIQUE' | 'MAJEURE' | 'AVERTISSEMENT' | 'INFO';

export interface ProjectAlertItem {
  id: string;
  projectId: number | null;
  projectCode: string;
  projectName: string;
  message: string;
  level: AlertLevel;
  status: string;
  createdAt: string;
  resolvedAt: string;
  updatedAt: string;
  active: boolean;
}

@Injectable({ providedIn: 'root' })
export class AlertService {
  private readonly http = inject(HttpClient);
  private readonly alertsState = signal<ProjectAlertItem[]>([]);

  readonly alerts = computed(() => this.alertsState());
  readonly activeAlerts = computed(() => this.alerts().filter((alert) => alert.active));
  readonly activeAlertsCount = computed(() => this.activeAlerts().length);
  readonly latestAlerts = computed(() =>
    this.activeAlerts()
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
      .slice(0, 3)
  );

  refreshAlerts(): Observable<ProjectAlertItem[]> {
    return this.http.get<unknown>(PILOTAGE_ALERTS_API_ENDPOINTS.active).pipe(
      map((response) => this.extractAlerts(response)),
      tap((alerts) => this.alertsState.set(alerts)),
      catchError((error) => {
        this.alertsState.set([]);
        return this.handleHttpError(error, 'Chargement des alertes impossible.');
      })
    );
  }

  private extractAlerts(response: unknown): ProjectAlertItem[] {
    const items = this.extractCollection(response);

    return items
      .map((item, index) => this.mapAlert(item, index))
      .filter((item): item is ProjectAlertItem => Boolean(item));
  }

  private extractCollection(response: unknown): unknown[] {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== 'object') {
      return [];
    }

    const container = response as Record<string, unknown>;

    const candidateCollections = [
      container['content'],
      container['items'],
      container['data'],
      container['result'],
      container['alertes'],
      container['alerts']
    ];

    for (const candidate of candidateCollections) {
      if (Array.isArray(candidate)) {
        return candidate;
      }
    }

    return [];
  }

  private mapAlert(source: unknown, index: number): ProjectAlertItem | null {
    if (!source || typeof source !== 'object') {
      return null;
    }

    const alert = source as Record<string, unknown>;
    const projectId = this.getNumber(alert, ['projetId', 'projectId', 'idProjet']);
    const projectCode =
      this.getString(alert, ['codeProjet', 'projectCode', 'projetCode']) ||
      (projectId ? `PRJ-${String(projectId).padStart(3, '0')}` : '');
    const projectName = this.getString(alert, ['nomProjet', 'projectName', 'projetNom']);
    const message = this.getString(alert, ['message', 'libelle', 'label', 'titre', 'title']);
    const createdAt = this.getString(alert, ['triggeredAt', 'dateAlerte', 'createdAt', 'dateCreation', 'date']);
    const updatedAt = this.getString(alert, ['updatedAt', 'dateMaj', 'modifiedAt']) || createdAt;
    const resolvedAt = this.getString(alert, ['resolvedAt', 'dateResolution', 'closedAt']);

    if (!message) {
      return null;
    }

    const identifier =
      this.getString(alert, ['id', 'alerteId', 'alertId']) ||
      `${projectId ?? 'project'}-${index}-${message.slice(0, 24)}`;

    return {
      id: identifier,
      projectId,
      projectCode,
      projectName,
      message,
      level: this.normalizeLevel(
        this.getString(alert, ['niveauCriticite', 'niveau', 'level', 'severity', 'criticite'])
      ),
      status: this.getString(alert, ['statutAlerte', 'status', 'etat']) || 'INCONNU',
      createdAt,
      resolvedAt,
      updatedAt,
      active: this.getBoolean(alert, ['active', 'actif', 'isActive', 'enCours'], true)
    };
  }

  private normalizeLevel(value: string): AlertLevel {
    const normalized = value.trim().toUpperCase();

    if (['CRITIQUE', 'CRITICAL', 'HIGH'].includes(normalized)) {
      return 'CRITIQUE';
    }

    if (['MAJEURE', 'MAJOR'].includes(normalized)) {
      return 'MAJEURE';
    }

    if (['AVERTISSEMENT', 'WARNING', 'WARN'].includes(normalized)) {
      return 'AVERTISSEMENT';
    }

    return 'INFO';
  }

  private getString(source: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }

    return '';
  }

  private getNumber(source: Record<string, unknown>, keys: string[]): number | null {
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }

      if (typeof value === 'string' && value.trim()) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }

    return null;
  }

  private getBoolean(source: Record<string, unknown>, keys: string[], fallback: boolean): boolean {
    for (const key of keys) {
      const value = source[key];

      if (typeof value === 'boolean') {
        return value;
      }

      if (typeof value === 'string') {
        const normalized = value.trim().toUpperCase();
        if (['TRUE', 'OUI', 'YES', 'ACTIF', 'ACTIVE'].includes(normalized)) {
          return true;
        }
        if (['FALSE', 'NON', 'NO', 'INACTIF', 'INACTIVE'].includes(normalized)) {
          return false;
        }
      }
    }

    return fallback;
  }

  private handleHttpError(error: unknown, fallbackMessage: string): Observable<never> {
    if (error instanceof HttpErrorResponse) {
      const apiMessage =
        typeof error.error === 'string'
          ? error.error
          : error.error?.message ?? error.error?.error ?? fallbackMessage;

      return throwError(() => new Error(apiMessage));
    }

    if (error instanceof Error) {
      return throwError(() => new Error(error.message || fallbackMessage));
    }

    return throwError(() => new Error(fallbackMessage));
  }
}
