import type {
  AttendanceRecord,
  Booking,
  BookingStatus,
  DeliveryMode,
  Lesson,
  TutorProfile,
} from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface CreateBookingPayload {
  studentId: string;
  tutorId: string;
  subjectId: string;
  curriculumId: string;
  gradeId: string;
  deliveryMode: 'PHYSICAL' | 'ONLINE';
  locationDetails?: string;
  isTrial: boolean;
  preferredScheduleNote?: string;
}

export interface ScheduleLessonPayload {
  bookingId: string;
  scheduledStart: string; // ISO string
  scheduledEnd: string;   // ISO string
  meetingUrl?: string;
  repeatWeeks?: number;   // 1 (single) up to 4 (recurring weekly)
}

export interface CompleteLessonPayload {
  studentPresent: boolean;
  tutorPunctualityMins: number;
  lessonNotes?: string;
}

export interface CancelLessonPayload {
  reason: string;
}

export interface ResolvedBookingItem {
  booking: Booking;
  parentName: string;
  parentSubCity: string;
  student: {
    id: string;
    fullName: string;
    curriculumId: string;
    gradeId: string;
    schoolName?: string;
    learningNeeds: string;
  };
  tutor: {
    id: string;
    userId: string;
    fullName: string;
    photoUrl?: string;
    deliveryMode: DeliveryMode;
    serviceAreas: string[];
    /** Only populated when booking is ACCEPTED/ACTIVE/COMPLETED or viewer is ADMIN */
    unlockedContact: TutorProfile['privateContact'] | null;
  };
  lessons: Array<{
    lesson: Lesson;
    attendance: AttendanceRecord | null;
  }>;
}

export interface ResolvedLessonItem {
  lesson: Lesson;
  attendance: AttendanceRecord | null;
  booking: Booking;
  studentName: string;
  parentName: string;
  tutorName: string;
}

export interface IBookingService {
  // Read queries (strictly RBAC-scoped!)
  getBookingsForParent(parentUserId: string): Promise<ResolvedBookingItem[]>;
  getBookingsForTutor(tutorUserId: string): Promise<ResolvedBookingItem[]>;
  getScheduleForStudent(studentUserId: string): Promise<ResolvedLessonItem[]>;
  getAllBookingsForAdmin(statusFilter?: BookingStatus | 'ALL'): Promise<ResolvedBookingItem[]>;
  getAttendanceAuditForAdmin(): Promise<ResolvedLessonItem[]>;

  // Booking State Machine (FR-020, FR-021, Guideline Sec 5.3)
  createBooking(parentUserId: string, payload: CreateBookingPayload): Promise<Booking>;
  acceptBooking(bookingId: string, tutorUserId: string): Promise<Booking>;
  rejectBooking(bookingId: string, tutorUserId: string, reason: string): Promise<Booking>;
  cancelBooking(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
    reason: string,
  ): Promise<Booking>;
  completeEngagement(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
  ): Promise<Booking>;

  // Lesson & Attendance State Machine (FR-022 to FR-026, PO-05)
  scheduleLessons(tutorUserId: string, payload: ScheduleLessonPayload): Promise<Lesson[]>;
  updateLessonMeetingLink(
    lessonId: string,
    tutorUserId: string,
    meetingUrl: string,
  ): Promise<Lesson>;
  completeLesson(
    lessonId: string,
    tutorUserId: string,
    payload: CompleteLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  cancelLesson(
    lessonId: string,
    actorUserId: string,
    actorRole: UserRole,
    payload: CancelLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  markLessonNoShow(
    lessonId: string,
    tutorUserId: string,
    note: string,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  confirmLessonByParent(lessonId: string, parentUserId: string): Promise<Lesson>;
}
