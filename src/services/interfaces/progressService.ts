import type { ProgressReport } from '@/types/domain';

export const NON_CLINICAL_OBSERVATION_DISCLAIMER =
  'Educational Observations Only (FR-032): These indicators capture classroom participation, motivation, confidence, and engagement during tutoring sessions. They are not psychological, behavioral, or medical diagnoses.';

export interface SubmitProgressReportPayload {
  bookingId: string;
  periodStart: string;
  periodEnd: string;
  topicsCovered: string;
  masteryScore: number; // 1..5
  assessmentPercent?: number; // 0..100
  areasOfImprovement: string;
  attentionAreas: string;
  recommendations: string;
  behavioralNotes: {
    participation: number; // 1..5
    motivation: number; // 1..5
    confidence: number; // 1..5
    engagement: number; // 1..5
    comment?: string;
  };
}

export interface ResolvedProgressReport {
  report: ProgressReport;
  studentName: string;
  tutorName: string;
  subjectId: string;
  curriculumId: string;
  gradeId: string;
}

export interface StudentAnalyticsSummary {
  studentId: string;
  totalReports: number;
  latestMastery: number | null;
  baselineMastery: number | null;
  masteryDelta: number | null;
  latestAssessment: number | null;
  baselineAssessment: number | null;
  attendanceCounts: {
    completed: number;
    scheduled: number;
    cancelled: number;
    noShow: number;
  };
  reports: ResolvedProgressReport[];
}

export interface IProgressService {
  getAssignedBookingsForTutorReporting(tutorUserId: string): Promise<
    Array<{
      booking: import('@/types/domain').Booking;
      studentName: string;
      existingReportsCount: number;
    }>
  >;
  getReportsByTutor(tutorUserId: string): Promise<ResolvedProgressReport[]>;
  getStudentAnalyticsForParent(
    parentUserId: string,
    studentId: string,
  ): Promise<StudentAnalyticsSummary>;
  getStudentAnalyticsForStudent(studentUserId: string): Promise<StudentAnalyticsSummary | null>;
  submitReport(tutorUserId: string, payload: SubmitProgressReportPayload): Promise<ProgressReport>;
}
