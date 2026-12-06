import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type {
  ISafetyService,
  ResolvedSafetyReport,
  SubmitSafetyReportPayload,
} from '@/services/interfaces/safetyService';
import type { SafetyReport, SafetyReportStatus } from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import {
  appendAuditLogDoc,
  generateFirestoreId,
  getAdminRecipientUserIds,
  pushNotificationDoc,
  stripUndefined,
  toBooking,
  toParentProfile,
  toPublicTutorProfile,
  toSafetyReport,
  toStudentProfile,
  toUser,
} from './firebaseHelpers';

export const firebaseSafetyService: ISafetyService = {
  async submitReport(
    actorUserId: string,
    actorRole: UserRole,
    payload: SubmitSafetyReportPayload,
  ): Promise<SafetyReport> {
    const db = assertFirebaseDb();

    const trimmedDesc = payload.description.trim();
    if (trimmedDesc.length < 15) {
      throw new Error(
        'Please provide a detailed description of at least 15 characters so Administrators can investigate.',
      );
    }

    const bookingSnap = await getDoc(doc(db, 'bookings', payload.bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Referenced booking could not be found.');
    }
    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);

    const parentUserId = String(bookingRaw.parentUserId ?? '');
    const tutorUserId = String(bookingRaw.tutorUserId ?? '');
    const studentUserId = bookingRaw.studentUserId ? String(bookingRaw.studentUserId) : null;

    const authorized =
      actorRole === 'ADMIN' ||
      (actorRole === 'PARENT' && parentUserId === actorUserId) ||
      (actorRole === 'TUTOR' && tutorUserId === actorUserId) ||
      (actorRole === 'STUDENT' && studentUserId === actorUserId);

    if (!authorized) {
      throw new Error('You do not have permission to file a report on this booking.');
    }

    if (payload.lessonId) {
      const lessonSnap = await getDoc(doc(db, 'lessons', payload.lessonId));
      if (!lessonSnap.exists() || String(lessonSnap.data().bookingId ?? '') !== booking.id) {
        throw new Error('Referenced lesson does not belong to this booking.');
      }
    }

    const actorSnap = await getDoc(doc(db, 'users', actorUserId));
    const reporterName = actorSnap.exists()
      ? String(actorSnap.data().fullName ?? actorRole)
      : actorRole;

    const nowIso = new Date().toISOString();
    const reportId = generateFirestoreId('saf');
    const report: SafetyReport = {
      id: reportId,
      bookingId: booking.id,
      lessonId: payload.lessonId,
      reportedByUserId: actorUserId,
      reportedByRole: actorRole,
      category: payload.category,
      severity: payload.severity,
      description: trimmedDesc,
      status: 'OPEN',
      createdAt: nowIso,
    };

    await setDoc(
      doc(db, 'safety_reports', reportId),
      stripUndefined({
        ...report,
        parentUserId,
        tutorUserId,
        studentUserId,
      }),
    );

    const adminIds = await getAdminRecipientUserIds();
    await Promise.all([
      ...adminIds.map((adminId) =>
        pushNotificationDoc({
          userId: adminId,
          type: 'SAFETY_REPORT_FILED',
          title: `[${report.severity}] Child-Safety / Conduct Report`,
          body: `${reporterName} (${actorRole}) filed a ${report.category.replace(/_/g, ' ')} report.`,
          referenceId: report.id,
          createdAt: nowIso,
        }),
      ),
      appendAuditLogDoc(
        {
          actorUserId,
          actorRole,
          actorName: reporterName,
          action: 'SAFETY_REPORT_FILED',
          targetType: 'SAFETY',
          targetId: report.id,
          summary: `[${report.severity}] Filed ${report.category.replace(/_/g, ' ')} safety report on booking ${booking.id}.`,
        },
        nowIso,
      ),
    ]);

    return report;
  },

  async getAllReportsForAdmin(): Promise<ResolvedSafetyReport[]> {
    const db = assertFirebaseDb();
    const statusWeight: Record<SafetyReportStatus, number> = {
      OPEN: 0,
      UNDER_REVIEW: 1,
      RESOLVED: 2,
    };

    const [reportsSnap, usersSnap, bookingsSnap, studentsSnap, tutorsSnap, parentsSnap] =
      await Promise.all([
        getDocs(collection(db, 'safety_reports')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'tutors')),
        getDocs(collection(db, 'parents')),
      ]);

    const userMap = new Map(usersSnap.docs.map((d) => [d.id, toUser(d.id, d.data())]));
    const bookingMap = new Map(bookingsSnap.docs.map((d) => [d.id, toBooking(d.id, d.data())]));
    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const tutorMap = new Map(
      tutorsSnap.docs.map((d) => [d.id, toPublicTutorProfile(d.id, d.data())]),
    );
    const parentMap = new Map(parentsSnap.docs.map((d) => [d.id, toParentProfile(d.id, d.data())]));

    return reportsSnap.docs
      .map((d) => toSafetyReport(d.id, d.data()))
      .sort((a, b) => {
        const diff = statusWeight[a.status] - statusWeight[b.status];
        return diff !== 0 ? diff : b.createdAt.localeCompare(a.createdAt);
      })
      .map((report) => {
        const reporter = userMap.get(report.reportedByUserId);
        const booking = bookingMap.get(report.bookingId);
        const student = booking ? studentMap.get(booking.studentId) : undefined;
        const tutor = booking ? tutorMap.get(booking.tutorId) : undefined;
        const parent = booking ? parentMap.get(booking.parentId) : undefined;

        return {
          report,
          reporterName: reporter?.fullName ?? 'Platform User',
          studentName: student?.fullName ?? 'Student',
          tutorName: tutor?.fullName ?? 'Tutor',
          parentName: parent?.fullName ?? 'Parent',
        };
      });
  },

  async getOpenAlertCountForUser(userId: string, role: UserRole): Promise<number> {
    const db = assertFirebaseDb();
    if (role === 'ADMIN') {
      const snap = await getDocs(collection(db, 'safety_reports'));
      return snap.docs.filter((d) => String(d.data().status ?? '') !== 'RESOLVED').length;
    }

    const roleField =
      role === 'PARENT'
        ? 'parentUserId'
        : role === 'TUTOR'
          ? 'tutorUserId'
          : 'studentUserId';

    const [byReporterSnap, byParticipantSnap] = await Promise.all([
      getDocs(query(collection(db, 'safety_reports'), where('reportedByUserId', '==', userId))),
      getDocs(query(collection(db, 'safety_reports'), where(roleField, '==', userId))),
    ]);

    const openIds = new Set<string>();
    for (const d of [...byReporterSnap.docs, ...byParticipantSnap.docs]) {
      if (String(d.data().status ?? '') !== 'RESOLVED') {
        openIds.add(d.id);
      }
    }
    return openIds.size;
  },

  async updateReportStatus(
    reportId: string,
    adminUserId: string,
    status: SafetyReportStatus,
    resolutionNote?: string,
  ): Promise<SafetyReport> {
    const db = assertFirebaseDb();
    const adminSnap = await getDoc(doc(db, 'users', adminUserId));
    if (!adminSnap.exists() || adminSnap.data().role !== 'ADMIN') {
      throw new Error('Only Platform Administrators can update safety report status.');
    }
    const adminName = String(adminSnap.data().fullName ?? 'Platform Admin');

    const reportRef = doc(db, 'safety_reports', reportId);
    const reportSnap = await getDoc(reportRef);
    if (!reportSnap.exists()) {
      throw new Error('Safety report not found.');
    }

    const report = toSafetyReport(reportSnap.id, reportSnap.data());
    const trimmedNote = resolutionNote?.trim();
    if (status === 'RESOLVED' && (!trimmedNote || trimmedNote.length < 5)) {
      throw new Error(
        'A resolution audit note (at least 5 characters) is required to resolve a safety report.',
      );
    }

    const nowIso = new Date().toISOString();
    const updated: SafetyReport = {
      ...report,
      status,
      adminResolutionNote: trimmedNote || report.adminResolutionNote,
      resolvedBy: status === 'RESOLVED' ? adminUserId : undefined,
      resolvedAt: status === 'RESOLVED' ? nowIso : undefined,
    };

    await updateDoc(reportRef, {
      status,
      ...(trimmedNote ? { adminResolutionNote: trimmedNote } : {}),
      resolvedBy: status === 'RESOLVED' ? adminUserId : null,
      resolvedAt: status === 'RESOLVED' ? nowIso : null,
    });

    await Promise.all([
      pushNotificationDoc({
        userId: report.reportedByUserId,
        type: 'SAFETY_REPORT_UPDATED',
        title: `Safety Report Status: ${status.replace(/_/g, ' ')}`,
        body:
          status === 'RESOLVED'
            ? `An Administrator resolved your safety report: ${trimmedNote}`
            : 'An Administrator is actively reviewing your submitted safety report.',
        referenceId: report.id,
        createdAt: nowIso,
      }),
      appendAuditLogDoc(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          actorName: adminName,
          action: `SAFETY_${status}`,
          targetType: 'SAFETY',
          targetId: report.id,
          summary: `Updated safety report ${report.id} to ${status}${trimmedNote ? `: ${trimmedNote}` : ''}`,
        },
        nowIso,
      ),
    ]);

    return updated;
  },
};
