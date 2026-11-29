import type { MockDatabaseState } from '@/data/seedMockData';
import type {
  ISafetyService,
  ResolvedSafetyReport,
  SubmitSafetyReportPayload,
} from '@/services/interfaces/safetyService';
import type { AppNotification, Booking, SafetyReport, SafetyReportStatus } from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function assertActorCanReportBooking(
  state: MockDatabaseState,
  booking: Booking,
  actorUserId: string,
  actorRole: UserRole,
): void {
  if (actorRole === 'ADMIN') return;

  if (actorRole === 'PARENT') {
    const parent = state.parents.find((p) => p.userId === actorUserId);
    if (parent && parent.id === booking.parentId) return;
  } else if (actorRole === 'TUTOR') {
    const tutor = state.tutors.find((t) => t.userId === actorUserId);
    if (tutor && tutor.id === booking.tutorId) return;
  } else if (actorRole === 'STUDENT') {
    const student = state.students.find((s) => s.userId === actorUserId);
    if (student && student.id === booking.studentId) return;
  }

  throw new Error('You do not have permission to file a report on this booking.');
}

function bookingBelongsToUser(
  state: MockDatabaseState,
  bookingId: string,
  userId: string,
  role: UserRole,
): boolean {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return false;

  if (role === 'PARENT') {
    const parent = state.parents.find((p) => p.userId === userId);
    return Boolean(parent && parent.id === booking.parentId);
  }
  if (role === 'TUTOR') {
    const tutor = state.tutors.find((t) => t.userId === userId);
    return Boolean(tutor && tutor.id === booking.tutorId);
  }
  if (role === 'STUDENT') {
    const student = state.students.find((s) => s.userId === userId);
    return Boolean(student && student.id === booking.studentId);
  }
  return false;
}

export const mockSafetyService: ISafetyService = {
  async submitReport(
    actorUserId: string,
    actorRole: UserRole,
    payload: SubmitSafetyReportPayload,
  ): Promise<SafetyReport> {
    const state = loadMockState();

    const trimmedDesc = payload.description.trim();
    if (trimmedDesc.length < 15) {
      throw new Error(
        'Please provide a detailed description of at least 15 characters so Administrators can investigate.',
      );
    }

    const booking = state.bookings.find((b) => b.id === payload.bookingId);
    if (!booking) {
      throw new Error('Referenced booking could not be found.');
    }

    assertActorCanReportBooking(state, booking, actorUserId, actorRole);

    if (payload.lessonId) {
      const lesson = state.lessons.find(
        (l) => l.id === payload.lessonId && l.bookingId === booking.id,
      );
      if (!lesson) {
        throw new Error('Referenced lesson does not belong to this booking.');
      }
    }

    const nowIso = new Date().toISOString();
    const report: SafetyReport = {
      id: generateId('saf'),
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

    state.safetyReports.push(report);

    const reporter = state.users.find((u) => u.id === actorUserId);
    const adminUsers = state.users.filter((u) => u.role === 'ADMIN');
    for (const admin of adminUsers) {
      const notif: AppNotification = {
        id: generateId('notif'),
        userId: admin.id,
        type: 'SAFETY_REPORT_FILED',
        title: `[${report.severity}] Child-Safety / Conduct Report`,
        body: `${reporter?.fullName ?? actorRole} (${actorRole}) filed a ${report.category.replace(/_/g, ' ')} report.`,
        referenceId: report.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      };
      state.notifications.push(notif);
    }

    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId,
      actorRole,
      actorName: reporter?.fullName ?? actorRole,
      action: 'SAFETY_REPORT_FILED',
      targetType: 'SAFETY',
      targetId: report.id,
      summary: `[${report.severity}] Filed ${report.category.replace(/_/g, ' ')} safety report on booking ${booking.id}.`,
      createdAt: nowIso,
    });

    saveMockState(state);
    return { ...report };
  },

  async getAllReportsForAdmin(): Promise<ResolvedSafetyReport[]> {
    const state = loadMockState();
    const statusWeight: Record<SafetyReportStatus, number> = {
      OPEN: 0,
      UNDER_REVIEW: 1,
      RESOLVED: 2,
    };

    return state.safetyReports
      .slice()
      .sort((a, b) => {
        const diff = statusWeight[a.status] - statusWeight[b.status];
        return diff !== 0 ? diff : b.createdAt.localeCompare(a.createdAt);
      })
      .map((report) => {
        const reporter = state.users.find((u) => u.id === report.reportedByUserId);
        const booking = state.bookings.find((b) => b.id === report.bookingId);
        const student = booking ? state.students.find((s) => s.id === booking.studentId) : undefined;
        const tutor = booking ? state.tutors.find((t) => t.id === booking.tutorId) : undefined;
        const parent = booking ? state.parents.find((p) => p.id === booking.parentId) : undefined;

        return {
          report: { ...report },
          reporterName: reporter?.fullName ?? 'Platform User',
          studentName: student?.fullName ?? 'Student',
          tutorName: tutor?.fullName ?? 'Tutor',
          parentName: parent?.fullName ?? 'Parent',
        };
      });
  },

  async getOpenAlertCountForUser(userId: string, role: UserRole): Promise<number> {
    const state = loadMockState();
    const activeReports = state.safetyReports.filter((r) => r.status !== 'RESOLVED');

    if (role === 'ADMIN') {
      return activeReports.length;
    }

    return activeReports.filter(
      (r) =>
        r.reportedByUserId === userId ||
        bookingBelongsToUser(state, r.bookingId, userId, role),
    ).length;
  },

  async updateReportStatus(
    reportId: string,
    adminUserId: string,
    status: SafetyReportStatus,
    resolutionNote?: string,
  ): Promise<SafetyReport> {
    const state = loadMockState();
    const admin = state.users.find((u) => u.id === adminUserId && u.role === 'ADMIN');
    if (!admin) {
      throw new Error('Only Platform Administrators can update safety report status.');
    }

    const report = state.safetyReports.find((r) => r.id === reportId);
    if (!report) {
      throw new Error('Safety report not found.');
    }

    const trimmedNote = resolutionNote?.trim();
    if (status === 'RESOLVED' && (!trimmedNote || trimmedNote.length < 5)) {
      throw new Error('A resolution audit note (at least 5 characters) is required to resolve a safety report.');
    }

    const nowIso = new Date().toISOString();
    report.status = status;

    if (trimmedNote) {
      report.adminResolutionNote = trimmedNote;
    }

    if (status === 'RESOLVED') {
      report.resolvedBy = adminUserId;
      report.resolvedAt = nowIso;
    } else {
      delete report.resolvedBy;
      delete report.resolvedAt;
    }

    const notif: AppNotification = {
      id: generateId('notif'),
      userId: report.reportedByUserId,
      type: 'SAFETY_REPORT_UPDATED',
      title: `Safety Report Status: ${status.replace(/_/g, ' ')}`,
      body:
        status === 'RESOLVED'
          ? `An Administrator resolved your safety report: ${trimmedNote}`
          : 'An Administrator is actively reviewing your submitted safety report.',
      referenceId: report.id,
      isRead: false,
      channel: 'IN_APP',
      createdAt: nowIso,
    };
    state.notifications.push(notif);

    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId: adminUserId,
      actorRole: 'ADMIN',
      actorName: admin.fullName,
      action: `SAFETY_${status}`,
      targetType: 'SAFETY',
      targetId: report.id,
      summary: `Updated safety report ${report.id} to ${status}${trimmedNote ? `: ${trimmedNote}` : ''}`,
      createdAt: nowIso,
    });

    saveMockState(state);
    return { ...report };
  },
};
