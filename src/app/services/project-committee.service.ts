import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, switchMap, throwError } from 'rxjs';

import { PILOTAGE_PROJECTS_API_ENDPOINTS } from '../core/api.config';

export type CommitteeComplianceStatus =
  | 'CONFORME'
  | 'EN_RETARD'
  | 'NON_CONFIGURE'
  | 'DOSSIER_INTROUVABLE'
  | 'DATE_INTROUVABLE'
  | 'INCONNU';

export interface ProjectCommitteeSummary {
  label: 'COPRO' | 'COPIL';
  frequencyDays: number | null;
  lastCommitteeDate: string;
  dueDate: string;
  daysSinceLast: number | null;
  status: CommitteeComplianceStatus | string;
  overdueDays: number | null;
  score: number | null;
  alerts: string[];
  technicalErrors: string[];
}

export interface ProjectCommitteeOverview {
  projectId: number;
  projectCode: string;
  projectName: string;
  detectedPath: string;
  copro: ProjectCommitteeSummary;
  copil: ProjectCommitteeSummary;
  globalScore: number | null;
  conformityStatus: string;
  riskLevel: string;
  alerts: string[];
  technicalErrors: string[];
}

type UnknownRecord = Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class ProjectCommitteeService {
  private readonly http = inject(HttpClient);

  getProjectCommittees(projectId: number): Observable<ProjectCommitteeOverview> {
    return this.http.get<unknown>(PILOTAGE_PROJECTS_API_ENDPOINTS.projectCommitteesFollowUp(projectId)).pipe(
      switchMap((followUp) =>
        forkJoin({
          score: this.http.get<unknown>(PILOTAGE_PROJECTS_API_ENDPOINTS.projectCommitteesScore(projectId)),
          metrics: this.http.get<unknown>(PILOTAGE_PROJECTS_API_ENDPOINTS.projectCommitteesMetrics(projectId)),
          globalScore: this.http.get<unknown>(PILOTAGE_PROJECTS_API_ENDPOINTS.projectGlobalScore(projectId))
        }).pipe(
          map(({ score, metrics, globalScore }) =>
            this.mapOverview(followUp, score, metrics, globalScore, projectId)
          )
        )
      ),
      catchError((error) => this.handleHttpError(error, 'Chargement de la comitologie impossible.'))
    );
  }

  private mapOverview(
    followUpValue: unknown,
    scoreValue: unknown,
    metricsValue: unknown,
    globalScoreValue: unknown,
    projectId: number
  ): ProjectCommitteeOverview {
    const followUp = this.asRecord(followUpValue);
    const score = this.asRecord(scoreValue);
    const metrics = this.asRecord(metricsValue);
    const globalScore = this.asRecord(globalScoreValue);
    const merged = { ...score, ...followUp, ...metrics, ...globalScore };
    const coproSource = this.getCommitteeRecord('COPRO', followUp, score, metrics);
    const copilSource = this.getCommitteeRecord('COPIL', followUp, score, metrics);
    const alerts = this.getStringArray(merged, ['alertes', 'alerts', 'messagesAlerte']);
    const technicalErrors = this.getStringArray(merged, ['erreursTechniques', 'technicalErrors', 'erreurs']);

    return {
      projectId: this.getNumber(merged, ['projetId', 'projectId', 'idProjet']) ?? projectId,
      projectCode: this.getString(merged, ['codeProjet', 'projectCode', 'code']) ?? '',
      projectName: this.getString(merged, ['nomProjet', 'projectName', 'name']) ?? '',
      detectedPath: this.getString(merged, ['cheminProjet', 'projectPath', 'cheminDetecte', 'detectedPath']) ?? '',
      copro: this.mapCommitteeSummary('COPRO', coproSource, followUp, score, metrics),
      copil: this.mapCommitteeSummary('COPIL', copilSource, followUp, score, metrics),
      globalScore:
        this.getNumber(globalScore, ['scoreGlobal', 'scoreGlobalPourcentage', 'globalScore', 'scoreComitologie']) ??
        this.getNumber(score, ['scoreGlobal', 'scoreGlobalPourcentage', 'globalScore', 'scoreComitologie']),
      conformityStatus:
        this.getString(globalScore, ['statutConformite', 'conformityStatus', 'statut']) ??
        this.getString(score, ['statutConformite', 'conformityStatus']) ??
        'INCONNU',
      riskLevel:
        this.getString(globalScore, ['niveauRisque', 'riskLevel', 'niveau']) ??
        this.getString(score, ['niveauRisque', 'riskLevel']) ??
        'INCONNU',
      alerts,
      technicalErrors
    };
  }

  private mapCommitteeSummary(
    label: 'COPRO' | 'COPIL',
    value: UnknownRecord | null,
    followUpRoot: UnknownRecord,
    scoreRoot: UnknownRecord,
    metricsRoot: UnknownRecord
  ): ProjectCommitteeSummary {
    const prefix = label === 'COPRO' ? 'Copro' : 'Copil';
    const source = value ?? {};

    return {
      label,
      frequencyDays:
        this.getNumber(source, ['frequenceJours', 'frequencyDays']) ??
        this.getNumber(metricsRoot, [`frequence${prefix}Jours`, `${label.toLowerCase()}FrequencyDays`]) ??
        this.getNumber(followUpRoot, [`frequence${prefix}Jours`, `${label.toLowerCase()}FrequencyDays`]),
      lastCommitteeDate:
        this.getString(source, ['dateDernierComite', 'dernierComite', 'lastCommitteeDate']) ??
        this.getString(metricsRoot, [`dateDernier${prefix}`, `${label.toLowerCase()}LastCommitteeDate`]) ??
        this.getString(followUpRoot, [`dateDernier${prefix}`, `${label.toLowerCase()}LastCommitteeDate`]) ??
        '',
      dueDate:
        this.getString(source, ['dateDdl', 'ddl', 'dateLimite', 'dueDate']) ??
        this.getString(metricsRoot, [`dateDdl${prefix}`, `${label.toLowerCase()}DueDate`]) ??
        this.getString(followUpRoot, [`dateDdl${prefix}`, `${label.toLowerCase()}DueDate`]) ??
        '',
      daysSinceLast:
        this.getNumber(source, ['joursDepuisDernier', 'daysSinceLast']) ??
        this.getNumber(metricsRoot, [`joursDepuisDernier${prefix}`, `${label.toLowerCase()}DaysSinceLast`]) ??
        this.getNumber(followUpRoot, [`joursDepuisDernier${prefix}`, `${label.toLowerCase()}DaysSinceLast`]),
      status:
        this.getString(source, ['statut', 'status']) ??
        this.getString(metricsRoot, [`statut${prefix}`, `${label.toLowerCase()}Status`]) ??
        this.getString(followUpRoot, [`statut${prefix}`, `${label.toLowerCase()}Status`]) ??
        'INCONNU',
      overdueDays:
        this.getNumber(source, ['joursRetard', 'overdueDays']) ??
        this.getNumber(metricsRoot, [`joursRetard${prefix}`, `${label.toLowerCase()}OverdueDays`]) ??
        this.getNumber(followUpRoot, [`joursRetard${prefix}`, `${label.toLowerCase()}OverdueDays`]),
      score:
        this.getNumber(metricsRoot, [`score${prefix}`, `${label.toLowerCase()}Score`]) ??
        this.getNumber(scoreRoot, [`score${prefix}`, `${label.toLowerCase()}Score`]) ??
        this.getNumber(source, ['score', 'scorePourcentage', 'scorePercentage']),
      alerts: this.getStringArray(source, ['alertes', 'alerts', 'messagesAlerte']),
      technicalErrors: this.getStringArray(source, ['erreursTechniques', 'technicalErrors', 'erreurs'])
    };
  }

  private getCommitteeRecord(
    label: 'COPRO' | 'COPIL',
    followUpRoot: UnknownRecord,
    scoreRoot: UnknownRecord,
    metricsRoot: UnknownRecord
  ): UnknownRecord | null {
    const key = label.toLowerCase();
    const prefixed = label === 'COPRO' ? 'Copro' : 'Copil';

    return (
      this.getRecord(metricsRoot, [key, `${key}Metrics`, `${key}Resume`, `${key}Valeurs`]) ??
      this.getRecord(followUpRoot, [key, `${key}Status`, `${key}Resume`, `${key}Suivi`]) ??
      this.getRecord(scoreRoot, [key, `${key}Score`, `${key}Resume`]) ??
      this.getRecord(
        { ...followUpRoot, ...scoreRoot, ...metricsRoot },
        [prefixed, `${prefixed}Status`, `${prefixed}Suivi`, `${prefixed}Score`, `${prefixed}Metrics`]
      )
    );
  }

  private getRecord(value: UnknownRecord, keys: string[]): UnknownRecord | null {
    for (const key of keys) {
      const candidate = value[key];
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        return candidate as UnknownRecord;
      }
    }

    return null;
  }

  private getString(value: UnknownRecord, keys: string[]): string | null {
    for (const key of keys) {
      const candidate = value[key];
      if (typeof candidate === 'string') {
        return candidate.trim();
      }
    }

    return null;
  }

  private getNumber(value: UnknownRecord, keys: string[]): number | null {
    for (const key of keys) {
      const candidate = value[key];
      if (typeof candidate === 'number' && Number.isFinite(candidate)) {
        return candidate;
      }

      if (typeof candidate === 'string' && candidate.trim()) {
        const parsed = Number(candidate);
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }

    return null;
  }

  private getStringArray(value: UnknownRecord, keys: string[]): string[] {
    for (const key of keys) {
      const candidate = value[key];
      if (Array.isArray(candidate)) {
        return candidate
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter((item) => Boolean(item));
      }
    }

    return [];
  }

  private asRecord(value: unknown): UnknownRecord {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as UnknownRecord;
    }

    return {};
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
