import type { BookingStatus, ChatMessage } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface MessageThreadSummary {
  bookingId: string;
  bookingStatus: BookingStatus;
  studentName: string;
  parentName: string;
  tutorName: string;
  subjectId: string;
  isStudentEnabled: boolean; // true when student has login -> Parent CC active
  lastMessage: ChatMessage | null;
  messageCount: number;
}

export interface IMessagingService {
  getThreadsForUser(userId: string, role: UserRole): Promise<MessageThreadSummary[]>;
  getMessagesByBooking(bookingId: string, actorUserId: string, actorRole: UserRole): Promise<ChatMessage[]>;
  sendMessage(
    bookingId: string,
    senderUserId: string,
    senderRole: UserRole,
    body: string,
  ): Promise<ChatMessage>;
}
