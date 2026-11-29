import type { MockDatabaseState } from '@/data/seedMockData';
import { recalculateAllTutorScoresSync } from '@/lib/rankingEngine';
import type {
  IProgressService,
  ResolvedProgressReport,
  StudentAnalyticsSummary,
  SubmitProgressReportPayload,
} from '@/services/interfaces/progressService';
import type { AppNotification, Booking, ProgressReport } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function isValidScale1To5(val: number): boolean {
  return Number.isInteger(val) && val >= 1 && val <= 5;
}

function resolveReportItem(
  state: MockDatabaseState,
  report: ProgressReport,
): ResolvedProgressReport | null {
  const booking = state.bookings.find((b) => b.id === report.bookingId);
  const student = state.students.find((s) => s.id === report.studentId);
  const tutor = state.tutors.find((t) => t.id === report.tutorId);
  if (!booking || !student || !tutor) {
    return null;
  }

  return {
    report: {
      ...report,
      behavioralNotes: { ...report.behavioralNotes },
    },
    studentName: student.fullName,
    tutorName: tutor.fullName,
    subjectId: booking.subjectId,
    curriculumId: booking.curriculumId,
    gradeId: booking.gradeId,
  };
}

function buildStudentAnalyticsSummary(
  state: MockDatabaseState,
  studentId: string,
): StudentAnalyticsSummary {
  const studentReports = state.progressReports
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.createdAt.localeCompare(b.createdAt))
    .map((r) => resolveReportItem(state, r))
    .filter((item): item is ResolvedProgressReport => item !== null);

  const baselineReport =
    studentReports.find((item) => item.report.isBaseline) ?? studentReports[0] ?? null;
  const latestReport = studentReports[studentReports.length - 1] ?? null;

  const latestMastery = latestReport ? latestReport.report.masteryScore : null;
  const baselineMastery = baselineReport ? baselineReport.report.masteryScore : null;
  const masteryDelta =
    latestMastery !== null && baselineMastery !== null ? latestMastery - baselineMastery : null;

  const reportsWithAssessment = studentReports.filter(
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

  const studentBookingIds = new Set(
    state.bookings.filter((b) => b.studentId === studentId).map((b) => b.id),
  );
  const attendanceCounts = {
    completed: 0,
    scheduled: 0,
    cancelled: 0,
    noShow: 0,
  };
  for (const lesson of state.lessons) {
    if (!studentBookingIds.has(lesson.bookingId)) continue;
    if (lesson.status === 'COMPLETED') attendanceCounts.completed += 1;
    else if (lesson.status === 'SCHEDULED') attendanceCounts.scheduled += 1;
    else if (lesson.status === 'CANCELLED') attendanceCounts.cancelled += 1;
    else if (lesson.status === 'NO_SHOW') attendanceCounts.noShow += 1;
  }

  return {
    studentId,
    totalReports: studentReports.length,
    latestMastery,
    baselineMastery,
    masteryDelta,
    latestAssessment: latestWithAssessment?.report.assessmentPercent ?? null,
    baselineAssessment: baselineWithAssessment?.report.assessmentPercent ?? null,
    attendanceCounts,
    reports: studentReports,
  };
}

export const mockProgressService: IProgressService = {
  async getAssignedBookingsForTutorReporting(
    tutorUserId: string,
  ): Promise<Array<{ booking: Booking; studentName: string; existingReportsCount: number }>> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return [];
    }

    const studentMap = new Map(state.students.map((s) => [s.id, s]));

    return state.bookings
      .filter(
        (b) => b.tutorId === tutor.id && (b.status === 'ACTIVE' || b.status === 'COMPLETED'),
      )
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'ACTIVE' ? -1 : 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((booking) => ({
        booking: { ...booking },
        studentName: studentMap.get(booking.studentId)?.fullName ?? 'Assigned Student',
        existingReportsCount: state.progressReports.filter((r) => r.bookingId === booking.id).length,
      }));
  },

  async getReportsByTutor(tutorUserId: string): Promise<ResolvedProgressReport[]> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return [];
    }

    return state.progressReports
      .filter((r) => r.tutorId === tutor.id)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.createdAt.localeCompare(a.createdAt))
      .map((r) => resolveReportItem(state, r))
      .filter((item): item is ResolvedProgressReport => item !== null);
  },

  async getStudentAnalyticsForParent(
    parentUserId: string,
    studentId: string,
  ): Promise<StudentAnalyticsSummary> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const student = state.students.find((s) => s.id === studentId && s.parentId === parent.id);
    if (!student) {
      throw new Error('You do not have permission to view analytics for this student.');
    }

    return buildStudentAnalyticsSummary(state, student.id);
  },

  async getStudentAnalyticsForStudent(studentUserId: string): Promise<StudentAnalyticsSummary | null> {
    const state = loadMockState();
    const student = state.students.find((s) => s.userId === studentUserId);
    if (!student) {
      return null;
    }

    return buildStudentAnalyticsSummary(state, student.id);
  },

  async submitReport(
    tutorUserId: string,
    payload: SubmitProgressReportPayload,
  ): Promise<ProgressReport> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      throw new Error('Tutor profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === payload.bookingId);
    if (!booking) {
      throw new Error('Selected tutoring booking could not be found.');
    }
    if (booking.tutorId !== tutor.id) {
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

    const existingForBooking = state.progressReports.filter((r) => r.bookingId === booking.id);
    const isBaseline = existingForBooking.length === 0;
    const nowIso = new Date().toISOString();

    const report: ProgressReport = {
      id: generateId('prg'),
      bookingId: booking.id,
      studentId: booking.studentId,
      tutorId: tutor.id,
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

    state.progressReports.push(report);

    const parent = state.parents.find((p) => p.id === booking.parentId);
    const student = state.students.find((s) => s.id === booking.studentId);
    const subjectName = state.subjects.find((s) => s.id === booking.subjectId)?.name ?? 'Tutoring';
    if (parent) {
      const notif: AppNotification = {
        id: generateId('notif'),
        userId: parent.userId,
        type: 'NEW_PROGRESS_REPORT',
        title: `New ${isBaseline ? 'Baseline ' : ''}Progress Report — ${student?.fullName ?? 'Student'}`,
        body: `${tutor.fullName} submitted a ${subjectName} progress report (Mastery ${report.masteryScore}/5).`,
        referenceId: report.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      };
      state.notifications.push(notif);
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);

    return {
      ...report,
      behavioralNotes: { ...report.behavioralNotes },
    };
  },
};
