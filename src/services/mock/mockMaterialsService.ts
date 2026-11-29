import type {
  CreateMaterialPayload,
  IMaterialsService,
} from '@/services/interfaces/materialsService';
import type { LearningMaterial } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

export const mockMaterialsService: IMaterialsService = {
  async getMaterialsForTutor(tutorUserId: string): Promise<LearningMaterial[]> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return [];
    }

    return state.learningMaterials
      .filter((m) => m.tutorId === tutor.id)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => ({ ...m }));
  },

  async getMaterialsForStudent(studentUserId: string): Promise<LearningMaterial[]> {
    const state = loadMockState();
    const student = state.students.find((s) => s.userId === studentUserId);
    if (!student) {
      return [];
    }

    return state.learningMaterials
      .filter((m) => m.studentId === student.id)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => ({ ...m }));
  },

  async createMaterial(
    tutorUserId: string,
    payload: CreateMaterialPayload,
  ): Promise<LearningMaterial> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === payload.bookingId);
    if (!booking || booking.tutorId !== tutor.id) {
      throw new Error('Selected booking could not be found for this tutor.');
    }

    if (booking.status !== 'ACCEPTED' && booking.status !== 'ACTIVE') {
      throw new Error('Learning materials can only be shared on accepted or active bookings.');
    }

    const title = payload.title.trim();
    const description = payload.description.trim();
    const resourceLabel = payload.resourceLabel.trim();

    if (title.length < 3) {
      throw new Error('Material title must be at least 3 characters.');
    }
    if (description.length < 5) {
      throw new Error('Please provide a brief study note or instructions (at least 5 characters).');
    }
    if (!resourceLabel) {
      throw new Error('Please specify a file name or study resource URL.');
    }

    const nowIso = new Date().toISOString();
    const material: LearningMaterial = {
      id: generateId('mat'),
      bookingId: booking.id,
      studentId: booking.studentId,
      tutorId: tutor.id,
      title,
      type: payload.type,
      description,
      resourceLabel,
      dueDate: payload.dueDate?.trim() || undefined,
      completedByStudent: false,
      createdAt: nowIso,
    };

    state.learningMaterials.push(material);

    const student = state.students.find((s) => s.id === booking.studentId);
    const parent = state.parents.find((p) => p.id === booking.parentId);

    if (student?.userId) {
      state.notifications.push({
        id: generateId('notif'),
        userId: student.userId,
        type: 'NEW_LEARNING_MATERIAL',
        title: `New Study Material: ${title}`,
        body: `${tutor.fullName} shared a ${payload.type.replace(/_/g, ' ').toLowerCase()} (${resourceLabel}).`,
        referenceId: material.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      });
    }

    if (parent) {
      state.notifications.push({
        id: generateId('notif'),
        userId: parent.userId,
        type: 'NEW_LEARNING_MATERIAL',
        title: `Material Shared for ${student?.fullName ?? 'Student'}`,
        body: `${tutor.fullName} shared "${title}" (${resourceLabel}).`,
        referenceId: material.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      });
    }

    saveMockState(state);
    return { ...material };
  },

  async toggleMaterialCompleted(
    materialId: string,
    studentUserId: string,
  ): Promise<LearningMaterial> {
    const state = loadMockState();
    const student = state.students.find((s) => s.userId === studentUserId);
    if (!student) {
      throw new Error('Student profile not found.');
    }

    const material = state.learningMaterials.find(
      (m) => m.id === materialId && m.studentId === student.id,
    );
    if (!material) {
      throw new Error('Learning material not found for your account.');
    }

    material.completedByStudent = !material.completedByStudent;
    saveMockState(state);
    return { ...material };
  },

  async deleteMaterial(materialId: string, tutorUserId: string): Promise<void> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const idx = state.learningMaterials.findIndex(
      (m) => m.id === materialId && m.tutorId === tutor.id,
    );
    if (idx < 0) {
      throw new Error('Learning material not found.');
    }

    state.learningMaterials.splice(idx, 1);
    saveMockState(state);
  },
};
