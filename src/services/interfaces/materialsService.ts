import type { LearningMaterial, LearningMaterialType } from '@/types/domain';

export interface CreateMaterialPayload {
  bookingId: string;
  title: string;
  type: LearningMaterialType;
  description: string;
  resourceLabel: string;
  dueDate?: string;
}

export interface IMaterialsService {
  getMaterialsForTutor(tutorUserId: string): Promise<LearningMaterial[]>;
  getMaterialsForStudent(studentUserId: string): Promise<LearningMaterial[]>;
  createMaterial(tutorUserId: string, payload: CreateMaterialPayload): Promise<LearningMaterial>;
  toggleMaterialCompleted(materialId: string, studentUserId: string): Promise<LearningMaterial>;
  deleteMaterial(materialId: string, tutorUserId: string): Promise<void>;
}
