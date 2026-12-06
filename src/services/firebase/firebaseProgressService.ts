import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type {
  IProgressService,
  ResolvedProgressReport,
  StudentAnalyticsSummary,
  SubmitProgressReportPayload,
} from '@/services/interfaces/progressService';
import type { Booking, Lesson, ProgressReport } from '@/types/domain';
import {
  findParentByUserId,
  findStudentByUserId,
  findTutorRecordByUserId,
  generateFirestoreId,
  recomputeSingleTutorScoreByTutorUser,
  pushNotificationDoc,
  stripUndefined,
  toBooking,
  toLesson,
  toProgressReport,
  toStudentProfile,
} from './firebaseHelpers';

function isValidScale1To5(val: number): boolean {
  return Number.isInteger(val) && val >= 1 && val <= 5;
}

function buildStudentAnalyticsFromDocs(params: {
  studentId: string;
  studentName: string;
  reports: ProgressReport[];
  bookingsById: Map<string, Booking>;
  tutorNamesByBookingId: Map<string, string>;
  lessons: Lesson[];
}): StudentAnalyticsSummary {
  const sortedReports = params.reports
    .slice()
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.createdAt.localeCompare(b.createdAt));

  const resolvedReports: ResolvedProgressReport[] = [];
  for (const report of sortedReports) {
    const booking = params.bookingsById.get(report.bookingId);
    if (!booking) continue;
    resolvedReports.push({
      report,
      studentName: params.studentName,
      tutorName: params.tutorNamesByBookingId.get(booking.id) ?? 'Assigned Tutor',
      subjectId: booking.subjectId,
      curriculumId: booking.curriculumId,
      gradeId: booking.gradeId,
    });
  }

  const baselineReport =
    resolvedReports.find((item) => item.report.isBaseline) ?? resolvedReports[0] ?? null;
  const latestReport = resolvedReports[resolvedReports.length - 1] ?? null;

  const latestMastery = latestReport ? latestReport.report.masteryScore : null;
  const baselineMastery = baselineReport ? baselineReport.report.masteryScore : null;
  const masteryDelta =
    latestMastery !== null && baselineMastery !== null ? latestMastery - baselineMastery : null;

  const reportsWithAssessment = resolvedReports.filter(
    (item) => typeof item.report.assessmentPercent === 'number',
  );
  const baselineWithAssessment =
    (baselineReport && typeof baselineReport.report.assessmentPercent === 'number'
      ? baselineReport
      : reportsWithAssessment[0]) ?? null;
  const latestWithAssessment =
    (latestReport && typeof latestReport.report.assessmentPercent === 'number'
      ? latestReport
      : reportsWithAssessment[reportsWithAssessment.length - 1]) ?? null;

  const attendanceCounts = {
    completed: 0,
    scheduled: 0,
    cancelled: 0,
    noShow: 0,
  };
  for (const lesson of params.lessons) {
    if (!params.bookingsById.has(lesson.bookingId)) continue;
    if (lesson.status === 'COMPLETED') attendanceCounts.completed += 1;
    else if (lesson.status === 'SCHEDULED') attendanceCounts.scheduled += 1;
    else if (lesson.status === 'CANCELLED') attendanceCounts.cancelled += 1;
    else if (lesson.status === 'NO_SHOW') attendanceCounts.noShow += 1;
  }

  return {
    studentId: params.studentId,
    totalReports: resolvedReports.length,
    latestMastery,
    baselineMastery,
    masteryDelta,
    latestAssessment: latestWithAssessment?.report.assessmentPercent ?? null,
    baselineAssessment: baselineWithAssessment?.report.assessmentPercent ?? null,
    attendanceCounts,
    reports: resolvedReports,
  };
}

export const firebaseProgressService: IProgressService = {
  async getAssignedBookingsForTutorReporting(
    tutorUserId: string,
  ): Promise<Array<{ booking: Booking; studentName: string; existingReportsCount: number }>> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      return [];
    }

    const [bookingsSnap, studentsSnap, reportsSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('tutorUserId', '==', tutorUserId))),
      getDocs(
        query(
          collection(db, 'students'),
          where('assignedTutorUserIds', 'array-contains', tutorUserId),
        ),
      ),
      getDocs(query(collection(db, 'progress_reports'), where('tutorUserId', '==', tutorUserId))),
    ]);

    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const reportCountByBooking = new Map<string, number>();
    for (const d of reportsSnap.docs) {
      const bId = String(d.data().bookingId ?? '');
      reportCountByBooking.set(bId, (reportCountByBooking.get(bId) ?? 0) + 1);
    }

    return bookingsSnap.docs
      .map((d) => toBooking(d.id, d.data()))
      .filter(
        (b) => b.tutorId === tutorRecord.id && (b.status === 'ACTIVE' || b.status === 'COMPLETED'),
      )
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'ACTIVE' ? -1 : 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((booking) => ({
        booking,
        studentName: studentMap.get(booking.studentId)?.fullName ?? 'Assigned Student',
        existingReportsCount: reportCountByBooking.get(booking.id) ?? 0,
      }));
  },

  async getReportsByTutor(tutorUserId: string): Promise<ResolvedProgressReport[]> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      return [];
    }

    const [reportsSnap, bookingsSnap, studentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'progress_reports'), where('tutorUserId', '==', tutorUserId))),
      getDocs(query(collection(db, 'bookings'), where('tutorUserId', '==', tutorUserId))),
      getDocs(
        query(
          collection(db, 'students'),
          where('assignedTutorUserIds', 'array-contains', tutorUserId),
        ),
      ),
    ]);

    const bookingMap = new Map(bookingsSnap.docs.map((d) => [d.id, toBooking(d.id, d.data())]));
    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );

    return reportsSnap.docs
      .map((d) => toProgressReport(d.id, d.data()))
      .filter((r) => r.tutorId === tutorRecord.id)
      .sort(
        (a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.createdAt.localeCompare(a.createdAt),
      )
      .map((report): ResolvedProgressReport | null => {
        const booking = bookingMap.get(report.bookingId);
        const student = studentMap.get(report.studentId);
        if (!booking || !student) return null;
        return {
          report,
          studentName: student.fullName,
          tutorName: tutorRecord.tutor.fullName,
          subjectId: booking.subjectId,
          curriculumId: booking.curriculumId,
          gradeId: booking.gradeId,
        };
      })
      .filter((item): item is ResolvedProgressReport => item !== null);
  },

  async getStudentAnalyticsForParent(
    parentUserId: string,
    studentId: string,
  ): Promise<StudentAnalyticsSummary> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const studentSnap = await getDoc(doc(db, 'students', studentId));
    if (!studentSnap.exists() || String(studentSnap.data().parentId ?? '') !== parent.id) {
      throw new Error('You do not have permission to view analytics for this student.');
    }
    const student = toStudentProfile(studentSnap.id, studentSnap.data());

    const [reportsSnap, bookingsSnap, lessonsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'progress_reports'),
          where('parentUserId', '==', parentUserId),
          where('studentId', '==', studentId),
        ),
      ),
      getDocs(query(collection(db, 'bookings'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'lessons'), where('parentUserId', '==', parentUserId))),
    ]);

    const bookingsById = new Map<string, Booking>();
    const tutorNamesByBookingId = new Map<string, string>();
    for (const d of bookingsSnap.docs) {
      const b = toBooking(d.id, d.data());
      if (b.studentId === studentId) {
        bookingsById.set(b.id, b);
        const tutorSummary = d.data().tutorSummary as Record<string, unknown> | undefined;
        tutorNamesByBookingId.set(b.id, String(tutorSummary?.fullName ?? 'Assigned Tutor'));
      }
    }

    return buildStudentAnalyticsFromDocs({
      studentId,
      studentName: student.fullName,
      reports: reportsSnap.docs.map((d) => toProgressReport(d.id, d.data())),
      bookingsById,
      tutorNamesByBookingId,
      lessons: lessonsSnap.docs.map((d) => toLesson(d.id, d.data())),
    });
  },

  async getStudentAnalyticsForStudent(studentUserId: string): Promise<StudentAnalyticsSummary | null> {
    const db = assertFirebaseDb();
    const found = await findStudentByUserId(studentUserId);
    if (!found) {
      return null;
    }

    const [reportsSnap, bookingsSnap, lessonsSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'progress_reports'), where('studentUserId', '==', studentUserId)),
      ),
      getDocs(query(collection(db, 'bookings'), where('studentUserId', '==', studentUserId))),
      getDocs(query(collection(db, 'lessons'), where('studentUserId', '==', studentUserId))),
    ]);

    const bookingsById = new Map<string, Booking>();
    const tutorNamesByBookingId = new Map<string, string>();
    for (const d of bookingsSnap.docs) {
      const b = toBooking(d.id, d.data());
      if (b.studentId === found.student.id) {
        bookingsById.set(b.id, b);
        const tutorSummary = d.data().tutorSummary as Record<string, unknown> | undefined;
        tutorNamesByBookingId.set(b.id, String(tutorSummary?.fullName ?? 'Assigned Tutor'));
      }
    }

    return buildStudentAnalyticsFromDocs({
      studentId: found.student.id,
      studentName: found.student.fullName,
      reports: reportsSnap.docs.map((d) => toProgressReport(d.id, d.data())),
      bookingsById,
      tutorNamesByBookingId,
      lessons: lessonsSnap.docs.map((d) => toLesson(d.id, d.data())),
    });
  },

  async submitReport(
    tutorUserId: string,
    payload: SubmitProgressReportPayload,
  ): Promise<ProgressReport> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const bookingSnap = await getDoc(doc(db, 'bookings', payload.bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Selected tutoring booking could not be found.');
    }
    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    if (booking.tutorId !== tutorRecord.id) {
      throw new Error('You can only submit progress reports for your own assigned students.');
    }
    if (booking.status !== 'ACTIVE' && booking.status !== 'COMPLETED') {
      throw new Error(
        `Progress reports can only be submitted for ACTIVE or COMPLETED engagements (current: ${booking.status}).`,
      );
    }

    const periodStart = payload.periodStart.trim();
    const periodEnd = payload.periodEnd.trim();
    if (!periodStart || !periodEnd) {
      throw new Error('Please specify both period start and period end dates.');
    }
    if (periodStart > periodEnd) {
      throw new Error('Reporting period start date cannot be later than period end date.');
    }

    const topicsCovered = payload.topicsCovered.trim();
    const areasOfImprovement = payload.areasOfImprovement.trim();
    const attentionAreas = payload.attentionAreas.trim();
    const recommendations = payload.recommendations.trim();

    if (topicsCovered.length < 3) {
      throw new Error('Please describe the topics covered during this period.');
    }
    if (!isValidScale1To5(payload.masteryScore)) {
      throw new Error('Mastery score must be an integer between 1 and 5.');
    }
    if (
      payload.assessmentPercent !== undefined &&
      (!Number.isFinite(payload.assessmentPercent) ||
        payload.assessmentPercent < 0 ||
        payload.assessmentPercent > 100)
    ) {
      throw new Error('Assessment percentage must be between 0 and 100.');
    }
    if (recommendations.length < 3) {
      throw new Error('Please provide structured tutor recommendations for the next study period.');
    }

    const { participation, motivation, confidence, engagement, comment } = payload.behavioralNotes;
    if (
      !isValidScale1To5(participation) ||
      !isValidScale1To5(motivation) ||
      !isValidScale1To5(confidence) ||
      !isValidScale1To5(engagement)
    ) {
      throw new Error(
        'All four classroom engagement indicators (participation, motivation, confidence, engagement) must be scored from 1 to 5.',
      );
    }

    const existingSnap = await getDocs(
      query(
        collection(db, 'progress_reports'),
        where('tutorUserId', '==', tutorUserId),
        where('bookingId', '==', booking.id),
      ),
    );
    const isBaseline = existingSnap.empty;
    const nowIso = new Date().toISOString();
    const reportId = generateFirestoreId('prg');

    const report: ProgressReport = {
      id: reportId,
      bookingId: booking.id,
      studentId: booking.studentId,
      tutorId: tutorRecord.id,
      periodStart,
      periodEnd,
      topicsCovered,
      masteryScore: payload.masteryScore,
      assessmentPercent:
        payload.assessmentPercent !== undefined
          ? Math.round(payload.assessmentPercent)
          : undefined,
      isBaseline,
      areasOfImprovement: areasOfImprovement || 'Steady conceptual reinforcement in progress.',
      attentionAreas: attentionAreas || 'Continue structured practice on recent exercises.',
      recommendations,
      behavioralNotes: {
        participation,
        motivation,
        confidence,
        engagement,
        comment: comment?.trim() || undefined,
      },
      createdAt: nowIso,
    };

    const parentUserId = String(bookingRaw.parentUserId ?? '');
    const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;

    await setDoc(
      doc(db, 'progress_reports', reportId),
      stripUndefined({
        ...report,
        parentUserId,
        tutorUserId,
        studentUserId,
      }),
    );

    const [studentSnap, subjectSnap] = await Promise.all([
      getDoc(doc(db, 'students', booking.studentId)),
      getDoc(doc(db, 'subjects', booking.subjectId)),
    ]);
    const studentName = studentSnap.exists() ? String(studentSnap.data().fullName ?? 'Student') : 'Student';
    const subjectName = subjectSnap.exists() ? String(subjectSnap.data().name ?? 'Tutoring') : 'Tutoring';

    if (parentUserId) {
      await pushNotificationDoc({
        userId: parentUserId,
        type: 'NEW_PROGRESS_REPORT',
        title: `New ${isBaseline ? 'Baseline ' : ''}Progress Report — ${studentName}`,
        body: `${tutorRecord.tutor.fullName} submitted a ${subjectName} progress report (Mastery ${report.masteryScore}/5).`,
        referenceId: report.id,
        createdAt: nowIso,
      });
    }

    await recomputeSingleTutorScoreByTutorUser(tutorRecord.id, tutorUserId);
    return report;
  },
};
