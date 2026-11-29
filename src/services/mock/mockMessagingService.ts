import type { MockDatabaseState } from '@/data/seedMockData';
import type {
  IMessagingService,
  MessageThreadSummary,
} from '@/services/interfaces/messagingService';
import type { Booking, BookingStatus, ChatMessage } from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import { loadMockState, saveMockState } from './mockStore';

const ACTIVE_MESSAGING_STATUSES = new Set<BookingStatus>(['REQUESTED', 'ACCEPTED', 'ACTIVE']);
const STUDENT_VISIBLE_STATUSES = new Set<BookingStatus>(['ACCEPTED', 'ACTIVE']);

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function assertParticipantAccess(
  state: MockDatabaseState,
  booking: Booking,
  actorUserId: string,
  actorRole: UserRole,
): void {
  if (actorRole === 'PARENT') {
    const parent = state.parents.find((p) => p.userId === actorUserId);
    if (parent && parent.id === booking.parentId) return;
  } else if (actorRole === 'TUTOR') {
    const tutor = state.tutors.find((t) => t.userId === actorUserId);
    if (tutor && tutor.id === booking.tutorId) return;
  } else if (actorRole === 'STUDENT') {
    const student = state.students.find((s) => s.userId === actorUserId);
    if (student && student.id === booking.studentId && STUDENT_VISIBLE_STATUSES.has(booking.status)) {
      return;
    }
  }

  throw new Error('You do not have permission to access this booking conversation.');
}

function pushMessageNotification(
  state: MockDatabaseState,
  userId: string,
  title: string,
  body: string,
  bookingId: string,
  createdAt: string,
): void {
  state.notifications.push({
    id: generateId('notif'),
    userId,
    type: 'NEW_MESSAGE',
    title,
    body,
    referenceId: bookingId,
    isRead: false,
    channel: 'IN_APP',
    createdAt,
  });
}

export const mockMessagingService: IMessagingService = {
  async getThreadsForUser(userId: string, role: UserRole): Promise<MessageThreadSummary[]> {
    const state = loadMockState();
    const parentMap = new Map(state.parents.map((p) => [p.id, p]));
    const studentMap = new Map(state.students.map((s) => [s.id, s]));
    const tutorMap = new Map(state.tutors.map((t) => [t.id, t]));

    let scopedBookings: Booking[] = [];
    if (role === 'PARENT') {
      const parent = state.parents.find((p) => p.userId === userId);
      if (parent) {
        scopedBookings = state.bookings.filter(
          (b) => b.parentId === parent.id && ACTIVE_MESSAGING_STATUSES.has(b.status),
        );
      }
    } else if (role === 'TUTOR') {
      const tutor = state.tutors.find((t) => t.userId === userId);
      if (tutor) {
        scopedBookings = state.bookings.filter(
          (b) => b.tutorId === tutor.id && ACTIVE_MESSAGING_STATUSES.has(b.status),
        );
      }
    } else if (role === 'STUDENT') {
      const student = state.students.find((s) => s.userId === userId);
      if (student) {
        scopedBookings = state.bookings.filter(
          (b) => b.studentId === student.id && STUDENT_VISIBLE_STATUSES.has(b.status),
        );
      }
    }

    const threads: MessageThreadSummary[] = [];

    for (const booking of scopedBookings) {
      const parent = parentMap.get(booking.parentId);
      const student = studentMap.get(booking.studentId);
      const tutor = tutorMap.get(booking.tutorId);
      if (!parent || !student || !tutor) continue;

      const threadMessages = state.messages
        .filter((m) => m.bookingId === booking.id)
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      const lastMessage =
        threadMessages.length > 0 ? { ...threadMessages[threadMessages.length - 1] } : null;

      threads.push({
        bookingId: booking.id,
        bookingStatus: booking.status,
        studentName: student.fullName,
        parentName: parent.fullName,
        tutorName: tutor.fullName,
        subjectId: booking.subjectId,
        isStudentEnabled: Boolean(student.userId),
        lastMessage,
        messageCount: threadMessages.length,
      });
    }

    return threads.sort((a, b) => {
      const aTime = a.lastMessage?.createdAt ?? '';
      const bTime = b.lastMessage?.createdAt ?? '';
      if (aTime !== bTime) {
        return bTime.localeCompare(aTime);
      }
      return b.messageCount - a.messageCount;
    });
  },

  async getMessagesByBooking(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
  ): Promise<ChatMessage[]> {
    const state = loadMockState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Booking conversation not found.');
    }

    assertParticipantAccess(state, booking, actorUserId, actorRole);

    return state.messages
      .filter((m) => m.bookingId === bookingId)
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => ({ ...m }));
  },

  async sendMessage(
    bookingId: string,
    senderUserId: string,
    senderRole: UserRole,
    body: string,
  ): Promise<ChatMessage> {
    const state = loadMockState();
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      throw new Error('Please enter a message before sending.');
    }
    if (trimmedBody.length > 1500) {
      throw new Error('Messages must be 1,500 characters or fewer.');
    }

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new Error('Referenced booking could not be found.');
    }

    if (!ACTIVE_MESSAGING_STATUSES.has(booking.status)) {
      throw new Error('Messaging is only enabled on requested or active tutoring bookings.');
    }

    assertParticipantAccess(state, booking, senderUserId, senderRole);

    const senderUser = state.users.find((u) => u.id === senderUserId);
    const parent = state.parents.find((p) => p.id === booking.parentId);
    const student = state.students.find((s) => s.id === booking.studentId);
    const tutor = state.tutors.find((t) => t.id === booking.tutorId);

    if (!senderUser || !parent || !student || !tutor) {
      throw new Error('Conversation participant records are incomplete.');
    }

    const nowIso = new Date().toISOString();
    const message: ChatMessage = {
      id: generateId('msg'),
      bookingId: booking.id,
      senderUserId,
      senderRole,
      senderName: senderUser.fullName,
      body: trimmedBody,
      // Guideline Sec 6: All K-12 student-accessible threads enforce mandatory Parent CC oversight.
      isParentSupervised: true,
      createdAt: nowIso,
    };

    state.messages.push(message);

    const preview = trimmedBody.length > 90 ? `${trimmedBody.slice(0, 87)}...` : trimmedBody;
    const isStudentEnabled = Boolean(student.userId);

    if (senderRole === 'STUDENT') {
      // Tutor receives message AND Supervising Parent receives mandatory Parent-CC alert.
      pushMessageNotification(
        state,
        tutor.userId,
        `New Supervised Message from ${student.fullName}`,
        preview,
        booking.id,
        nowIso,
      );
      pushMessageNotification(
        state,
        parent.userId,
        `Parent CC Alert: ${student.fullName} messaged ${tutor.fullName}`,
        preview,
        booking.id,
        nowIso,
      );
    } else if (senderRole === 'TUTOR') {
      // Supervising Parent always receives message; Student also notified when student account is enabled.
      pushMessageNotification(
        state,
        parent.userId,
        isStudentEnabled
          ? `Parent CC Alert: ${tutor.fullName} messaged ${student.fullName}`
          : `New Message from ${tutor.fullName}`,
        preview,
        booking.id,
        nowIso,
      );
      if (student.userId) {
        pushMessageNotification(
          state,
          student.userId,
          `New Message from ${tutor.fullName}`,
          preview,
          booking.id,
          nowIso,
        );
      }
    } else if (senderRole === 'PARENT') {
      pushMessageNotification(
        state,
        tutor.userId,
        `New Message from ${parent.fullName}`,
        preview,
        booking.id,
        nowIso,
      );
      if (student.userId) {
        pushMessageNotification(
          state,
          student.userId,
          `Parent Note from ${parent.fullName}`,
          preview,
          booking.id,
          nowIso,
        );
      }
    }

    saveMockState(state);
    return { ...message };
  },
};
