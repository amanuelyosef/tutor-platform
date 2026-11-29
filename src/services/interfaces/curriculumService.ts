import type { Curriculum, GradeLevel, Subject } from '@/types/domain';

export interface ICurriculumService {
  // Existing Phase 1 reads
  getCurricula(activeOnly?: boolean): Promise<Curriculum[]>;
  getGradesByCurriculum(curriculumId: string): Promise<GradeLevel[]>;
  getSubjectsByCurriculum(curriculumId: string, activeOnly?: boolean): Promise<Subject[]>;
  getLocations(): Promise<string[]>;

  // New Phase 2 Admin taxonomy mutations
  createCurriculum(payload: Omit<Curriculum, 'id'>): Promise<Curriculum>;
  toggleCurriculumActive(curriculumId: string, isActive: boolean): Promise<Curriculum>;
  createGrade(payload: Omit<GradeLevel, 'id'>): Promise<GradeLevel>;
  createSubject(payload: Omit<Subject, 'id'>): Promise<Subject>;
  toggleSubjectActive(subjectId: string, isActive: boolean): Promise<Subject>;
  addLocation(areaName: string): Promise<string[]>;
}
