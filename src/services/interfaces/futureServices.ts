import type {
  AppNotification,
  Lesson,
  ParentFeedback,
  ProgressReport,
  TutorScore,
} from '@/types/domain';

/**
 * Phase 4 interface stub: Structured progress reports, verified reviews, and anti-gaming ranking (FR-027 to FR-045).
 */
export interface IProgressService {
  getReportsByStudent(studentId: string): Promise<ProgressReport[]>;
  submitReport(report: Omit<ProgressReport, 'id' | 'createdAt'>): Promise<ProgressReport>;
}

export interface IFeedbackService {
  canSubmitFeedback(bookingId: string, parentId: string): Promise<boolean>;
  submitFeedback(feedback: Omit<ParentFeedback, 'id' | 'createdAt' | 'updatedAt'>): Promise<ParentFeedback>;
}

export interface IRankingService {
  getTutorScores(): Promise<TutorScore[]>;
  recalculateTutorScore(tutorId: string): Promise<TutorScore>;
}

/**
 * Phase 5 & PO-04/PO-05 adapter stubs: Notifications, Offline Payment, and External Video Links.
 */
export interface INotificationService {
  getNotifications(userId: string): Promise<AppNotification[]>;
  markAsRead(notificationId: string): Promise<void>;
}

export interface IPaymentProvider {
  readonly mode: 'OFFLINE_MANUAL' | 'TELEBIRR' | 'CHAPA';
  recordManualConfirmation(bookingId: string, referenceNote: string): Promise<{ confirmedAt: string }>;
}

export interface IVideoRoomProvider {
  readonly mode: 'EXTERNAL_MEETING_URL' | 'EMBEDDED_WEBRTC';
  attachMeetingLink(lessonId: string, meetingUrl: string): Promise<Lesson>;
}
