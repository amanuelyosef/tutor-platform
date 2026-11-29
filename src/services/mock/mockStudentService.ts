import { DEMO_PASSWORD, type MockDatabaseState } from '@/data/seedMockData';
import type {
  IStudentService,
  StudentFormPayload,
  StudentWithAccountInfo,
} from '@/services/interfaces/studentService';
import type { StudentProfile, User } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function slugifyName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return slug || 'student';
}

function resolveUniqueAutoEmail(state: MockDatabaseState, fullName: string): string {
  const base = slugifyName(fullName);
  const firstCandidate = `${base}.student@demo.et`;
  if (!state.users.some((u) => u.email.toLowerCase() === firstCandidate)) {
    return firstCandidate;
  }

  let counter = 2;
  while (state.users.some((u) => u.email.toLowerCase() === `${base}.student${counter}@demo.et`)) {
    counter += 1;
  }
  return `${base}.student${counter}@demo.et`;
}

function resolveParentOrThrow(state: MockDatabaseState, parentUserId: string) {
  const parent = state.parents.find((p) => p.userId === parentUserId);
  if (!parent) {
    throw new Error('Parent profile not found for this account.');
  }
  return parent;
}

function validateStudentPayload(state: MockDatabaseState, payload: StudentFormPayload): void {
  if (payload.fullName.trim().length < 2) {
    throw new Error('Student full name must be at least 2 characters long.');
  }
  if (!payload.dateOfBirth.trim()) {
    throw new Error("Please enter your child's date of birth.");
  }
  if (!payload.curriculumId || !state.curricula.some((c) => c.id === payload.curriculumId)) {
    throw new Error('Please select a valid curriculum.');
  }
  if (
    !payload.gradeId ||
    !state.grades.some(
      (g) => g.id === payload.gradeId && g.curriculumId === payload.curriculumId,
    )
  ) {
    throw new Error('Please select a valid grade stage for the chosen curriculum.');
  }
  if (!payload.requiredSubjectIds || payload.requiredSubjectIds.length === 0) {
    throw new Error('Please select at least one required subject.');
  }
  if (payload.enableStudentLogin && !state.systemConfig.allowIndependentStudentLogin) {
    throw new Error('Supervised student logins are currently disabled by platform policy.');
  }
}

function toStudentWithAccountInfo(
  state: MockDatabaseState,
  student: StudentProfile,
): StudentWithAccountInfo {
  const linkedUser = student.userId
    ? state.users.find((u) => u.id === student.userId) ?? null
    : null;

  return {
    student: {
      ...student,
      requiredSubjectIds: [...student.requiredSubjectIds],
    },
    studentLoginEmail: linkedUser ? linkedUser.email : null,
  };
}

export const mockStudentService: IStudentService = {
  async getStudentsByParentUserId(parentUserId: string): Promise<StudentWithAccountInfo[]> {
    const state = loadMockState();
    const parent = resolveParentOrThrow(state, parentUserId);
    return state.students
      .filter((s) => s.parentId === parent.id)
      .map((s) => toStudentWithAccountInfo(state, s));
  },

  async createStudent(
    parentUserId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo> {
    const state = loadMockState();
    const parent = resolveParentOrThrow(state, parentUserId);
    const parentUser = state.users.find((u) => u.id === parentUserId);

    validateStudentPayload(state, payload);

    const trimmedName = payload.fullName.trim();
    let linkedUserId: string | null = null;

    if (payload.enableStudentLogin) {
      const explicitEmail = payload.studentEmail?.trim().toLowerCase();
      if (explicitEmail && !explicitEmail.includes('@')) {
        throw new Error('Please enter a valid student login email address.');
      }

      if (explicitEmail && state.users.some((u) => u.email.toLowerCase() === explicitEmail)) {
        throw new Error('That student email address is already used by another account.');
      }

      const email = explicitEmail || resolveUniqueAutoEmail(state, trimmedName);
      const newUser: User = {
        id: generateId('usr_student'),
        email,
        phone: parentUser?.phone ?? '+251 900 000 000',
        role: 'STUDENT',
        status: 'ACTIVE',
        fullName: trimmedName,
        createdAt: new Date().toISOString(),
      };

      state.users.push(newUser);
      state.credentials[email] = DEMO_PASSWORD;
      linkedUserId = newUser.id;
    }

    const newStudent: StudentProfile = {
      id: generateId('stu'),
      parentId: parent.id,
      userId: linkedUserId,
      fullName: trimmedName,
      dateOfBirth: payload.dateOfBirth,
      educationLevel: payload.educationLevel,
      curriculumId: payload.curriculumId,
      gradeId: payload.gradeId,
      schoolName: payload.schoolName?.trim() || undefined,
      requiredSubjectIds: Array.from(new Set(payload.requiredSubjectIds)),
      learningNeeds:
        payload.learningNeeds.trim() || 'General academic reinforcement and structured study habits.',
    };

    state.students.push(newStudent);
    saveMockState(state);
    return toStudentWithAccountInfo(state, newStudent);
  },

  async updateStudent(
    parentUserId: string,
    studentId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo> {
    const state = loadMockState();
    const parent = resolveParentOrThrow(state, parentUserId);
    const parentUser = state.users.find((u) => u.id === parentUserId);

    const student = state.students.find((s) => s.id === studentId);
    if (!student) {
      throw new Error('Student profile not found.');
    }
    if (student.parentId !== parent.id) {
      throw new Error('You do not have permission to edit this student profile.');
    }

    validateStudentPayload(state, payload);

    const trimmedName = payload.fullName.trim();
    student.fullName = trimmedName;
    student.dateOfBirth = payload.dateOfBirth;
    student.educationLevel = payload.educationLevel;
    student.curriculumId = payload.curriculumId;
    student.gradeId = payload.gradeId;
    student.schoolName = payload.schoolName?.trim() || undefined;
    student.requiredSubjectIds = Array.from(new Set(payload.requiredSubjectIds));
    student.learningNeeds =
      payload.learningNeeds.trim() || 'General academic reinforcement and structured study habits.';

    if (payload.enableStudentLogin && student.userId === null) {
      const explicitEmail = payload.studentEmail?.trim().toLowerCase();
      if (explicitEmail && !explicitEmail.includes('@')) {
        throw new Error('Please enter a valid student login email address.');
      }

      const existingMatchingUser = explicitEmail
        ? state.users.find((u) => u.email.toLowerCase() === explicitEmail)
        : undefined;

      if (existingMatchingUser) {
        const isUnlinkedSuspendedStudent =
          existingMatchingUser.role === 'STUDENT' &&
          existingMatchingUser.status === 'SUSPENDED' &&
          !state.students.some((s) => s.userId === existingMatchingUser.id);

        if (!isUnlinkedSuspendedStudent) {
          throw new Error('That student email address is already used by another account.');
        }

        existingMatchingUser.status = 'ACTIVE';
        existingMatchingUser.fullName = trimmedName;
        state.credentials[existingMatchingUser.email.toLowerCase()] = DEMO_PASSWORD;
        student.userId = existingMatchingUser.id;
      } else {
        const email = explicitEmail || resolveUniqueAutoEmail(state, trimmedName);
        const newUser: User = {
          id: generateId('usr_student'),
          email,
          phone: parentUser?.phone ?? '+251 900 000 000',
          role: 'STUDENT',
          status: 'ACTIVE',
          fullName: trimmedName,
          createdAt: new Date().toISOString(),
        };

        state.users.push(newUser);
        state.credentials[email] = DEMO_PASSWORD;
        student.userId = newUser.id;
      }
    } else if (payload.enableStudentLogin && student.userId !== null) {
      const linkedUser = state.users.find((u) => u.id === student.userId);
      if (linkedUser) {
        linkedUser.fullName = trimmedName;
        linkedUser.status = 'ACTIVE';
        const explicitEmail = payload.studentEmail?.trim().toLowerCase();
        if (explicitEmail && explicitEmail !== linkedUser.email.toLowerCase()) {
          if (!explicitEmail.includes('@')) {
            throw new Error('Please enter a valid student login email address.');
          }
          if (state.users.some((u) => u.id !== linkedUser.id && u.email.toLowerCase() === explicitEmail)) {
            throw new Error('That student email address is already used by another account.');
          }
          const currentPassword = state.credentials[linkedUser.email.toLowerCase()] ?? DEMO_PASSWORD;
          delete state.credentials[linkedUser.email.toLowerCase()];
          linkedUser.email = explicitEmail;
          state.credentials[explicitEmail] = currentPassword;
        }
      }
    } else if (!payload.enableStudentLogin && student.userId !== null) {
      const linkedUser = state.users.find((u) => u.id === student.userId);
      if (linkedUser) {
        linkedUser.status = 'SUSPENDED';
      }
      student.userId = null;
    }

    saveMockState(state);
    return toStudentWithAccountInfo(state, student);
  },

  async deleteStudent(parentUserId: string, studentId: string): Promise<void> {
    const state = loadMockState();
    const parent = resolveParentOrThrow(state, parentUserId);

    const studentIndex = state.students.findIndex((s) => s.id === studentId);
    if (studentIndex === -1) {
      throw new Error('Student profile not found.');
    }

    const student = state.students[studentIndex];
    if (student.parentId !== parent.id) {
      throw new Error('You do not have permission to delete this student profile.');
    }

    const hasBlockingBooking = state.bookings.some(
      (b) =>
        b.studentId === studentId &&
        (b.status === 'ACTIVE' || b.status === 'REQUESTED' || b.status === 'ACCEPTED'),
    );

    if (hasBlockingBooking) {
      throw new Error(
        `Cannot remove ${student.fullName} because an active or pending tutoring booking is linked to this profile.`,
      );
    }

    if (student.userId) {
      const linkedUser = state.users.find((u) => u.id === student.userId);
      if (linkedUser) {
        linkedUser.status = 'SUSPENDED';
      }
    }

    state.students.splice(studentIndex, 1);
    saveMockState(state);
  },
};
