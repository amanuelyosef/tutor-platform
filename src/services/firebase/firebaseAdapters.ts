import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type {
  IAuditService,
  IPaymentProvider,
  IVideoRoomProvider,
} from '@/services/interfaces/adapters';
import type { AuditLogEntry, Lesson, ManualPaymentRecord } from '@/types/domain';
import { firebaseBookingService } from './firebaseBookingService';
import {
  appendAuditLogDoc,
  findParentByUserId,
  generateFirestoreId,
  pushNotificationDoc,
  stripUndefined,
  toAuditLogEntry,
  toBooking,
  toManualPaymentRecord,
} from './firebaseHelpers';

export const firebasePaymentProvider: IPaymentProvider = {
  mode: 'OFFLINE_MANUAL',

  async getPaymentsForParent(parentUserId: string): Promise<ManualPaymentRecord[]> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      return [];
    }

    const snap = await getDocs(
      query(collection(db, 'manual_payments'), where('parentUserId', '==', parentUserId)),
    );
    return snap.docs
      .map((d) => toManualPaymentRecord(d.id, d.data()))
      .filter((p) => p.parentId === parent.id)
      .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
  },

  async recordManualConfirmation(
    parentUserId: string,
    bookingId: string,
    amountEtb: number,
    lessonsCovered: number,
    referenceNote: string,
  ): Promise<ManualPaymentRecord> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found.');
    }

    const bookingSnap = await getDoc(doc(db, 'bookings', bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Booking not found for this parent account.');
    }
    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    if (booking.parentId !== parent.id) {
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
      throw new Error(
        'Please provide a bank transfer or cash receipt reference (min 3 characters).',
      );
    }

    const nowIso = new Date().toISOString();
    const paymentId = generateFirestoreId('pay');
    const record: ManualPaymentRecord = {
      id: paymentId,
      bookingId: booking.id,
      parentId: parent.id,
      amountEtb: Math.round(amountEtb),
      lessonsCovered,
      referenceNote: trimmedRef,
      method: 'OFFLINE_MANUAL',
      confirmedAt: nowIso,
    };

    const tutorUserId = String(bookingRaw.tutorUserId ?? '');
    await setDoc(
      doc(db, 'manual_payments', paymentId),
      stripUndefined({
        ...record,
        parentUserId,
        tutorUserId,
      }),
    );

    const studentSnap = await getDoc(doc(db, 'students', booking.studentId));
    const studentName = studentSnap.exists()
      ? String(studentSnap.data().fullName ?? 'Student')
      : 'Student';

    const sideEffects: Promise<unknown>[] = [
      appendAuditLogDoc(
        {
          actorUserId: parentUserId,
          actorRole: 'PARENT',
          actorName: parent.fullName,
          action: 'MANUAL_PAYMENT_RECORDED',
          targetType: 'PAYMENT',
          targetId: record.id,
          summary: `${parent.fullName} logged offline payment of ${record.amountEtb.toLocaleString()} ETB (${lessonsCovered} lessons) for ${studentName} — ${trimmedRef}`,
        },
        nowIso,
      ),
    ];

    if (tutorUserId) {
      sideEffects.push(
        pushNotificationDoc({
          userId: tutorUserId,
          type: 'MANUAL_PAYMENT_CONFIRMED',
          title: `Offline Payment Logged: ${record.amountEtb.toLocaleString()} ETB`,
          body: `${parent.fullName} recorded manual settlement for ${lessonsCovered} lesson(s) (${studentName}) — ${trimmedRef}.`,
          referenceId: record.id,
          createdAt: nowIso,
        }),
      );
    }

    await Promise.all(sideEffects);
    return record;
  },
};

export const firebaseVideoRoomProvider: IVideoRoomProvider = {
  mode: 'EXTERNAL_MEETING_URL',

  async attachMeetingLink(
    lessonId: string,
    tutorUserId: string,
    meetingUrl: string,
  ): Promise<Lesson> {
    return firebaseBookingService.updateLessonMeetingLink(lessonId, tutorUserId, meetingUrl);
  },
};

export const firebaseAuditService: IAuditService = {
  async getAuditLogsForAdmin(): Promise<AuditLogEntry[]> {
    const db = assertFirebaseDb();
    const snap = await getDocs(collection(db, 'audit_logs'));
    return snap.docs
      .map((d) => toAuditLogEntry(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry> {
    return appendAuditLogDoc(entry);
  },
};
