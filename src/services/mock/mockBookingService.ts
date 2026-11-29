import type { MockDatabaseState } from '@/data/seedMockData';
import { recalculateAllTutorScoresSync } from '@/lib/rankingEngine';
import type {
  CancelLessonPayload,
  CompleteLessonPayload,
  CreateBookingPayload,
  IBookingService,
  ResolvedBookingItem,
  ResolvedLessonItem,
  ScheduleLessonPayload,
} from '@/services/interfaces/bookingService';
import type {
  AppNotification,
  AttendanceRecord,
  Booking,
  BookingStatus,
  Lesson,
} from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import { loadMockState, saveMockState } from './mockStore';

const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  REQUESTED: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

const CONTACT_UNLOCK_STATUSES = new Set<BookingStatus>(['ACCEPTED', 'ACTIVE', 'COMPLETED']);
const MIN_LESSON_MS = 30 * 60 * 1000;
const MAX_LESSON_MS = 4 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const LATE_CANCEL_THRESHOLD_HOURS = 24;

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function assertBookingTransition(current: BookingStatus, next: BookingStatus): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new Error(`Invalid booking transition from ${current} to ${next}`);
  }
}

function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Meeting link must start with https:// or http://');
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      throw new Error('Invalid meeting link hostname.');
    }
  } catch {
    throw new Error('Please enter a valid online meeting URL (e.g. https://meet.google.com/...).');
  }
  return trimmed;
}

function formatWindowEat(startMs: number, endMs: number): string {
  const datePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(startMs));
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timeFmt.format(new Date(startMs))}–${timeFmt.format(new Date(endMs))} EAT`;
}

function pushNotification(
  state: MockDatabaseState,
  userId: string,
  type: string,
  title: string,
  body: string,
  referenceId: string,
): void {
  const notification: AppNotification = {
    id: generateId('notif'),
    userId,
    type,
    title,
    body,
    referenceId,
    isRead: false,
    channel: 'IN_APP',
    createdAt: new Date().toISOString(),
  };
  state.notifications.push(notification);
}

function resolveBookingItem(
  state: MockDatabaseState,
  booking: Booking,
  isAdminViewer: boolean,
): ResolvedBookingItem | null {
  const parent = state.parents.find((p) => p.id === booking.parentId);
  const student = state.students.find((s) => s.id === booking.studentId);
  const tutor = state.tutors.find((t) => t.id === booking.tutorId);

  if (!parent || !student || !tutor) {
    return null;
  }

  const attendanceByLessonId = new Map<string, AttendanceRecord>(
    state.attendance.map((a) => [a.lessonId, { ...a }]),
  );

  const lessons = state.lessons
    .filter((l) => l.bookingId === booking.id)
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
    .map((lesson) => ({
      lesson: { ...lesson },
      attendance: attendanceByLessonId.get(lesson.id) ?? null,
    }));

  const unlockContact = isAdminViewer || CONTACT_UNLOCK_STATUSES.has(booking.status);

  return {
    booking: { ...booking },
    parentName: parent.fullName,
    parentSubCity: parent.subCity,
    student: {
      id: student.id,
      fullName: student.fullName,
      curriculumId: student.curriculumId,
      gradeId: student.gradeId,
      schoolName: student.schoolName,
      learningNeeds: student.learningNeeds,
    },
    tutor: {
      id: tutor.id,
      userId: tutor.userId,
      fullName: tutor.fullName,
      photoUrl: tutor.photoUrl,
      deliveryMode: tutor.deliveryMode,
      serviceAreas: [...tutor.serviceAreas],
      unlockedContact: unlockContact ? { ...tutor.privateContact } : null,
    },
    lessons,
  };
}

function resolveLessonItem(
  state: MockDatabaseState,
  lesson: Lesson,
): ResolvedLessonItem | null {
  const booking = state.bookings.find((b) => b.id === lesson.bookingId);
  if (!booking) return null;

  const student = state.students.find((s) => s.id === booking.studentId);
  const parent = state.parents.find((p) => p.id === booking.parentId);
  const tutor = state.tutors.find((t) => t.id === booking.tutorId);
  if (!student || !parent || !tutor) return null;

  const attendance = state.attendance.find((a) => a.lessonId === lesson.id) ?? null;

  return {
    lesson: { ...lesson },
    attendance: attendance ? { ...attendance } : null,
    booking: { ...booking },
    studentName: student.fullName,
    parentName: parent.fullName,
    tutorName: tutor.fullName,
  };
}

function assertActorAuthorizedForBooking(
  state: MockDatabaseState,
  booking: Booking,
  actorUserId: string,
  actorRole: UserRole,
): void {
  if (actorRole === 'ADMIN') {
    const admin = state.users.find((u) => u.id === actorUserId && u.role === 'ADMIN');
    if (!admin) {
      throw new Error('Administrator account not found.');
    }
    return;
  }

  if (actorRole === 'PARENT') {
    const parent = state.parents.find((p) => p.userId === actorUserId);
    if (!parent || parent.id !== booking.parentId) {
      throw new Error('You do not have permission to modify this booking.');
    }
    return;
  }

  if (actorRole === 'TUTOR') {
    const tutor = state.tutors.find((t) => t.userId === actorUserId);
    if (!tutor || tutor.id !== booking.tutorId) {
      throw new Error('You do not have permission to modify this booking.');
    }
    return;
  }

  throw new Error('Students cannot modify or cancel tutoring bookings.');
}

function recalculateBookingCompletedCount(state: MockDatabaseState, booking: Booking): void {
  booking.completedLessonsCount = state.lessons.filter(
    (l) => l.bookingId === booking.id && l.status === 'COMPLETED',
  ).length;
}

export const mockBookingService: IBookingService = {
  async getBookingsForParent(parentUserId: string): Promise<ResolvedBookingItem[]> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      return [];
    }

    return state.bookings
      .filter((b) => b.parentId === parent.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => resolveBookingItem(state, b, false))
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getBookingsForTutor(tutorUserId: string): Promise<ResolvedBookingItem[]> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return [];
    }

    return state.bookings
      .filter((b) => b.tutorId === tutor.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => resolveBookingItem(state, b, false))
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getScheduleForStudent(studentUserId: string): Promise<ResolvedLessonItem[]> {
    const state = loadMockState();
    const student = state.students.find((s) => s.userId === studentUserId);
    if (!student) {
      return [];
    }

    const visibleBookingIds = new Set(
      state.bookings
        .filter(
          (b) =>
            b.studentId === student.id &&
            b.status !== 'REQUESTED' &&
            b.status !== 'REJECTED',
        )
        .map((b) => b.id),
    );

    return state.lessons
      .filter((l) => visibleBookingIds.has(l.bookingId))
      .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
      .map((l) => resolveLessonItem(state, l))
      .filter((item): item is ResolvedLessonItem => item !== null);
  },

  async getAllBookingsForAdmin(
    statusFilter: BookingStatus | 'ALL' = 'ALL',
  ): Promise<ResolvedBookingItem[]> {
    const state = loadMockState();
    return state.bookings
      .filter((b) => (statusFilter === 'ALL' ? true : b.status === statusFilter))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => resolveBookingItem(state, b, true))
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getAttendanceAuditForAdmin(): Promise<ResolvedLessonItem[]> {
    const state = loadMockState();
    const attendanceLessonIds = new Set(state.attendance.map((a) => a.lessonId));

    return state.lessons
      .filter((l) => l.status !== 'SCHEDULED' || attendanceLessonIds.has(l.id))
      .map((l) => resolveLessonItem(state, l))
      .filter((item): item is ResolvedLessonItem => item !== null)
      .sort((a, b) => {
        const aTime = a.attendance?.recordedAt ?? a.lesson.actualEnd ?? a.lesson.scheduledStart;
        const bTime = b.attendance?.recordedAt ?? b.lesson.actualEnd ?? b.lesson.scheduledStart;
        return bTime.localeCompare(aTime);
      });
  },

  async createBooking(parentUserId: string, payload: CreateBookingPayload): Promise<Booking> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const student = state.students.find(
      (s) => s.id === payload.studentId && s.parentId === parent.id,
    );
    if (!student) {
      throw new Error('Selected child profile does not belong to your account.');
    }

    const tutor = state.tutors.find((t) => t.id === payload.tutorId);
    if (!tutor) {
      throw new Error('Selected tutor was not found.');
    }
    if (tutor.verificationStatus !== 'VERIFIED') {
      throw new Error('Only Admin-verified tutors can receive tutoring booking requests (FR-014).');
    }

    if (tutor.deliveryMode === 'PHYSICAL' && payload.deliveryMode !== 'PHYSICAL') {
      throw new Error(`${tutor.fullName} only accepts in-person (physical) tutoring sessions.`);
    }
    if (tutor.deliveryMode === 'ONLINE' && payload.deliveryMode !== 'ONLINE') {
      throw new Error(`${tutor.fullName} only accepts online tutoring sessions.`);
    }

    const trimmedLocation = payload.locationDetails?.trim() ?? '';
    if (payload.deliveryMode === 'PHYSICAL' && trimmedLocation.length < 3) {
      throw new Error('Please provide the in-person tutoring location or neighborhood details.');
    }

    if (payload.isTrial && !state.systemConfig.allowTrialLessons) {
      throw new Error('Trial lessons are currently disabled by platform policy (PO-02).');
    }

    if (!state.curricula.some((c) => c.id === payload.curriculumId)) {
      throw new Error('Invalid curriculum selected.');
    }
    if (!state.subjects.some((s) => s.id === payload.subjectId)) {
      throw new Error('Invalid subject selected.');
    }
    if (!state.grades.some((g) => g.id === payload.gradeId)) {
      throw new Error('Invalid grade level selected.');
    }

    const booking: Booking = {
      id: generateId('bkg'),
      parentId: parent.id,
      studentId: student.id,
      tutorId: tutor.id,
      subjectId: payload.subjectId,
      curriculumId: payload.curriculumId,
      gradeId: payload.gradeId,
      deliveryMode: payload.deliveryMode,
      locationDetails: payload.deliveryMode === 'PHYSICAL' ? trimmedLocation : undefined,
      agreedRateEtb: tutor.hourlyRateEtb,
      isTrial: Boolean(payload.isTrial),
      status: 'REQUESTED',
      completedLessonsCount: 0,
      preferredScheduleNote: payload.preferredScheduleNote?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    state.bookings.push(booking);

    const subjectName = state.subjects.find((s) => s.id === payload.subjectId)?.name ?? 'Tutoring';
    pushNotification(
      state,
      tutor.userId,
      'NEW_BOOKING_REQUEST',
      'New Tutoring Booking Request',
      `${parent.fullName} requested ${subjectName} (${booking.isTrial ? 'Trial • ' : ''}${booking.deliveryMode === 'PHYSICAL' ? 'In-Person' : 'Online'}) for ${student.fullName}.`,
      booking.id,
    );

    saveMockState(state);
    return { ...booking };
  },

  async acceptBooking(bookingId: string, tutorUserId: string): Promise<Booking> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Booking request not found.');
    }
    if (booking.tutorId !== tutor.id) {
      throw new Error('You can only accept booking requests assigned to your tutor profile.');
    }

    assertBookingTransition(booking.status, 'ACCEPTED');
    booking.status = 'ACCEPTED';

    const parent = state.parents.find((p) => p.id === booking.parentId);
    if (parent) {
      pushNotification(
        state,
        parent.userId,
        'BOOKING_ACCEPTED',
        'Booking Request Accepted — Contact Unlocked',
        `${tutor.fullName} accepted your tutoring request. Direct contact details are now unlocked.`,
        booking.id,
      );
    }

    saveMockState(state);
    return { ...booking };
  },

  async rejectBooking(bookingId: string, tutorUserId: string, reason: string): Promise<Booking> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Booking request not found.');
    }
    if (booking.tutorId !== tutor.id) {
      throw new Error('You can only decline booking requests assigned to your tutor profile.');
    }

    assertBookingTransition(booking.status, 'REJECTED');

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please provide a brief decline reason (at least 5 characters).');
    }

    booking.status = 'REJECTED';
    booking.rejectionReason = trimmedReason;

    const parent = state.parents.find((p) => p.id === booking.parentId);
    if (parent) {
      pushNotification(
        state,
        parent.userId,
        'BOOKING_REJECTED',
        'Booking Request Declined',
        `${tutor.fullName} could not accept this request: ${trimmedReason}`,
        booking.id,
      );
    }

    saveMockState(state);
    return { ...booking };
  },

  async cancelBooking(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
    reason: string,
  ): Promise<Booking> {
    const state = loadMockState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Booking not found.');
    }

    assertActorAuthorizedForBooking(state, booking, actorUserId, actorRole);
    assertBookingTransition(booking.status, 'CANCELLED');

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please provide a cancellation reason (at least 5 characters).');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    booking.status = 'CANCELLED';
    booking.cancellationReason = trimmedReason;
    booking.cancelledByRole = actorRole;

    // Cancel any open SCHEDULED lessons under this booking so tutor availability stays accurate.
    for (const lesson of state.lessons) {
      if (lesson.bookingId === booking.id && lesson.status === 'SCHEDULED') {
        const hoursUntilStart = (new Date(lesson.scheduledStart).getTime() - nowMs) / 3_600_000;
        const isLateCancellation = hoursUntilStart < LATE_CANCEL_THRESHOLD_HOURS;
        lesson.status = 'CANCELLED';

        const existingAttendance = state.attendance.find((a) => a.lessonId === lesson.id);
        if (!existingAttendance) {
          state.attendance.push({
            id: generateId('att'),
            lessonId: lesson.id,
            studentPresent: false,
            tutorPunctualityMins: 0,
            cancellationReason: `Booking cancelled: ${trimmedReason}`,
            cancelledByRole: actorRole,
            isLateCancellation,
            recordedBy: actorUserId,
            recordedAt: nowIso,
          });
        }
      }
    }

    const parent = state.parents.find((p) => p.id === booking.parentId);
    const tutor = state.tutors.find((t) => t.id === booking.tutorId);
    if (actorRole !== 'PARENT' && parent) {
      pushNotification(
        state,
        parent.userId,
        'BOOKING_CANCELLED',
        'Tutoring Booking Cancelled',
        `A booking was cancelled (${actorRole}): ${trimmedReason}`,
        booking.id,
      );
    }
    if (actorRole !== 'TUTOR' && tutor) {
      pushNotification(
        state,
        tutor.userId,
        'BOOKING_CANCELLED',
        'Tutoring Booking Cancelled',
        `A booking was cancelled (${actorRole}): ${trimmedReason}`,
        booking.id,
      );
    }

    if (actorRole === 'ADMIN') {
      const adminUser = state.users.find((u) => u.id === actorUserId);
      state.auditLogs.push({
        id: generateId('aud'),
        actorUserId,
        actorRole: 'ADMIN',
        actorName: adminUser?.fullName ?? 'Platform Admin',
        action: 'BOOKING_CANCELLED_BY_ADMIN',
        targetType: 'BOOKING',
        targetId: booking.id,
        summary: `Admin cancelled booking ${booking.id}: ${trimmedReason}`,
        createdAt: nowIso,
      });
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return { ...booking };
  },

  async completeEngagement(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
  ): Promise<Booking> {
    const state = loadMockState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Booking not found.');
    }

    assertActorAuthorizedForBooking(state, booking, actorUserId, actorRole);
    assertBookingTransition(booking.status, 'COMPLETED');

    booking.status = 'COMPLETED';

    const parent = state.parents.find((p) => p.id === booking.parentId);
    const tutor = state.tutors.find((t) => t.id === booking.tutorId);
    if (actorRole !== 'PARENT' && parent) {
      pushNotification(
        state,
        parent.userId,
        'BOOKING_COMPLETED',
        'Tutoring Engagement Completed',
        'Your tutoring engagement has been marked completed.',
        booking.id,
      );
    }
    if (actorRole !== 'TUTOR' && tutor) {
      pushNotification(
        state,
        tutor.userId,
        'BOOKING_COMPLETED',
        'Tutoring Engagement Completed',
        'An active tutoring engagement was marked completed.',
        booking.id,
      );
    }

    if (actorRole === 'ADMIN') {
      const adminUser = state.users.find((u) => u.id === actorUserId);
      state.auditLogs.push({
        id: generateId('aud'),
        actorUserId,
        actorRole: 'ADMIN',
        actorName: adminUser?.fullName ?? 'Platform Admin',
        action: 'BOOKING_COMPLETED_BY_ADMIN',
        targetType: 'BOOKING',
        targetId: booking.id,
        summary: `Admin marked engagement ${booking.id} as COMPLETED.`,
        createdAt: new Date().toISOString(),
      });
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return { ...booking };
  },

  async scheduleLessons(tutorUserId: string, payload: ScheduleLessonPayload): Promise<Lesson[]> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === payload.bookingId);
    if (!booking) {
      throw new Error('Booking not found.');
    }
    if (booking.tutorId !== tutor.id) {
      throw new Error('You can only schedule lessons for your own bookings.');
    }
    if (booking.status !== 'ACCEPTED' && booking.status !== 'ACTIVE') {
      throw new Error(
        `Lessons can only be scheduled on ACCEPTED or ACTIVE bookings (current status: ${booking.status}).`,
      );
    }

    const baseStartMs = new Date(payload.scheduledStart).getTime();
    const baseEndMs = new Date(payload.scheduledEnd).getTime();
    if (!Number.isFinite(baseStartMs) || !Number.isFinite(baseEndMs)) {
      throw new Error('Please choose a valid lesson date, start time, and end time.');
    }
    if (baseStartMs >= baseEndMs) {
      throw new Error('Lesson end time must be after the start time.');
    }

    const durationMs = baseEndMs - baseStartMs;
    if (durationMs < MIN_LESSON_MS || durationMs > MAX_LESSON_MS) {
      throw new Error('Lesson duration must be between 30 minutes and 4 hours.');
    }

    const repeatWeeks = payload.repeatWeeks ?? 1;
    if (!Number.isInteger(repeatWeeks) || repeatWeeks < 1 || repeatWeeks > 4) {
      throw new Error('Recurrence must be between 1 and 4 weekly sessions.');
    }

    let sanitizedMeetingUrl: string | undefined;
    if (booking.deliveryMode === 'ONLINE' && payload.meetingUrl?.trim()) {
      sanitizedMeetingUrl = validateHttpUrl(payload.meetingUrl);
    }

    // Build proposed slots (+7 days per repeat; EAT has no DST)
    const proposedSlots: Array<{ startMs: number; endMs: number }> = [];
    for (let weekIdx = 0; weekIdx < repeatWeeks; weekIdx += 1) {
      proposedSlots.push({
        startMs: baseStartMs + weekIdx * WEEK_MS,
        endMs: baseEndMs + weekIdx * WEEK_MS,
      });
    }

    // Double-booking check across ALL SCHEDULED lessons belonging to this tutor
    const tutorBookingIds = new Set(
      state.bookings.filter((b) => b.tutorId === tutor.id).map((b) => b.id),
    );
    const existingScheduled = state.lessons.filter(
      (l) => l.status === 'SCHEDULED' && tutorBookingIds.has(l.bookingId),
    );

    for (const slot of proposedSlots) {
      for (const existing of existingScheduled) {
        const existStartMs = new Date(existing.scheduledStart).getTime();
        const existEndMs = new Date(existing.scheduledEnd).getTime();
        if (slot.startMs < existEndMs && slot.endMs > existStartMs) {
          throw new Error(
            `Scheduling conflict: you already have a lesson scheduled during ${formatWindowEat(existStartMs, existEndMs)}`,
          );
        }
      }
    }

    // Auto-transition ACCEPTED -> ACTIVE on first scheduled lesson
    if (booking.status === 'ACCEPTED') {
      assertBookingTransition('ACCEPTED', 'ACTIVE');
      booking.status = 'ACTIVE';
    }

    const createdLessons: Lesson[] = proposedSlots.map((slot) => ({
      id: generateId('les'),
      bookingId: booking.id,
      scheduledStart: new Date(slot.startMs).toISOString(),
      scheduledEnd: new Date(slot.endMs).toISOString(),
      meetingUrl: sanitizedMeetingUrl,
      status: 'SCHEDULED',
    }));

    state.lessons.push(...createdLessons);

    const parent = state.parents.find((p) => p.id === booking.parentId);
    if (parent) {
      const subjectName = state.subjects.find((s) => s.id === booking.subjectId)?.name ?? 'Tutoring';
      pushNotification(
        state,
        parent.userId,
        'LESSON_SCHEDULED',
        `${createdLessons.length} ${subjectName} Lesson${createdLessons.length > 1 ? 's' : ''} Scheduled`,
        `${tutor.fullName} scheduled ${createdLessons.length} session${createdLessons.length > 1 ? 's' : ''} starting ${formatWindowEat(proposedSlots[0].startMs, proposedSlots[0].endMs)}.`,
        createdLessons[0].id,
      );
    }

    saveMockState(state);
    return createdLessons.map((l) => ({ ...l }));
  },

  async updateLessonMeetingLink(
    lessonId: string,
    tutorUserId: string,
    meetingUrl: string,
  ): Promise<Lesson> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('Lesson not found.');
    }

    const booking = state.bookings.find((b) => b.id === lesson.bookingId);
    if (!booking || booking.tutorId !== tutor.id) {
      throw new Error('You do not have permission to update this lesson.');
    }
    if (booking.deliveryMode !== 'ONLINE') {
      throw new Error('Online meeting links are only supported for ONLINE bookings.');
    }
    if (lesson.status !== 'SCHEDULED') {
      throw new Error('Meeting links can only be updated on upcoming SCHEDULED lessons.');
    }

    lesson.meetingUrl = validateHttpUrl(meetingUrl);
    saveMockState(state);
    return { ...lesson };
  },

  async completeLesson(
    lessonId: string,
    tutorUserId: string,
    payload: CompleteLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('Lesson not found.');
    }

    const booking = state.bookings.find((b) => b.id === lesson.bookingId);
    if (!booking || booking.tutorId !== tutor.id) {
      throw new Error('You do not have permission to complete this lesson.');
    }

    if (lesson.status !== 'SCHEDULED') {
      throw new Error(`Invalid lesson transition from ${lesson.status} to COMPLETED.`);
    }

    if (!Number.isFinite(payload.tutorPunctualityMins) || payload.tutorPunctualityMins < 0) {
      throw new Error('Punctuality minutes must be 0 or greater.');
    }

    const nowIso = new Date().toISOString();
    lesson.status = 'COMPLETED';
    lesson.actualEnd = nowIso;
    lesson.lessonNotes = payload.lessonNotes?.trim() || undefined;

    const attendanceRecord: AttendanceRecord = {
      id: generateId('att'),
      lessonId: lesson.id,
      studentPresent: Boolean(payload.studentPresent),
      tutorPunctualityMins: Math.round(payload.tutorPunctualityMins),
      recordedBy: tutorUserId,
      recordedAt: nowIso,
    };

    const existingIdx = state.attendance.findIndex((a) => a.lessonId === lesson.id);
    if (existingIdx >= 0) {
      state.attendance[existingIdx] = attendanceRecord;
    } else {
      state.attendance.push(attendanceRecord);
    }

    recalculateBookingCompletedCount(state, booking);

    const parent = state.parents.find((p) => p.id === booking.parentId);
    if (parent) {
      const subjectName = state.subjects.find((s) => s.id === booking.subjectId)?.name ?? 'Lesson';
      pushNotification(
        state,
        parent.userId,
        'LESSON_COMPLETED',
        `${subjectName} Lesson Completed`,
        `${tutor.fullName} logged completion for this session. Please confirm attendance in Bookings & Lessons.`,
        lesson.id,
      );
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return {
      lesson: { ...lesson },
      attendance: { ...attendanceRecord },
    };
  },

  async cancelLesson(
    lessonId: string,
    actorUserId: string,
    actorRole: UserRole,
    payload: CancelLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const state = loadMockState();
    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('Lesson not found.');
    }

    const booking = state.bookings.find((b) => b.id === lesson.bookingId);
    if (!booking) {
      throw new Error('Associated booking not found.');
    }

    assertActorAuthorizedForBooking(state, booking, actorUserId, actorRole);

    if (lesson.status !== 'SCHEDULED') {
      throw new Error(`Invalid lesson transition from ${lesson.status} to CANCELLED.`);
    }

    const trimmedReason = payload.reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please enter a cancellation reason (at least 5 characters).');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const hoursUntilStart = (new Date(lesson.scheduledStart).getTime() - nowMs) / 3_600_000;
    const isLateCancellation = hoursUntilStart < LATE_CANCEL_THRESHOLD_HOURS;

    lesson.status = 'CANCELLED';

    const attendanceRecord: AttendanceRecord = {
      id: generateId('att'),
      lessonId: lesson.id,
      studentPresent: false,
      tutorPunctualityMins: 0,
      cancellationReason: trimmedReason,
      cancelledByRole: actorRole,
      isLateCancellation,
      recordedBy: actorUserId,
      recordedAt: nowIso,
    };

    const existingIdx = state.attendance.findIndex((a) => a.lessonId === lesson.id);
    if (existingIdx >= 0) {
      state.attendance[existingIdx] = attendanceRecord;
    } else {
      state.attendance.push(attendanceRecord);
    }

    const parent = state.parents.find((p) => p.id === booking.parentId);
    const tutor = state.tutors.find((t) => t.id === booking.tutorId);
    const lateLabel = isLateCancellation ? ' (Late cancellation < 24h)' : '';

    if (actorRole !== 'PARENT' && parent) {
      pushNotification(
        state,
        parent.userId,
        'LESSON_CANCELLED',
        `Lesson Cancelled${lateLabel}`,
        `A scheduled lesson was cancelled by ${actorRole}: ${trimmedReason}`,
        lesson.id,
      );
    }
    if (actorRole !== 'TUTOR' && tutor) {
      pushNotification(
        state,
        tutor.userId,
        'LESSON_CANCELLED',
        `Lesson Cancelled${lateLabel}`,
        `A scheduled lesson was cancelled by ${actorRole}: ${trimmedReason}`,
        lesson.id,
      );
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return {
      lesson: { ...lesson },
      attendance: { ...attendanceRecord },
    };
  },

  async markLessonNoShow(
    lessonId: string,
    tutorUserId: string,
    note: string,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('Lesson not found.');
    }

    const booking = state.bookings.find((b) => b.id === lesson.bookingId);
    if (!booking || booking.tutorId !== tutor.id) {
      throw new Error('You do not have permission to update this lesson.');
    }
    if (lesson.status !== 'SCHEDULED') {
      throw new Error(`Invalid lesson transition from ${lesson.status} to NO_SHOW.`);
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length < 5) {
      throw new Error('Please provide a brief no-show note (at least 5 characters).');
    }

    const nowIso = new Date().toISOString();
    lesson.status = 'NO_SHOW';

    const attendanceRecord: AttendanceRecord = {
      id: generateId('att'),
      lessonId: lesson.id,
      studentPresent: false,
      tutorPunctualityMins: 0,
      cancellationReason: trimmedNote,
      recordedBy: tutorUserId,
      recordedAt: nowIso,
    };

    const existingIdx = state.attendance.findIndex((a) => a.lessonId === lesson.id);
    if (existingIdx >= 0) {
      state.attendance[existingIdx] = attendanceRecord;
    } else {
      state.attendance.push(attendanceRecord);
    }

    const parent = state.parents.find((p) => p.id === booking.parentId);
    if (parent) {
      pushNotification(
        state,
        parent.userId,
        'LESSON_NO_SHOW',
        'Lesson Marked Student No-Show',
        `${tutor.fullName} marked a scheduled session as No-Show: ${trimmedNote}`,
        lesson.id,
      );
    }

    saveMockState(state);
    return {
      lesson: { ...lesson },
      attendance: { ...attendanceRecord },
    };
  },

  async confirmLessonByParent(lessonId: string, parentUserId: string): Promise<Lesson> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found.');
    }

    const lesson = state.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new Error('Lesson not found.');
    }

    const booking = state.bookings.find((b) => b.id === lesson.bookingId);
    if (!booking || booking.parentId !== parent.id) {
      throw new Error('You can only confirm completed lessons for your own children.');
    }

    if (lesson.status !== 'COMPLETED') {
      throw new Error('Only COMPLETED lessons can be confirmed by a parent.');
    }

    lesson.parentConfirmedAt = lesson.parentConfirmedAt ?? new Date().toISOString();
    saveMockState(state);
    return { ...lesson };
  },
};
