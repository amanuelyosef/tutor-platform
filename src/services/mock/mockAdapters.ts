import type {
  IAuditService,
  IPaymentProvider,
  IVideoRoomProvider,
} from '@/services/interfaces/adapters';
import type { AuditLogEntry, Lesson, ManualPaymentRecord } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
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

export const mockPaymentProvider: IPaymentProvider = {
  mode: 'OFFLINE_MANUAL',

  async getPaymentsForParent(parentUserId: string): Promise<ManualPaymentRecord[]> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      return [];
    }

    return state.manualPayments
      .filter((p) => p.parentId === parent.id)
      .slice()
      .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt))
      .map((p) => ({ ...p }));
  },

  async recordManualConfirmation(
    parentUserId: string,
    bookingId: string,
    amountEtb: number,
    lessonsCovered: number,
    referenceNote: string,
  ): Promise<ManualPaymentRecord> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found.');
    }

    const booking = state.bookings.find((b) => b.id === bookingId && b.parentId === parent.id);
    if (!booking) {
      throw new Error('Booking not found for this parent account.');
    }

    if (!Number.isFinite(amountEtb) || amountEtb <= 0) {
      throw new Error('Payment amount in ETB must be greater than 0.');
    }
    if (!Number.isInteger(lessonsCovered) || lessonsCovered < 1) {
      throw new Error('Lessons covered must be at least 1.');
    }

    const trimmedRef = referenceNote.trim();
    if (trimmedRef.length < 3) {
      throw new Error('Please provide a bank transfer or cash receipt reference (min 3 characters).');
    }

    const nowIso = new Date().toISOString();
    const record: ManualPaymentRecord = {
      id: generateId('pay'),
      bookingId: booking.id,
      parentId: parent.id,
      amountEtb: Math.round(amountEtb),
      lessonsCovered,
      referenceNote: trimmedRef,
      method: 'OFFLINE_MANUAL',
      confirmedAt: nowIso,
    };

    state.manualPayments.push(record);

    const tutor = state.tutors.find((t) => t.id === booking.tutorId);
    const student = state.students.find((s) => s.id === booking.studentId);

    if (tutor) {
      state.notifications.push({
        id: generateId('notif'),
        userId: tutor.userId,
        type: 'MANUAL_PAYMENT_CONFIRMED',
        title: `Offline Payment Logged: ${record.amountEtb.toLocaleString()} ETB`,
        body: `${parent.fullName} recorded manual settlement for ${lessonsCovered} lesson(s) (${student?.fullName ?? 'Student'}) — ${trimmedRef}.`,
        referenceId: record.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      });
    }

    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId: parentUserId,
      actorRole: 'PARENT',
      actorName: parent.fullName,
      action: 'MANUAL_PAYMENT_RECORDED',
      targetType: 'PAYMENT',
      targetId: record.id,
      summary: `${parent.fullName} logged offline payment of ${record.amountEtb.toLocaleString()} ETB (${lessonsCovered} lessons) for ${student?.fullName ?? 'Student'} — ${trimmedRef}`,
      createdAt: nowIso,
    });

    saveMockState(state);
    return { ...record };
  },
};

export const mockVideoRoomProvider: IVideoRoomProvider = {
  mode: 'EXTERNAL_MEETING_URL',

  async attachMeetingLink(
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
      throw new Error('Meeting links can only be attached to upcoming SCHEDULED lessons.');
    }

    lesson.meetingUrl = validateHttpUrl(meetingUrl);
    saveMockState(state);
    return { ...lesson };
  },
};

export const mockAuditService: IAuditService = {
  async getAuditLogsForAdmin(): Promise<AuditLogEntry[]> {
    const state = loadMockState();
    return state.auditLogs
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((entry) => ({ ...entry }));
  },

  async appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry> {
    const state = loadMockState();
    const created: AuditLogEntry = {
      ...entry,
      id: generateId('aud'),
      createdAt: new Date().toISOString(),
    };
    state.auditLogs.push(created);
    saveMockState(state);
    return { ...created };
  },
};
