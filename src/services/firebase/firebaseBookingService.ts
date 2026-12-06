import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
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
  AttendanceRecord,
  Booking,
  BookingStatus,
  Lesson,
  StudentProfile,
  TutorProfile,
} from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import {
  appendAuditLogDoc,
  findParentByUserId,
  findStudentByUserId,
  findTutorRecordByUserId,
  formatWindowEat,
  generateFirestoreId,
  getSystemConfigDoc,
  getTutorPrivateContact,
  pushNotificationDoc,
  recalculateAllTutorScoresInFirestore,
  recomputeSingleTutorScoreByTutorUser,
  stripUndefined,
  toAttendanceRecord,
  toBooking,
  toLesson,
  toParentProfile,
  toPublicTutorProfile,
  toStudentProfile,
  validateHttpUrl,
} from './firebaseHelpers';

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

function assertBookingTransition(current: BookingStatus, next: BookingStatus): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new Error(`Invalid booking transition from ${current} to ${next}`);
  }
}

function getScopeConstraint(actorUserId: string, actorRole: UserRole): QueryConstraint | null {
  if (actorRole === 'ADMIN') return null;
  if (actorRole === 'PARENT') return where('parentUserId', '==', actorUserId);
  if (actorRole === 'TUTOR') return where('tutorUserId', '==', actorUserId);
  return where('studentUserId', '==', actorUserId);
}

async function assertActorAuthorizedForBooking(
  booking: Booking,
  bookingRaw: Record<string, unknown>,
  actorUserId: string,
  actorRole: UserRole,
): Promise<string> {
  const db = assertFirebaseDb();
  if (actorRole === 'ADMIN') {
    const adminSnap = await getDoc(doc(db, 'users', actorUserId));
    if (!adminSnap.exists() || adminSnap.data().role !== 'ADMIN') {
      throw new Error('Administrator account not found.');
    }
    return String(adminSnap.data().fullName ?? 'Platform Admin');
  }
  if (actorRole === 'PARENT') {
    if (String(bookingRaw.parentUserId ?? '') === actorUserId) {
      return String(bookingRaw.parentName ?? 'Parent');
    }
    const parent = await findParentByUserId(actorUserId);
    if (parent && parent.id === booking.parentId) {
      return parent.fullName;
    }
    throw new Error('You do not have permission to modify this booking.');
  }
  if (actorRole === 'TUTOR') {
    if (String(bookingRaw.tutorUserId ?? '') === actorUserId) {
      return String((bookingRaw.tutorSummary as Record<string, unknown> | undefined)?.fullName ?? 'Tutor');
    }
    const tutor = await findTutorRecordByUserId(actorUserId);
    if (tutor && tutor.id === booking.tutorId) {
      return tutor.tutor.fullName;
    }
    throw new Error('You do not have permission to modify this booking.');
  }

  throw new Error('Students cannot modify or cancel tutoring bookings.');
}

function assembleResolvedBooking(params: {
  booking: Booking;
  bookingRaw: Record<string, unknown>;
  studentMap: Map<string, StudentProfile>;
  tutorMap: Map<string, Omit<TutorProfile, 'privateContact'>>;
  contactByTutorId: Map<string, TutorProfile['privateContact'] | null>;
  lessonsByBookingId: Map<string, Lesson[]>;
  attendanceByLessonId: Map<string, AttendanceRecord>;
  isAdminViewer: boolean;
  parentNameOverride?: string;
  parentSubCityOverride?: string;
}): ResolvedBookingItem | null {
  const { booking, bookingRaw } = params;
  const student = params.studentMap.get(booking.studentId);
  const tutorFallback = bookingRaw.tutorSummary as
    | Partial<Omit<TutorProfile, 'privateContact'>>
    | undefined;
  const tutor = params.tutorMap.get(booking.tutorId) ?? (tutorFallback?.id ? (tutorFallback as Omit<TutorProfile, 'privateContact'>) : undefined);

  if (!student || !tutor) {
    return null;
  }

  const unlockContact = params.isAdminViewer || CONTACT_UNLOCK_STATUSES.has(booking.status);
  const contact = unlockContact ? params.contactByTutorId.get(booking.tutorId) ?? null : null;
  const lessons = (params.lessonsByBookingId.get(booking.id) ?? [])
    .slice()
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
    .map((lesson) => ({
      lesson,
      attendance: params.attendanceByLessonId.get(lesson.id) ?? null,
    }));

  return {
    booking,
    parentName:
      params.parentNameOverride ?? String(bookingRaw.parentName ?? 'Parent'),
    parentSubCity:
      params.parentSubCityOverride ?? String(bookingRaw.parentSubCity ?? 'Addis Ababa'),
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
      unlockedContact: contact,
    },
    lessons,
  };
}

export const firebaseBookingService: IBookingService = {
  async getBookingsForParent(parentUserId: string): Promise<ResolvedBookingItem[]> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      return [];
    }

    const [bookingsSnap, studentsSnap, lessonsSnap, attendanceSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'students'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'lessons'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'attendance'), where('parentUserId', '==', parentUserId))),
    ]);

    const bookingPairs = bookingsSnap.docs
      .map((d) => ({ booking: toBooking(d.id, d.data()), raw: d.data() }))
      .filter((item) => item.booking.parentId === parent.id)
      .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));

    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );

    const uniqueTutorIds = Array.from(new Set(bookingPairs.map((p) => p.booking.tutorId)));
    const unlockedTutorIds = new Set(
      bookingPairs
        .filter((p) => CONTACT_UNLOCK_STATUSES.has(p.booking.status))
        .map((p) => p.booking.tutorId),
    );

    const tutorMap = new Map<string, Omit<TutorProfile, 'privateContact'>>();
    const contactByTutorId = new Map<string, TutorProfile['privateContact'] | null>();

    await Promise.all(
      uniqueTutorIds.map(async (tutorId) => {
        try {
          const tutorSnap = await getDoc(doc(db, 'tutors', tutorId));
          if (tutorSnap.exists()) {
            tutorMap.set(tutorId, toPublicTutorProfile(tutorSnap.id, tutorSnap.data()));
          }
        } catch {
          // Fallback to tutorSummary stored on booking if tutor later became unverified
        }
        if (unlockedTutorIds.has(tutorId)) {
          contactByTutorId.set(tutorId, await getTutorPrivateContact(tutorId));
        }
      }),
    );

    const lessonsByBookingId = new Map<string, Lesson[]>();
    for (const d of lessonsSnap.docs) {
      const lesson = toLesson(d.id, d.data());
      const arr = lessonsByBookingId.get(lesson.bookingId) ?? [];
      arr.push(lesson);
      lessonsByBookingId.set(lesson.bookingId, arr);
    }

    const attendanceByLessonId = new Map(
      attendanceSnap.docs.map((d) => {
        const rec = toAttendanceRecord(d.id, d.data());
        return [rec.lessonId, rec] as const;
      }),
    );

    return bookingPairs
      .map((pair) =>
        assembleResolvedBooking({
          booking: pair.booking,
          bookingRaw: pair.raw,
          studentMap,
          tutorMap,
          contactByTutorId,
          lessonsByBookingId,
          attendanceByLessonId,
          isAdminViewer: false,
          parentNameOverride: parent.fullName,
          parentSubCityOverride: parent.subCity,
        }),
      )
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getBookingsForTutor(tutorUserId: string): Promise<ResolvedBookingItem[]> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(tutorUserId);
    if (!record) {
      return [];
    }

    const [bookingsSnap, studentsSnap, lessonsSnap, attendanceSnap, ownContact] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('tutorUserId', '==', tutorUserId))),
      getDocs(
        query(
          collection(db, 'students'),
          where('assignedTutorUserIds', 'array-contains', tutorUserId),
        ),
      ),
      getDocs(query(collection(db, 'lessons'), where('tutorUserId', '==', tutorUserId))),
      getDocs(query(collection(db, 'attendance'), where('tutorUserId', '==', tutorUserId))),
      getTutorPrivateContact(record.id),
    ]);

    const bookingPairs = bookingsSnap.docs
      .map((d) => ({ booking: toBooking(d.id, d.data()), raw: d.data() }))
      .filter((item) => item.booking.tutorId === record.id)
      .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));

    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );

    // Fetch any assigned student doc not yet in array-contains result
    const missingStudentIds = Array.from(
      new Set(
        bookingPairs
          .map((p) => p.booking.studentId)
          .filter((sid) => !studentMap.has(sid)),
      ),
    );
    await Promise.all(
      missingStudentIds.map(async (sid) => {
        try {
          const sSnap = await getDoc(doc(db, 'students', sid));
          if (sSnap.exists()) {
            studentMap.set(sid, toStudentProfile(sSnap.id, sSnap.data()));
          }
        } catch {
          // Ignore unauthorized or deleted student docs
        }
      }),
    );

    const tutorMap = new Map([[record.id, record.tutor]]);
    const contactByTutorId = new Map([[record.id, ownContact]]);

    const lessonsByBookingId = new Map<string, Lesson[]>();
    for (const d of lessonsSnap.docs) {
      const lesson = toLesson(d.id, d.data());
      const arr = lessonsByBookingId.get(lesson.bookingId) ?? [];
      arr.push(lesson);
      lessonsByBookingId.set(lesson.bookingId, arr);
    }

    const attendanceByLessonId = new Map(
      attendanceSnap.docs.map((d) => {
        const rec = toAttendanceRecord(d.id, d.data());
        return [rec.lessonId, rec] as const;
      }),
    );

    return bookingPairs
      .map((pair) =>
        assembleResolvedBooking({
          booking: pair.booking,
          bookingRaw: pair.raw,
          studentMap,
          tutorMap,
          contactByTutorId,
          lessonsByBookingId,
          attendanceByLessonId,
          isAdminViewer: false,
        }),
      )
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getScheduleForStudent(studentUserId: string): Promise<ResolvedLessonItem[]> {
    const db = assertFirebaseDb();
    const found = await findStudentByUserId(studentUserId);
    if (!found) {
      return [];
    }

    const [bookingsSnap, lessonsSnap, attendanceSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('studentUserId', '==', studentUserId))),
      getDocs(query(collection(db, 'lessons'), where('studentUserId', '==', studentUserId))),
      getDocs(query(collection(db, 'attendance'), where('studentUserId', '==', studentUserId))),
    ]);

    const visibleBookingMap = new Map<string, { booking: Booking; raw: Record<string, unknown> }>();
    for (const d of bookingsSnap.docs) {
      const b = toBooking(d.id, d.data());
      if (b.studentId === found.student.id && b.status !== 'REQUESTED' && b.status !== 'REJECTED') {
        visibleBookingMap.set(b.id, { booking: b, raw: d.data() });
      }
    }

    const attendanceByLessonId = new Map(
      attendanceSnap.docs.map((d) => {
        const rec = toAttendanceRecord(d.id, d.data());
        return [rec.lessonId, rec] as const;
      }),
    );

    return lessonsSnap.docs
      .map((d) => toLesson(d.id, d.data()))
      .filter((l) => visibleBookingMap.has(l.bookingId))
      .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
      .map((lesson) => {
        const pair = visibleBookingMap.get(lesson.bookingId)!;
        const tutorSummary = pair.raw.tutorSummary as Record<string, unknown> | undefined;
        return {
          lesson,
          attendance: attendanceByLessonId.get(lesson.id) ?? null,
          booking: pair.booking,
          studentName: found.student.fullName,
          parentName: String(pair.raw.parentName ?? 'Parent'),
          tutorName: String(tutorSummary?.fullName ?? 'Assigned Tutor'),
        };
      });
  },

  async getAllBookingsForAdmin(
    statusFilter: BookingStatus | 'ALL' = 'ALL',
  ): Promise<ResolvedBookingItem[]> {
    const db = assertFirebaseDb();
    const bookingsQuery =
      statusFilter === 'ALL'
        ? collection(db, 'bookings')
        : query(collection(db, 'bookings'), where('status', '==', statusFilter));

    const [bookingsSnap, parentsSnap, studentsSnap, tutorsSnap, lessonsSnap, attendanceSnap] =
      await Promise.all([
        getDocs(bookingsQuery),
        getDocs(collection(db, 'parents')),
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'tutors')),
        getDocs(collection(db, 'lessons')),
        getDocs(collection(db, 'attendance')),
      ]);

    const parentMap = new Map(parentsSnap.docs.map((d) => [d.id, toParentProfile(d.id, d.data())]));
    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const tutorMap = new Map(
      tutorsSnap.docs.map((d) => [d.id, toPublicTutorProfile(d.id, d.data())]),
    );

    const contactByTutorId = new Map<string, TutorProfile['privateContact'] | null>();
    await Promise.all(
      tutorsSnap.docs.map(async (d) => {
        contactByTutorId.set(d.id, await getTutorPrivateContact(d.id));
      }),
    );

    const lessonsByBookingId = new Map<string, Lesson[]>();
    for (const d of lessonsSnap.docs) {
      const lesson = toLesson(d.id, d.data());
      const arr = lessonsByBookingId.get(lesson.bookingId) ?? [];
      arr.push(lesson);
      lessonsByBookingId.set(lesson.bookingId, arr);
    }

    const attendanceByLessonId = new Map(
      attendanceSnap.docs.map((d) => {
        const rec = toAttendanceRecord(d.id, d.data());
        return [rec.lessonId, rec] as const;
      }),
    );

    return bookingsSnap.docs
      .map((d) => ({ booking: toBooking(d.id, d.data()), raw: d.data() }))
      .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt))
      .map((pair) => {
        const parent = parentMap.get(pair.booking.parentId);
        return assembleResolvedBooking({
          booking: pair.booking,
          bookingRaw: pair.raw,
          studentMap,
          tutorMap,
          contactByTutorId,
          lessonsByBookingId,
          attendanceByLessonId,
          isAdminViewer: true,
          parentNameOverride: parent?.fullName,
          parentSubCityOverride: parent?.subCity,
        });
      })
      .filter((item): item is ResolvedBookingItem => item !== null);
  },

  async getAttendanceAuditForAdmin(): Promise<ResolvedLessonItem[]> {
    const db = assertFirebaseDb();
    const [lessonsSnap, attendanceSnap, bookingsSnap, parentsSnap, studentsSnap, tutorsSnap] =
      await Promise.all([
        getDocs(collection(db, 'lessons')),
        getDocs(collection(db, 'attendance')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'parents')),
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'tutors')),
      ]);

    const attendanceByLessonId = new Map(
      attendanceSnap.docs.map((d) => {
        const rec = toAttendanceRecord(d.id, d.data());
        return [rec.lessonId, rec] as const;
      }),
    );
    const bookingMap = new Map(bookingsSnap.docs.map((d) => [d.id, toBooking(d.id, d.data())]));
    const parentMap = new Map(parentsSnap.docs.map((d) => [d.id, toParentProfile(d.id, d.data())]));
    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const tutorMap = new Map(
      tutorsSnap.docs.map((d) => [d.id, toPublicTutorProfile(d.id, d.data())]),
    );

    return lessonsSnap.docs
      .map((d) => toLesson(d.id, d.data()))
      .filter((l) => l.status !== 'SCHEDULED' || attendanceByLessonId.has(l.id))
      .map((lesson): ResolvedLessonItem | null => {
        const booking = bookingMap.get(lesson.bookingId);
        if (!booking) return null;
        const student = studentMap.get(booking.studentId);
        const parent = parentMap.get(booking.parentId);
        const tutor = tutorMap.get(booking.tutorId);
        if (!student || !parent || !tutor) return null;
        return {
          lesson,
          attendance: attendanceByLessonId.get(lesson.id) ?? null,
          booking,
          studentName: student.fullName,
          parentName: parent.fullName,
          tutorName: tutor.fullName,
        };
      })
      .filter((item): item is ResolvedLessonItem => item !== null)
      .sort((a, b) => {
        const aTime = a.attendance?.recordedAt ?? a.lesson.actualEnd ?? a.lesson.scheduledStart;
        const bTime = b.attendance?.recordedAt ?? b.lesson.actualEnd ?? b.lesson.scheduledStart;
        return bTime.localeCompare(aTime);
      });
  },

  async createBooking(parentUserId: string, payload: CreateBookingPayload): Promise<Booking> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const [studentSnap, tutorSnap, sysConfig, currSnap, subjSnap, gradeSnap] = await Promise.all([
      getDoc(doc(db, 'students', payload.studentId)),
      getDoc(doc(db, 'tutors', payload.tutorId)),
      getSystemConfigDoc(),
      getDoc(doc(db, 'curricula', payload.curriculumId)),
      getDoc(doc(db, 'subjects', payload.subjectId)),
      getDoc(doc(db, 'grades', payload.gradeId)),
    ]);

    if (!studentSnap.exists() || String(studentSnap.data().parentId ?? '') !== parent.id) {
      throw new Error('Selected child profile does not belong to your account.');
    }
    const student = toStudentProfile(studentSnap.id, studentSnap.data());

    if (!tutorSnap.exists()) {
      throw new Error('Selected tutor was not found.');
    }
    const tutor = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());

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
    if (payload.isTrial && !sysConfig.allowTrialLessons) {
      throw new Error('Trial lessons are currently disabled by platform policy (PO-02).');
    }
    if (!currSnap.exists()) {
      throw new Error('Invalid curriculum selected.');
    }
    if (!subjSnap.exists()) {
      throw new Error('Invalid subject selected.');
    }
    if (!gradeSnap.exists()) {
      throw new Error('Invalid grade level selected.');
    }

    const bookingId = generateFirestoreId('bkg');
    const nowIso = new Date().toISOString();
    const booking: Booking = {
      id: bookingId,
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
      createdAt: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'bookings', bookingId),
      stripUndefined({
        ...booking,
        parentUserId,
        tutorUserId: tutor.userId,
        studentUserId: student.userId,
        parentName: parent.fullName,
        parentSubCity: parent.subCity,
        tutorSummary: {
          id: tutor.id,
          userId: tutor.userId,
          fullName: tutor.fullName,
          photoUrl: tutor.photoUrl,
          deliveryMode: tutor.deliveryMode,
          serviceAreas: tutor.serviceAreas,
        },
      }),
    );

    // Grant assigned tutor read permission on student profile per FR-006
    batch.update(studentSnap.ref, {
      assignedTutorUserIds: arrayUnion(tutor.userId),
    });

    await batch.commit();

    const subjectName = String(subjSnap.data().name ?? 'Tutoring');
    await pushNotificationDoc({
      userId: tutor.userId,
      type: 'NEW_BOOKING_REQUEST',
      title: 'New Tutoring Booking Request',
      body: `${parent.fullName} requested ${subjectName} (${booking.isTrial ? 'Trial • ' : ''}${booking.deliveryMode === 'PHYSICAL' ? 'In-Person' : 'Online'}) for ${student.fullName}.`,
      referenceId: booking.id,
      createdAt: nowIso,
    });

    return booking;
  },

  async acceptBooking(bookingId: string, tutorUserId: string): Promise<Booking> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const bookingRef = doc(db, 'bookings', bookingId);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(bookingRef);
      if (!snap.exists()) {
        throw new Error('Booking request not found.');
      }

      const raw = snap.data();
      const booking = toBooking(snap.id, raw);
      if (booking.tutorId !== tutorRecord.id) {
        throw new Error('You can only accept booking requests assigned to your tutor profile.');
      }

      assertBookingTransition(booking.status, 'ACCEPTED');
      const nowIso = new Date().toISOString();

      tx.update(bookingRef, { status: 'ACCEPTED' });

      const parentUserId = String(raw.parentUserId ?? '');
      if (parentUserId) {
        tx.set(doc(db, 'booking_access', `${parentUserId}_${tutorRecord.id}`), {
          parentUserId,
          tutorId: tutorRecord.id,
          tutorUserId,
          bookingId: booking.id,
          status: 'ACCEPTED',
          unlockedAt: nowIso,
        });
      }

      return {
        updated: { ...booking, status: 'ACCEPTED' as BookingStatus },
        parentUserId,
      };
    });

    if (result.parentUserId) {
      await pushNotificationDoc({
        userId: result.parentUserId,
        type: 'BOOKING_ACCEPTED',
        title: 'Booking Request Accepted — Contact Unlocked',
        body: `${tutorRecord.tutor.fullName} accepted your tutoring request. Direct contact details are now unlocked.`,
        referenceId: bookingId,
      });
    }

    return result.updated;
  },

  async rejectBooking(bookingId: string, tutorUserId: string, reason: string): Promise<Booking> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please provide a brief decline reason (at least 5 characters).');
    }

    const bookingRef = doc(db, 'bookings', bookingId);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(bookingRef);
      if (!snap.exists()) {
        throw new Error('Booking request not found.');
      }

      const raw = snap.data();
      const booking = toBooking(snap.id, raw);
      if (booking.tutorId !== tutorRecord.id) {
        throw new Error('You can only decline booking requests assigned to your tutor profile.');
      }

      assertBookingTransition(booking.status, 'REJECTED');
      tx.update(bookingRef, {
        status: 'REJECTED',
        rejectionReason: trimmedReason,
      });

      return {
        updated: {
          ...booking,
          status: 'REJECTED' as BookingStatus,
          rejectionReason: trimmedReason,
        },
        parentUserId: String(raw.parentUserId ?? ''),
      };
    });

    if (result.parentUserId) {
      await pushNotificationDoc({
        userId: result.parentUserId,
        type: 'BOOKING_REJECTED',
        title: 'Booking Request Declined',
        body: `${tutorRecord.tutor.fullName} could not accept this request: ${trimmedReason}`,
        referenceId: bookingId,
      });
    }

    return result.updated;
  },

  async cancelBooking(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
    reason: string,
  ): Promise<Booking> {
    const db = assertFirebaseDb();
    const bookingRef = doc(db, 'bookings', bookingId);
    const initialSnap = await getDoc(bookingRef);
    if (!initialSnap.exists()) {
      throw new Error('Booking not found.');
    }

    const initialRaw = initialSnap.data();
    const initialBooking = toBooking(initialSnap.id, initialRaw);
    const actorName = await assertActorAuthorizedForBooking(
      initialBooking,
      initialRaw,
      actorUserId,
      actorRole,
    );

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please provide a cancellation reason (at least 5 characters).');
    }

    const scopeConstraint = getScopeConstraint(actorUserId, actorRole);
    const lessonConstraints: QueryConstraint[] = [
      where('bookingId', '==', bookingId),
      where('status', '==', 'SCHEDULED'),
      ...(scopeConstraint ? [scopeConstraint] : []),
    ];

    const parentUserId = String(initialRaw.parentUserId ?? '');
    const tutorUserId = String(initialRaw.tutorUserId ?? '');
    const studentUserId = initialRaw.studentUserId ? String(initialRaw.studentUserId) : null;

    const [openLessonsSnap, siblingBookingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'lessons'), ...lessonConstraints)),
      getDocs(
        query(
          collection(db, 'bookings'),
          ...(scopeConstraint ? [scopeConstraint] : [where('parentUserId', '==', parentUserId)]),
        ),
      ),
    ]);

    const hasOtherUnlockedBooking = siblingBookingsSnap.docs.some((d) => {
      if (d.id === bookingId) return false;
      const b = toBooking(d.id, d.data());
      return (
        b.parentId === initialBooking.parentId &&
        b.tutorId === initialBooking.tutorId &&
        CONTACT_UNLOCK_STATUSES.has(b.status)
      );
    });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const updatedBooking = await runTransaction(db, async (tx) => {
      const snap = await tx.get(bookingRef);
      if (!snap.exists()) {
        throw new Error('Booking not found.');
      }
      const booking = toBooking(snap.id, snap.data());
      assertBookingTransition(booking.status, 'CANCELLED');

      const attRefsAndSnaps = await Promise.all(
        openLessonsSnap.docs.map(async (lessonDoc) => {
          const attRef = doc(db, 'attendance', lessonDoc.id);
          const attSnap = await tx.get(attRef);
          return { lessonDoc, attRef, attExists: attSnap.exists() };
        }),
      );

      tx.update(bookingRef, {
        status: 'CANCELLED',
        cancellationReason: trimmedReason,
        cancelledByRole: actorRole,
      });

      for (const item of attRefsAndSnaps) {
        const lessonData = item.lessonDoc.data();
        const hoursUntilStart =
          (new Date(String(lessonData.scheduledStart ?? '')).getTime() - nowMs) / 3_600_000;
        const isLateCancellation = hoursUntilStart < LATE_CANCEL_THRESHOLD_HOURS;

        tx.update(item.lessonDoc.ref, { status: 'CANCELLED' });

        if (!item.attExists) {
          tx.set(
            item.attRef,
            stripUndefined({
              id: item.lessonDoc.id,
              lessonId: item.lessonDoc.id,
              bookingId: booking.id,
              tutorId: booking.tutorId,
              parentUserId,
              tutorUserId,
              studentUserId,
              studentPresent: false,
              tutorPunctualityMins: 0,
              cancellationReason: `Booking cancelled: ${trimmedReason}`,
              cancelledByRole: actorRole,
              isLateCancellation,
              recordedBy: actorUserId,
              recordedAt: nowIso,
            }),
          );
        }
      }

      if (!hasOtherUnlockedBooking && parentUserId) {
        tx.delete(doc(db, 'booking_access', `${parentUserId}_${booking.tutorId}`));
      }

      return {
        ...booking,
        status: 'CANCELLED' as BookingStatus,
        cancellationReason: trimmedReason,
        cancelledByRole: actorRole,
      };
    });

    const sideEffects: Promise<unknown>[] = [];
    if (actorRole !== 'PARENT' && parentUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: parentUserId,
          type: 'BOOKING_CANCELLED',
          title: 'Tutoring Booking Cancelled',
          body: `A booking was cancelled (${actorRole}): ${trimmedReason}`,
          referenceId: bookingId,
          createdAt: nowIso,
        }),
      );
    }
    if (actorRole !== 'TUTOR' && tutorUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'BOOKING_CANCELLED',
          title: 'Tutoring Booking Cancelled',
          body: `A booking was cancelled (${actorRole}): ${trimmedReason}`,
          referenceId: bookingId,
          createdAt: nowIso,
        }),
      );
    }
    if (actorRole === 'ADMIN') {
      sideEffects.push(
        appendAuditLogDoc(
          {
            actorUserId,
            actorRole: 'ADMIN',
            actorName,
            action: 'BOOKING_CANCELLED_BY_ADMIN',
            targetType: 'BOOKING',
            targetId: bookingId,
            summary: `Admin cancelled booking ${bookingId}: ${trimmedReason}`,
          },
          nowIso,
        ),
      );
      sideEffects.push(recalculateAllTutorScoresInFirestore());
    } else if (actorRole === 'TUTOR') {
      sideEffects.push(recomputeSingleTutorScoreByTutorUser(updatedBooking.tutorId, tutorUserId));
    }

    await Promise.all(sideEffects);
    return updatedBooking;
  },

  async completeEngagement(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
  ): Promise<Booking> {
    const db = assertFirebaseDb();
    const bookingRef = doc(db, 'bookings', bookingId);
    const initialSnap = await getDoc(bookingRef);
    if (!initialSnap.exists()) {
      throw new Error('Booking not found.');
    }

    const initialRaw = initialSnap.data();
    const initialBooking = toBooking(initialSnap.id, initialRaw);
    const actorName = await assertActorAuthorizedForBooking(
      initialBooking,
      initialRaw,
      actorUserId,
      actorRole,
    );

    const parentUserId = String(initialRaw.parentUserId ?? '');
    const tutorUserId = String(initialRaw.tutorUserId ?? '');

    const updatedBooking = await runTransaction(db, async (tx) => {
      const snap = await tx.get(bookingRef);
      if (!snap.exists()) {
        throw new Error('Booking not found.');
      }
      const booking = toBooking(snap.id, snap.data());
      assertBookingTransition(booking.status, 'COMPLETED');
      tx.update(bookingRef, { status: 'COMPLETED' });
      return { ...booking, status: 'COMPLETED' as BookingStatus };
    });

    const nowIso = new Date().toISOString();
    const sideEffects: Promise<unknown>[] = [];

    if (actorRole !== 'PARENT' && parentUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: parentUserId,
          type: 'BOOKING_COMPLETED',
          title: 'Tutoring Engagement Completed',
          body: 'Your tutoring engagement has been marked completed.',
          referenceId: bookingId,
          createdAt: nowIso,
        }),
      );
    }
    if (actorRole !== 'TUTOR' && tutorUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'BOOKING_COMPLETED',
          title: 'Tutoring Engagement Completed',
          body: 'An active tutoring engagement was marked completed.',
          referenceId: bookingId,
          createdAt: nowIso,
        }),
      );
    }
    if (actorRole === 'ADMIN') {
      sideEffects.push(
        appendAuditLogDoc(
          {
            actorUserId,
            actorRole: 'ADMIN',
            actorName,
            action: 'BOOKING_COMPLETED_BY_ADMIN',
            targetType: 'BOOKING',
            targetId: bookingId,
            summary: `Admin marked engagement ${bookingId} as COMPLETED.`,
          },
          nowIso,
        ),
      );
      sideEffects.push(recalculateAllTutorScoresInFirestore());
    } else if (actorRole === 'TUTOR') {
      sideEffects.push(recomputeSingleTutorScoreByTutorUser(updatedBooking.tutorId, tutorUserId));
    }

    await Promise.all(sideEffects);
    return updatedBooking;
  },

  async scheduleLessons(tutorUserId: string, payload: ScheduleLessonPayload): Promise<Lesson[]> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const bookingRef = doc(db, 'bookings', payload.bookingId);
    const bookingSnap = await getDoc(bookingRef);
    if (!bookingSnap.exists()) {
      throw new Error('Booking not found.');
    }

    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    if (booking.tutorId !== tutorRecord.id) {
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

    const proposedSlots: Array<{ startMs: number; endMs: number }> = [];
    for (let weekIdx = 0; weekIdx < repeatWeeks; weekIdx += 1) {
      proposedSlots.push({
        startMs: baseStartMs + weekIdx * WEEK_MS,
        endMs: baseEndMs + weekIdx * WEEK_MS,
      });
    }

    // Overlap check across all SCHEDULED lessons belonging to this tutor
    const existingScheduledSnap = await getDocs(
      query(
        collection(db, 'lessons'),
        where('tutorUserId', '==', tutorUserId),
        where('status', '==', 'SCHEDULED'),
      ),
    );
    const existingScheduled = existingScheduledSnap.docs.map((d) => toLesson(d.id, d.data()));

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

    const parentUserId = String(bookingRaw.parentUserId ?? '');
    const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;

    const createdLessons: Lesson[] = proposedSlots.map((slot) => ({
      id: generateFirestoreId('les'),
      bookingId: booking.id,
      scheduledStart: new Date(slot.startMs).toISOString(),
      scheduledEnd: new Date(slot.endMs).toISOString(),
      meetingUrl: sanitizedMeetingUrl,
      status: 'SCHEDULED',
    }));

    await runTransaction(db, async (tx) => {
      const freshSnap = await tx.get(bookingRef);
      if (!freshSnap.exists()) {
        throw new Error('Booking not found.');
      }
      const freshBooking = toBooking(freshSnap.id, freshSnap.data());
      if (freshBooking.status === 'ACCEPTED') {
        assertBookingTransition('ACCEPTED', 'ACTIVE');
        tx.update(bookingRef, { status: 'ACTIVE' });
      } else if (freshBooking.status !== 'ACTIVE') {
        throw new Error(
          `Lessons can only be scheduled on ACCEPTED or ACTIVE bookings (current status: ${freshBooking.status}).`,
        );
      }

      for (const lesson of createdLessons) {
        tx.set(
          doc(db, 'lessons', lesson.id),
          stripUndefined({
            ...lesson,
            tutorId: booking.tutorId,
            studentId: booking.studentId,
            parentUserId,
            tutorUserId,
            studentUserId,
          }),
        );
      }
    });

    if (parentUserId) {
      const subjSnap = await getDoc(doc(db, 'subjects', booking.subjectId));
      const subjectName = subjSnap.exists() ? String(subjSnap.data().name ?? 'Tutoring') : 'Tutoring';
      await pushNotificationDoc({
        userId: parentUserId,
        type: 'LESSON_SCHEDULED',
        title: `${createdLessons.length} ${subjectName} Lesson${createdLessons.length > 1 ? 's' : ''} Scheduled`,
        body: `${tutorRecord.tutor.fullName} scheduled ${createdLessons.length} session${createdLessons.length > 1 ? 's' : ''} starting ${formatWindowEat(proposedSlots[0].startMs, proposedSlots[0].endMs)}.`,
        referenceId: createdLessons[0].id,
      });
    }

    return createdLessons;
  },

  async updateLessonMeetingLink(
    lessonId: string,
    tutorUserId: string,
    meetingUrl: string,
  ): Promise<Lesson> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const lessonRef = doc(db, 'lessons', lessonId);
    const lessonSnap = await getDoc(lessonRef);
    if (!lessonSnap.exists()) {
      throw new Error('Lesson not found.');
    }

    const lesson = toLesson(lessonSnap.id, lessonSnap.data());
    const bookingSnap = await getDoc(doc(db, 'bookings', lesson.bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Booking not found.');
    }
    const booking = toBooking(bookingSnap.id, bookingSnap.data());
    if (booking.tutorId !== tutorRecord.id) {
      throw new Error('You do not have permission to update this lesson.');
    }
    if (booking.deliveryMode !== 'ONLINE') {
      throw new Error('Online meeting links are only supported for ONLINE bookings.');
    }
    if (lesson.status !== 'SCHEDULED') {
      throw new Error('Meeting links can only be updated on upcoming SCHEDULED lessons.');
    }

    const cleanUrl = validateHttpUrl(meetingUrl);
    await updateDoc(lessonRef, { meetingUrl: cleanUrl });
    return { ...lesson, meetingUrl: cleanUrl };
  },

  async completeLesson(
    lessonId: string,
    tutorUserId: string,
    payload: CompleteLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    if (!Number.isFinite(payload.tutorPunctualityMins) || payload.tutorPunctualityMins < 0) {
      throw new Error('Punctuality minutes must be 0 or greater.');
    }

    const lessonRef = doc(db, 'lessons', lessonId);
    const initialLessonSnap = await getDoc(lessonRef);
    if (!initialLessonSnap.exists()) {
      throw new Error('Lesson not found.');
    }

    const bookingRef = doc(db, 'bookings', String(initialLessonSnap.data().bookingId ?? ''));
    const nowIso = new Date().toISOString();

    const txResult = await runTransaction(db, async (tx) => {
      const lessonSnap = await tx.get(lessonRef);
      if (!lessonSnap.exists()) {
        throw new Error('Lesson not found.');
      }
      const lesson = toLesson(lessonSnap.id, lessonSnap.data());

      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('Associated booking not found.');
      }
      const bookingRaw = bookingSnap.data();
      const booking = toBooking(bookingSnap.id, bookingRaw);
      if (booking.tutorId !== tutorRecord.id) {
        throw new Error('You do not have permission to complete this lesson.');
      }
      if (lesson.status !== 'SCHEDULED') {
        throw new Error(`Invalid lesson transition from ${lesson.status} to COMPLETED.`);
      }

      const parentUserId = String(bookingRaw.parentUserId ?? '');
      const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;
      const cleanNotes = payload.lessonNotes?.trim() || undefined;

      const updatedLesson: Lesson = {
        ...lesson,
        status: 'COMPLETED',
        actualEnd: nowIso,
        lessonNotes: cleanNotes,
      };

      const attendanceRecord: AttendanceRecord = {
        id: lesson.id,
        lessonId: lesson.id,
        studentPresent: Boolean(payload.studentPresent),
        tutorPunctualityMins: Math.round(payload.tutorPunctualityMins),
        recordedBy: tutorUserId,
        recordedAt: nowIso,
      };

      tx.update(
        lessonRef,
        stripUndefined({
          status: 'COMPLETED',
          actualEnd: nowIso,
          lessonNotes: cleanNotes,
        }),
      );
      tx.set(
        doc(db, 'attendance', lesson.id),
        stripUndefined({
          ...attendanceRecord,
          bookingId: booking.id,
          tutorId: booking.tutorId,
          parentUserId,
          tutorUserId,
          studentUserId,
        }),
      );
      tx.update(bookingRef, {
        completedLessonsCount: booking.completedLessonsCount + 1,
      });

      return {
        lesson: updatedLesson,
        attendance: attendanceRecord,
        booking,
        parentUserId,
      };
    });

    if (txResult.parentUserId) {
      const subjSnap = await getDoc(doc(db, 'subjects', txResult.booking.subjectId));
      const subjectName = subjSnap.exists() ? String(subjSnap.data().name ?? 'Lesson') : 'Lesson';
      await pushNotificationDoc({
        userId: txResult.parentUserId,
        type: 'LESSON_COMPLETED',
        title: `${subjectName} Lesson Completed`,
        body: `${tutorRecord.tutor.fullName} logged completion for this session. Please confirm attendance in Bookings & Lessons.`,
        referenceId: txResult.lesson.id,
        createdAt: nowIso,
      });
    }

    await recomputeSingleTutorScoreByTutorUser(tutorRecord.id, tutorUserId);

    return {
      lesson: txResult.lesson,
      attendance: txResult.attendance,
    };
  },

  async cancelLesson(
    lessonId: string,
    actorUserId: string,
    actorRole: UserRole,
    payload: CancelLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const db = assertFirebaseDb();
    const lessonRef = doc(db, 'lessons', lessonId);
    const initialSnap = await getDoc(lessonRef);
    if (!initialSnap.exists()) {
      throw new Error('Lesson not found.');
    }

    const bookingRef = doc(db, 'bookings', String(initialSnap.data().bookingId ?? ''));
    const bookingSnap = await getDoc(bookingRef);
    if (!bookingSnap.exists()) {
      throw new Error('Associated booking not found.');
    }

    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    await assertActorAuthorizedForBooking(booking, bookingRaw, actorUserId, actorRole);

    const trimmedReason = payload.reason.trim();
    if (trimmedReason.length < 5) {
      throw new Error('Please enter a cancellation reason (at least 5 characters).');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const parentUserId = String(bookingRaw.parentUserId ?? '');
    const tutorUserId = String(bookingRaw.tutorUserId ?? '');
    const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;

    const txResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(lessonRef);
      if (!snap.exists()) {
        throw new Error('Lesson not found.');
      }
      const lesson = toLesson(snap.id, snap.data());
      if (lesson.status !== 'SCHEDULED') {
        throw new Error(`Invalid lesson transition from ${lesson.status} to CANCELLED.`);
      }

      const hoursUntilStart = (new Date(lesson.scheduledStart).getTime() - nowMs) / 3_600_000;
      const isLateCancellation = hoursUntilStart < LATE_CANCEL_THRESHOLD_HOURS;

      const attendanceRecord: AttendanceRecord = {
        id: lesson.id,
        lessonId: lesson.id,
        studentPresent: false,
        tutorPunctualityMins: 0,
        cancellationReason: trimmedReason,
        cancelledByRole: actorRole,
        isLateCancellation,
        recordedBy: actorUserId,
        recordedAt: nowIso,
      };

      tx.update(lessonRef, { status: 'CANCELLED' });
      tx.set(
        doc(db, 'attendance', lesson.id),
        stripUndefined({
          ...attendanceRecord,
          bookingId: booking.id,
          tutorId: booking.tutorId,
          parentUserId,
          tutorUserId,
          studentUserId,
        }),
      );

      return {
        lesson: { ...lesson, status: 'CANCELLED' as Lesson['status'] },
        attendance: attendanceRecord,
        isLateCancellation,
      };
    });

    const lateLabel = txResult.isLateCancellation ? ' (Late cancellation < 24h)' : '';
    const sideEffects: Promise<unknown>[] = [];

    if (actorRole !== 'PARENT' && parentUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: parentUserId,
          type: 'LESSON_CANCELLED',
          title: `Lesson Cancelled${lateLabel}`,
          body: `A scheduled lesson was cancelled by ${actorRole}: ${trimmedReason}`,
          referenceId: lessonId,
          createdAt: nowIso,
        }),
      );
    }
    if (actorRole !== 'TUTOR' && tutorUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'LESSON_CANCELLED',
          title: `Lesson Cancelled${lateLabel}`,
          body: `A scheduled lesson was cancelled by ${actorRole}: ${trimmedReason}`,
          referenceId: lessonId,
          createdAt: nowIso,
        }),
      );
    }

    if (actorRole === 'ADMIN') {
      sideEffects.push(recalculateAllTutorScoresInFirestore());
    } else if (actorRole === 'TUTOR') {
      sideEffects.push(recomputeSingleTutorScoreByTutorUser(booking.tutorId, tutorUserId));
    }

    await Promise.all(sideEffects);
    return {
      lesson: txResult.lesson,
      attendance: txResult.attendance,
    };
  },

  async markLessonNoShow(
    lessonId: string,
    tutorUserId: string,
    note: string,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length < 5) {
      throw new Error('Please provide a brief no-show note (at least 5 characters).');
    }

    const lessonRef = doc(db, 'lessons', lessonId);
    const initialSnap = await getDoc(lessonRef);
    if (!initialSnap.exists()) {
      throw new Error('Lesson not found.');
    }

    const bookingRef = doc(db, 'bookings', String(initialSnap.data().bookingId ?? ''));
    const nowIso = new Date().toISOString();

    const txResult = await runTransaction(db, async (tx) => {
      const lessonSnap = await tx.get(lessonRef);
      if (!lessonSnap.exists()) {
        throw new Error('Lesson not found.');
      }
      const lesson = toLesson(lessonSnap.id, lessonSnap.data());

      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('Associated booking not found.');
      }
      const bookingRaw = bookingSnap.data();
      const booking = toBooking(bookingSnap.id, bookingRaw);
      if (booking.tutorId !== tutorRecord.id) {
        throw new Error('You do not have permission to update this lesson.');
      }
      if (lesson.status !== 'SCHEDULED') {
        throw new Error(`Invalid lesson transition from ${lesson.status} to NO_SHOW.`);
      }

      const parentUserId = String(bookingRaw.parentUserId ?? '');
      const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;

      const attendanceRecord: AttendanceRecord = {
        id: lesson.id,
        lessonId: lesson.id,
        studentPresent: false,
        tutorPunctualityMins: 0,
        cancellationReason: trimmedNote,
        recordedBy: tutorUserId,
        recordedAt: nowIso,
      };

      tx.update(lessonRef, { status: 'NO_SHOW' });
      tx.set(
        doc(db, 'attendance', lesson.id),
        stripUndefined({
          ...attendanceRecord,
          bookingId: booking.id,
          tutorId: booking.tutorId,
          parentUserId,
          tutorUserId,
          studentUserId,
        }),
      );

      return {
        lesson: { ...lesson, status: 'NO_SHOW' as Lesson['status'] },
        attendance: attendanceRecord,
        parentUserId,
      };
    });

    if (txResult.parentUserId) {
      await pushNotificationDoc({
        userId: txResult.parentUserId,
        type: 'LESSON_NO_SHOW',
        title: 'Lesson Marked Student No-Show',
        body: `${tutorRecord.tutor.fullName} marked a scheduled session as No-Show: ${trimmedNote}`,
        referenceId: lessonId,
        createdAt: nowIso,
      });
    }

    return {
      lesson: txResult.lesson,
      attendance: txResult.attendance,
    };
  },

  async confirmLessonByParent(lessonId: string, parentUserId: string): Promise<Lesson> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found.');
    }

    const lessonRef = doc(db, 'lessons', lessonId);
    const lessonSnap = await getDoc(lessonRef);
    if (!lessonSnap.exists()) {
      throw new Error('Lesson not found.');
    }

    const lesson = toLesson(lessonSnap.id, lessonSnap.data());
    const bookingSnap = await getDoc(doc(db, 'bookings', lesson.bookingId));
    if (!bookingSnap.exists() || String(bookingSnap.data().parentId ?? '') !== parent.id) {
      throw new Error('You can only confirm completed lessons for your own children.');
    }
    if (lesson.status !== 'COMPLETED') {
      throw new Error('Only COMPLETED lessons can be confirmed by a parent.');
    }

    const confirmedAt = lesson.parentConfirmedAt ?? new Date().toISOString();
    await updateDoc(lessonRef, { parentConfirmedAt: confirmedAt });
    return { ...lesson, parentConfirmedAt: confirmedAt };
  },
};
