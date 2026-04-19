import { Injectable, NgZone, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface RealtimeEventDto {
  type:
    | 'PROJET_UPDATED'
    | 'LIVRABLE_UPDATED'
    | 'LIVRABLE_STATUT_UPDATED'
    | 'SCORE_LIVRABLE_UPDATED'
    | 'SUIVI_COMITE_UPDATED'
    | 'SCORE_COMITOLOGIE_UPDATED'
    | 'SCORE_GLOBAL_UPDATED'
    | 'ALERTES_COMITE_UPDATED';
  projetId: number;
  timestamp: string;
  payload: unknown;
}

@Injectable({ providedIn: 'root' })
export class RealtimePilotageService {
  private readonly zone = inject(NgZone);
  private es?: EventSource;

  connect(baseUrl: string, token: string): Observable<RealtimeEventDto> {
    return new Observable<RealtimeEventDto>((observer) => {
      if (!token.trim()) {
        observer.error(new Error('Jeton de session introuvable.'));
        return () => undefined;
      }

      const url = `${baseUrl}/api/pilotage/projets/stream?token=${encodeURIComponent(token)}`;
      this.disconnect();
      this.es = new EventSource(url);

      this.es.onmessage = (event) => {
        this.emitEvent(observer, event.data);
      };

      this.es.addEventListener('update', (event: Event) => {
        const messageEvent = event as MessageEvent;
        this.emitEvent(observer, messageEvent.data);
      });

      this.es.addEventListener('connected', () => {
        return;
      });

      this.es.onerror = () => {
        this.zone.run(() => observer.error(new Error('SSE connection error')));
        this.disconnect();
      };

      return () => this.disconnect();
    });
  }

  disconnect(): void {
    if (this.es) {
      this.es.close();
      this.es = undefined;
    }
  }

  private emitEvent(observer: { next: (value: RealtimeEventDto) => void }, data: string): void {
    try {
      const parsed = JSON.parse(data) as RealtimeEventDto;
      this.zone.run(() => observer.next(parsed));
    } catch {
      return;
    }
  }
}
