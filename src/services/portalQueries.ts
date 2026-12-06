import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { assertFirebaseDb, DATA_PROVIDER } from '@/lib/firebase';
import { bookingService, progressService } from '@/services';
import {
  findParentByUserId,
  findStudentByUserId,
  toPublicTutorProfile,
} from '@/services/firebase/firebaseHelpers';
import type { PublicTutorProfile } from '@/services/interfaces/tutorService';
import { loadMockState } from '@/services/mock/mockStore';
import type {
  Lesson,
  ParentProfile,
  ProgressReport,
  StudentProfile,
} from '@/types/domain';

export async function getParentProfileForUser(userId: string): Promise<ParentProfile | null> {
  if (DATA_PROVIDER === 'firebase') {
    return findParentByUserId(userId);
  }
  const state = loadMockState();
  return state.parents.find((p) => p.userId === userId) ?? null;
}

export async function getAdminDirectorySummary(): Promise<{
  parentCount: number;
  studentCount: number;
}> {
  if (DATA_PROVIDER === 'firebase') {
    const db = assertFirebaseDb();
    const [parentsSnap, studentsSnap] = await Promise.all([
      getDocs(collection(db, 'parents')),
      getDocs(collection(db, 'students')),
    ]);
    return {
      parentCount: parentsSnap.size,
      studentCount: studentsSnap.size,
    };
  }
  const state = loadMockState();
  return {
    parentCount: state.parents.length,
    studentCount: state.students.length,
  };
}

export async function getAdminStudentLoginCounts(): Promise<{
  totalStudents: number;
  supervisedStudents: number;
}> {
  if (DATA_PROVIDER === 'firebase') {
    const db = assertFirebaseDb();
    const studentsSnap = await getDocs(collection(db, 'students'));
    const supervisedStudents = studentsSnap.docs.filter((d) => Boolean(d.data().userId)).length;
    return {
      totalStudents: studentsSnap.size,
      supervisedStudents,
    };
  }
  const state = loadMockState();
  return {
    totalStudents: state.students.length,
    supervisedStudents: state.students.filter((s) => Boolean(s.userId)).length,
  };
}

export interface StudentDashboardContext {
  student: StudentProfile | null;
  assignedTutor: PublicTutorProfile | null;
  assignedSubjectId: string;
  upcomingLessons: Array<{
    lesson: Lesson;
    subjectId: string;
    deliveryMode: 'PHYSICAL' | 'ONLINE';
  }>;
  latestReport: ProgressReport | null;
}

export async function getStudentDashboardContext(
  studentUserId: string,
): Promise<StudentDashboardContext> {
  if (DATA_PROVIDER === 'mock') {
    const state = loadMockState();
    const student = state.students.find((s) => s.userId === studentUserId) ?? null;
    if (!student) {
      return {
        student: null,
        assignedTutor: null,
        assignedSubjectId: '',
        upcomingLessons: [],
        latestReport: null,
      };
    }

    const myBookings = state.bookings.filter(
      (b) => b.studentId === student.id && (b.status === 'ACTIVE' || b.status === 'ACCEPTED'),
    );
    const primaryBooking = myBookings[0] ?? null;
    const tutor = primaryBooking
      ? state.tutors.find((t) => t.id === primaryBooking.tutorId) ?? null
      : null;

    const bookingById = new Map(myBookings.map((b) => [b.id, b]));
    const upcomingLessons = state.lessons
      .filter((l) => l.status === 'SCHEDULED' && bookingById.has(l.bookingId))
      .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
      .map((lesson) => {
        const b = bookingById.get(lesson.bookingId)!;
        return {
          lesson,
          subjectId: b.subjectId,
          deliveryMode: b.deliveryMode,
        };
      });

    const reports = state.progressReports
      .filter((r) => r.studentId === student.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      student,
      assignedTutor: tutor,
      assignedSubjectId: primaryBooking?.subjectId ?? '',
      upcomingLessons,
      latestReport: reports[0] ?? null,
    };
  }

  const found = await findStudentByUserId(studentUserId);
  if (!found) {
    return {
      student: null,
      assignedTutor: null,
      assignedSubjectId: '',
      upcomingLessons: [],
      latestReport: null,
    };
  }

  const [scheduleItems, analytics] = await Promise.all([
    bookingService.getScheduleForStudent(studentUserId),
    progressService.getStudentAnalyticsForStudent(studentUserId),
  ]);

  const activeItems = scheduleItems.filter(
    (item) => item.booking.status === 'ACTIVE' || item.booking.status === 'ACCEPTED',
  );
  const primaryBooking = activeItems[0]?.booking ?? scheduleItems[0]?.booking ?? null;

  let assignedTutor: PublicTutorProfile | null = null;
  if (primaryBooking) {
    try {
      const db = assertFirebaseDb();
      const tutorSnap = await getDoc(doc(db, 'tutors', primaryBooking.tutorId));
      if (tutorSnap.exists()) {
        assignedTutor = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());
      }
    } catch {
      assignedTutor = null;
    }
  }

  const upcomingLessons = activeItems
    .filter((item) => item.lesson.status === 'SCHEDULED')
    .sort((a, b) => a.lesson.scheduledStart.localeCompare(b.lesson.scheduledStart))
    .map((item) => ({
      lesson: item.lesson,
      subjectId: item.booking.subjectId,
      deliveryMode: item.booking.deliveryMode,
    }));

  const sortedReports = (analytics?.reports ?? [])
    .map((r) => r.report)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    student: found.student,
    assignedTutor,
    assignedSubjectId: primaryBooking?.subjectId ?? '',
    upcomingLessons,
    latestReport: sortedReports[0] ?? null,
  };
}
