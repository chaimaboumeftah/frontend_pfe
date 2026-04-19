import { Injectable } from '@angular/core';

interface ProjectDeliverableNoteEntry {
  comment: string;
  updatedAt: string;
}

type NotesState = Record<string, Record<string, ProjectDeliverableNoteEntry>>;

@Injectable({ providedIn: 'root' })
export class ProjectDeliverableNotesService {
  private readonly storageKey = 'front-pfe.project-deliverable-notes';

  getProjectNotes(projectId: number): Record<number, ProjectDeliverableNoteEntry> {
    const state = this.readState();
    const projectState = state[String(projectId)] ?? {};

    return Object.fromEntries(
      Object.entries(projectState).map(([deliverableModeleId, note]) => [Number(deliverableModeleId), note])
    );
  }

  saveProjectNotes(
    projectId: number,
    notes: Array<{ livrableModeleId: number; comment: string }>
  ): void {
    const state = this.readState();
    const projectKey = String(projectId);
    const projectState = { ...(state[projectKey] ?? {}) };

    notes.forEach((note) => {
      const trimmed = note.comment.trim();
      const noteKey = String(note.livrableModeleId);

      if (!trimmed) {
        delete projectState[noteKey];
        return;
      }

      projectState[noteKey] = {
        comment: trimmed,
        updatedAt: new Date().toISOString()
      };
    });

    if (Object.keys(projectState).length === 0) {
      delete state[projectKey];
    } else {
      state[projectKey] = projectState;
    }

    localStorage.setItem(this.storageKey, JSON.stringify(state));
  }

  private readState(): NotesState {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        return {};
      }

      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed !== null ? parsed as NotesState : {};
    } catch {
      return {};
    }
  }
}
