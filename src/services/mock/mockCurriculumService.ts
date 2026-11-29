import type { ICurriculumService } from '@/services/interfaces/curriculumService';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

export const mockCurriculumService: ICurriculumService = {
  async getCurricula(activeOnly = true): Promise<Curriculum[]> {
    const state = loadMockState();
    const list = activeOnly ? state.curricula.filter((c) => c.isActive) : state.curricula;
    return list.map((c) => ({ ...c }));
  },

  async getGradesByCurriculum(curriculumId: string): Promise<GradeLevel[]> {
    const state = loadMockState();
    return state.grades
      .filter((g) => g.curriculumId === curriculumId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g) => ({ ...g }));
  },

  async getSubjectsByCurriculum(curriculumId: string, activeOnly = true): Promise<Subject[]> {
    const state = loadMockState();
    return state.subjects
      .filter((s) => s.curriculumId === curriculumId && (!activeOnly || s.isActive))
      .map((s) => ({ ...s }));
  },

  async getLocations(): Promise<string[]> {
    const state = loadMockState();
    return [...state.locations];
  },

  async createCurriculum(payload: Omit<Curriculum, 'id'>): Promise<Curriculum> {
    const name = payload.name.trim();
    const code = payload.code.trim().toUpperCase().replace(/\s+/g, '_');
    const description = payload.description.trim();

    if (name.length < 2) {
      throw new Error('Curriculum name must be at least 2 characters long.');
    }
    if (code.length < 2) {
      throw new Error('Curriculum code must be at least 2 characters long.');
    }

    const state = loadMockState();
    const duplicate = state.curricula.some(
      (c) => c.code.toUpperCase() === code || c.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('A curriculum with this code or name already exists.');
    }

    const created: Curriculum = {
      id: generateId('curr'),
      code,
      name,
      description: description || `${name} academic track.`,
      isActive: payload.isActive,
    };

    state.curricula.push(created);
    saveMockState(state);
    return { ...created };
  },

  async toggleCurriculumActive(curriculumId: string, isActive: boolean): Promise<Curriculum> {
    const state = loadMockState();
    const curriculum = state.curricula.find((c) => c.id === curriculumId);
    if (!curriculum) {
      throw new Error('Curriculum not found.');
    }

    curriculum.isActive = isActive;
    saveMockState(state);
    return { ...curriculum };
  },

  async createGrade(payload: Omit<GradeLevel, 'id'>): Promise<GradeLevel> {
    const name = payload.name.trim();
    if (name.length < 2) {
      throw new Error('Grade stage name must be at least 2 characters long.');
    }

    const state = loadMockState();
    const curriculumExists = state.curricula.some((c) => c.id === payload.curriculumId);
    if (!curriculumExists) {
      throw new Error('Selected curriculum does not exist.');
    }

    const duplicate = state.grades.some(
      (g) => g.curriculumId === payload.curriculumId && g.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('This grade stage already exists under the selected curriculum.');
    }

    const created: GradeLevel = {
      id: generateId('grade'),
      curriculumId: payload.curriculumId,
      name,
      educationLevel: payload.educationLevel,
      sortOrder: Math.max(1, Math.round(payload.sortOrder)),
    };

    state.grades.push(created);
    saveMockState(state);
    return { ...created };
  },

  async createSubject(payload: Omit<Subject, 'id'>): Promise<Subject> {
    const name = payload.name.trim();
    const category = payload.category.trim() || 'General';
    if (name.length < 2) {
      throw new Error('Subject name must be at least 2 characters long.');
    }

    const state = loadMockState();
    const curriculumExists = state.curricula.some((c) => c.id === payload.curriculumId);
    if (!curriculumExists) {
      throw new Error('Selected curriculum does not exist.');
    }

    const duplicate = state.subjects.some(
      (s) => s.curriculumId === payload.curriculumId && s.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('This subject already exists under the selected curriculum.');
    }

    const created: Subject = {
      id: generateId('subj'),
      curriculumId: payload.curriculumId,
      name,
      category,
      isActive: payload.isActive,
    };

    state.subjects.push(created);
    saveMockState(state);
    return { ...created };
  },

  async toggleSubjectActive(subjectId: string, isActive: boolean): Promise<Subject> {
    const state = loadMockState();
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) {
      throw new Error('Subject not found.');
    }

    subject.isActive = isActive;
    saveMockState(state);
    return { ...subject };
  },

  async addLocation(areaName: string): Promise<string[]> {
    const trimmed = areaName.trim();
    if (trimmed.length < 2) {
      throw new Error('Service area name must be at least 2 characters long.');
    }

    const state = loadMockState();
    const exists = state.locations.some((loc) => loc.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      throw new Error(`"${trimmed}" is already in the service area list.`);
    }

    state.locations.push(trimmed);
    saveMockState(state);
    return [...state.locations];
  },
};
