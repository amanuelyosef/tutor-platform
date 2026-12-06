import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { assertFirebaseDb, firebaseDb } from '@/lib/firebase';
import type {
  IMessagingService,
  MessageThreadSummary,
} from '@/services/interfaces/messagingService';
import type { Booking, BookingStatus, ChatMessage } from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import {
  generateFirestoreId,
  pushNotificationDoc,
  stripUndefined,
  toBooking,
  toChatMessage,
  toStudentProfile,
} from './firebaseHelpers';

const ACTIVE_MESSAGING_STATUSES = new Set<BookingStatus>(['REQUESTED', 'ACCEPTED', 'ACTIVE']);
const STUDENT_VISIBLE_STATUSES = new Set<BookingStatus>(['ACCEPTED', 'ACTIVE']);

function getParticipantFieldForRole(role: UserRole): string | null {
  if (role === 'PARENT') return 'parentUserId';
  if (role === 'TUTOR') return 'tutorUserId';
  if (role === 'STUDENT') return 'studentUserId';
  return null;
}

function assertParticipantAccess(
  booking: Booking,
  bookingRaw: Record<string, unknown>,
  actorUserId: string,
  actorRole: UserRole,
): void {
  if (actorRole === 'PARENT' && String(bookingRaw.parentUserId ?? '') === actorUserId) {
    return;
  }
  if (actorRole === 'TUTOR' && String(bookingRaw.tutorUserId ?? '') === actorUserId) {
    return;
  }
  if (
    actorRole === 'STUDENT' &&
    String(bookingRaw.studentUserId ?? '') === actorUserId &&
    STUDENT_VISIBLE_STATUSES.has(booking.status)
  ) {
    return;
  }

  throw new Error('You do not have permission to access this booking conversation.');
}

/**
 * Real-time `onSnapshot` listener for an active booking message thread in Firebase mode.
 */
export function subscribeToBookingMessages(
  bookingId: string,
  actorUserId: string,
  actorRole: UserRole,
  onMessages: (messages: ChatMessage[]) => void,
): () => void {
  const field = getParticipantFieldForRole(actorRole);
  if (!firebaseDb || !field) {
    return () => undefined;
  }

  const q = query(
    collection(firebaseDb, 'messages'),
    where('bookingId', '==', bookingId),
    where(field, '==', actorUserId),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => toChatMessage(d.id, d.data()))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onMessages(items);
    },
    () => {
      // Ignore transient listener errors on permission or sign-out transitions
    },
  );
}

export const firebaseMessagingService: IMessagingService = {
  async getThreadsForUser(userId: string, role: UserRole): Promise<MessageThreadSummary[]> {
    const db = assertFirebaseDb();
    const field = getParticipantFieldForRole(role);
    if (!field) {
      return [];
    }

    const studentsQuery =
      role === 'PARENT'
        ? query(collection(db, 'students'), where('parentUserId', '==', userId))
        : role === 'TUTOR'
          ? query(collection(db, 'students'), where('assignedTutorUserIds', 'array-contains', userId))
          : query(collection(db, 'students'), where('userId', '==', userId));

    const [bookingsSnap, messagesSnap, studentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where(field, '==', userId))),
      getDocs(query(collection(db, 'messages'), where(field, '==', userId))),
      getDocs(studentsQuery),
    ]);

    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );

    const messagesByBooking = new Map<string, ChatMessage[]>();
    for (const d of messagesSnap.docs) {
      const msg = toChatMessage(d.id, d.data());
      const arr = messagesByBooking.get(msg.bookingId) ?? [];
      arr.push(msg);
      messagesByBooking.set(msg.bookingId, arr);
    }

    const allowedStatuses =
      role === 'STUDENT' ? STUDENT_VISIBLE_STATUSES : ACTIVE_MESSAGING_STATUSES;

    const threads: MessageThreadSummary[] = [];
    for (const d of bookingsSnap.docs) {
      const raw = d.data();
      const booking = toBooking(d.id, raw);
      if (!allowedStatuses.has(booking.status)) continue;

      const student = studentMap.get(booking.studentId);
      const tutorSummary = raw.tutorSummary as Record<string, unknown> | undefined;
      const threadMessages = (messagesByBooking.get(booking.id) ?? [])
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const lastMessage =
        threadMessages.length > 0 ? threadMessages[threadMessages.length - 1] : null;

      threads.push({
        bookingId: booking.id,
        bookingStatus: booking.status,
        studentName: student?.fullName ?? 'Student',
        parentName: String(raw.parentName ?? 'Parent'),
        tutorName: String(tutorSummary?.fullName ?? 'Tutor'),
        subjectId: booking.subjectId,
        isStudentEnabled: Boolean(student?.userId ?? raw.studentUserId),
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
    const db = assertFirebaseDb();
    const bookingSnap = await getDoc(doc(db, 'bookings', bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Booking conversation not found.');
    }

    const raw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, raw);
    assertParticipantAccess(booking, raw, actorUserId, actorRole);

    const field = getParticipantFieldForRole(actorRole);
    const messagesQuery = field
      ? query(
          collection(db, 'messages'),
          where('bookingId', '==', bookingId),
          where(field, '==', actorUserId),
        )
      : query(collection(db, 'messages'), where('bookingId', '==', bookingId));

    const snap = await getDocs(messagesQuery);
    return snap.docs
      .map((d) => toChatMessage(d.id, d.data()))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async sendMessage(
    bookingId: string,
    senderUserId: string,
    senderRole: UserRole,
    body: string,
  ): Promise<ChatMessage> {
    const db = assertFirebaseDb();
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      throw new Error('Please enter a message before sending.');
    }
    if (trimmedBody.length > 1500) {
      throw new Error('Messages must be 1,500 characters or fewer.');
    }

    const bookingSnap = await getDoc(doc(db, 'bookings', bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Referenced booking could not be found.');
    }
    const raw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, raw);

    if (!ACTIVE_MESSAGING_STATUSES.has(booking.status)) {
      throw new Error('Messaging is only enabled on requested or active tutoring bookings.');
    }

    assertParticipantAccess(booking, raw, senderUserId, senderRole);

    const [senderSnap, studentSnap] = await Promise.all([
      getDoc(doc(db, 'users', senderUserId)),
      getDoc(doc(db, 'students', booking.studentId)),
    ]);

    const parentUserId = String(raw.parentUserId ?? '');
    const tutorUserId = String(raw.tutorUserId ?? '');
    const studentUserId = studentSnap.exists() && studentSnap.data().userId
      ? String(studentSnap.data().userId)
      : raw.studentUserId
        ? String(raw.studentUserId)
        : null;

    if (!senderSnap.exists() || !parentUserId || !tutorUserId) {
      throw new Error('Conversation participant records are incomplete.');
    }

    const senderName = String(senderSnap.data().fullName ?? 'Platform User');
    const studentName = studentSnap.exists()
      ? String(studentSnap.data().fullName ?? 'Student')
      : 'Student';
    const parentName = String(raw.parentName ?? 'Parent');
    const tutorSummary = raw.tutorSummary as Record<string, unknown> | undefined;
    const tutorName = String(tutorSummary?.fullName ?? 'Tutor');

    const nowIso = new Date().toISOString();
    const messageId = generateFirestoreId('msg');
    const message: ChatMessage = {
      id: messageId,
      bookingId: booking.id,
      senderUserId,
      senderRole,
      senderName,
      body: trimmedBody,
      // Guideline Sec 6: All K-12 student-accessible threads enforce mandatory Parent CC oversight.
      isParentSupervised: true,
      createdAt: nowIso,
    };

    await setDoc(
      doc(db, 'messages', messageId),
      stripUndefined({
        ...message,
        parentUserId,
        tutorUserId,
        studentUserId,
      }),
    );

    const preview = trimmedBody.length > 90 ? `${trimmedBody.slice(0, 87)}...` : trimmedBody;
    const isStudentEnabled = Boolean(studentUserId);
    const notifs: Promise<unknown>[] = [];

    if (senderRole === 'STUDENT') {
      notifs.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'NEW_MESSAGE',
          title: `New Supervised Message from ${studentName}`,
          body: preview,
          referenceId: booking.id,
          createdAt: nowIso,
        }),
        pushNotificationDoc({
          userId: parentUserId,
          type: 'NEW_MESSAGE',
          title: `Parent CC Alert: ${studentName} messaged ${tutorName}`,
          body: preview,
          referenceId: booking.id,
          createdAt: nowIso,
        }),
      );
    } else if (senderRole === 'TUTOR') {
      notifs.push(
        pushNotificationDoc({
          userId: parentUserId,
          type: 'NEW_MESSAGE',
          title: isStudentEnabled
            ? `Parent CC Alert: ${tutorName} messaged ${studentName}`
            : `New Message from ${tutorName}`,
          body: preview,
          referenceId: booking.id,
          createdAt: nowIso,
        }),
      );
      if (studentUserId) {
        notifs.push(
          pushNotificationDoc({
            userId: studentUserId,
            type: 'NEW_MESSAGE',
            title: `New Message from ${tutorName}`,
            body: preview,
            referenceId: booking.id,
            createdAt: nowIso,
          }),
        );
      }
    } else if (senderRole === 'PARENT') {
      notifs.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'NEW_MESSAGE',
          title: `New Message from ${parentName}`,
          body: preview,
          referenceId: booking.id,
          createdAt: nowIso,
        }),
      );
      if (studentUserId) {
        notifs.push(
          pushNotificationDoc({
            userId: studentUserId,
            type: 'NEW_MESSAGE',
            title: `Parent Note from ${parentName}`,
            body: preview,
            referenceId: booking.id,
            createdAt: nowIso,
          }),
        );
      }
    }

    await Promise.all(notifs);
    return message;
  },
};
