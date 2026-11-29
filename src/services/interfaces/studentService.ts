import type { EducationLevel, StudentProfile } from '@/types/domain';

export interface StudentFormPayload {
  fullName: string;
  dateOfBirth: string;
  educationLevel: EducationLevel;
  curriculumId: string;
  gradeId: string;
  schoolName?: string;
  requiredSubjectIds: string[];
  learningNeeds: string;
  enableStudentLogin: boolean;
  studentEmail?: string;
}

export interface StudentWithAccountInfo {
  student: StudentProfile;
  studentLoginEmail: string | null;
}

export interface IStudentService {
  getStudentsByParentUserId(parentUserId: string): Promise<StudentWithAccountInfo[]>;
  createStudent(parentUserId: string, payload: StudentFormPayload): Promise<StudentWithAccountInfo>;
  updateStudent(
    parentUserId: string,
    studentId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo>;
  deleteStudent(parentUserId: string, studentId: string): Promise<void>;
}
