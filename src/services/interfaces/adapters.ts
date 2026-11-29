import type { AuditLogEntry, Lesson, ManualPaymentRecord } from '@/types/domain';

/**
 * PO-04 Payment Provider adapter interface (MVP: OFFLINE_MANUAL; Phase 2: Telebirr / Chapa).
 */
export interface IPaymentProvider {
  readonly mode: 'OFFLINE_MANUAL' | 'TELEBIRR' | 'CHAPA';
  getPaymentsForParent(parentUserId: string): Promise<ManualPaymentRecord[]>;
  recordManualConfirmation(
    parentUserId: string,
    bookingId: string,
    amountEtb: number,
    lessonsCovered: number,
    referenceNote: string,
  ): Promise<ManualPaymentRecord>;
}

/**
 * PO-05 Online Classroom adapter interface (MVP: EXTERNAL_MEETING_URL; Post-MVP: Embedded WebRTC).
 */
export interface IVideoRoomProvider {
  readonly mode: 'EXTERNAL_MEETING_URL' | 'EMBEDDED_WEBRTC';
  attachMeetingLink(lessonId: string, tutorUserId: string, meetingUrl: string): Promise<Lesson>;
}

/**
 * PO-06 Platform Audit Trail service interface.
 */
export interface IAuditService {
  getAuditLogsForAdmin(): Promise<AuditLogEntry[]>;
  appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry>;
}
