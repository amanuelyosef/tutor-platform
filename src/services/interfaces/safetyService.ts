import type {
  SafetyReport,
  SafetyReportCategory,
  SafetyReportSeverity,
  SafetyReportStatus,
} from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface SubmitSafetyReportPayload {
  bookingId: string;
  lessonId?: string;
  category: SafetyReportCategory;
  severity: SafetyReportSeverity;
  description: string;
}

export interface ResolvedSafetyReport {
  report: SafetyReport;
  reporterName: string;
  studentName: string;
  tutorName: string;
  parentName: string;
}

export interface ISafetyService {
  submitReport(
    actorUserId: string,
    actorRole: UserRole,
    payload: SubmitSafetyReportPayload,
  ): Promise<SafetyReport>;
  getAllReportsForAdmin(): Promise<ResolvedSafetyReport[]>;
  getOpenAlertCountForUser(userId: string, role: UserRole): Promise<number>;
  updateReportStatus(
    reportId: string,
    adminUserId: string,
    status: SafetyReportStatus,
    resolutionNote?: string,
  ): Promise<SafetyReport>;
}
