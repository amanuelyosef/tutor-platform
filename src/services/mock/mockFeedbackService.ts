import { getFeedbackAverageRating, recalculateAllTutorScoresSync, round1 } from '@/lib/rankingEngine';
import type {
  AdminModerationFeedbackItem,
  AnonymizedTutorFeedback,
  FeedbackEligibility,
  IFeedbackService,
  SubmitFeedbackPayload,
} from '@/services/interfaces/feedbackService';
import type { AppNotification, ParentFeedback } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function isValidRating1To5(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export const mockFeedbackService: IFeedbackService = {
  async getFeedbackEligibilitiesForParent(parentUserId: string): Promise<FeedbackEligibility[]> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      return [];
    }

    const tutorMap = new Map(state.tutors.map((t) => [t.id, t]));
    const studentMap = new Map(state.students.map((s) => [s.id, s]));
    const minLessonsRequired = state.systemConfig.minLessonsForReview;

    return state.bookings
      .filter(
        (b) =>
          b.parentId === parent.id &&
          (b.status === 'ACCEPTED' ||
            b.status === 'ACTIVE' ||
            b.status === 'COMPLETED' ||
            (b.status === 'CANCELLED' && b.completedLessonsCount > 0)),
      )
      .sort((a, b) => b.completedLessonsCount - a.completedLessonsCount || b.createdAt.localeCompare(a.createdAt))
      .map((booking) => {
        const tutor = tutorMap.get(booking.tutorId);
        const student = studentMap.get(booking.studentId);
        const existing =
          state.feedback.find((f) => f.bookingId === booking.id && f.parentId === parent.id) ??
          null;

        return {
          bookingId: booking.id,
          tutorId: booking.tutorId,
          tutorName: tutor?.fullName ?? 'Assigned Tutor',
          studentName: student?.fullName ?? 'Student',
          subjectId: booking.subjectId,
          completedLessonsCount: booking.completedLessonsCount,
          minLessonsRequired,
          isEligible: booking.completedLessonsCount >= minLessonsRequired,
          existingFeedback: existing
            ? { ...existing, ratings: { ...existing.ratings } }
            : null,
        };
      });
  },

  async submitOrUpdateFeedback(
    parentUserId: string,
    payload: SubmitFeedbackPayload,
  ): Promise<ParentFeedback> {
    const state = loadMockState();
    const parent = state.parents.find((p) => p.userId === parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const booking = state.bookings.find((b) => b.id === payload.bookingId);
    if (!booking) {
      throw new Error('Referenced booking could not be found.');
    }
    if (booking.parentId !== parent.id) {
      throw new Error('You can only submit feedback for your own tutoring bookings.');
    }

    const minRequired = state.systemConfig.minLessonsForReview;
    if (booking.completedLessonsCount < minRequired) {
      throw new Error(
        `Verified feedback is locked until at least ${minRequired} completed lessons are logged (${booking.completedLessonsCount} of ${minRequired} completed).`,
      );
    }

    const { effectiveness, punctuality, communication, professionalism, engagement, improvement } =
      payload.ratings;
    if (
      !isValidRating1To5(effectiveness) ||
      !isValidRating1To5(punctuality) ||
      !isValidRating1To5(communication) ||
      !isValidRating1To5(professionalism) ||
      !isValidRating1To5(engagement) ||
      !isValidRating1To5(improvement)
    ) {
      throw new Error('All 6 feedback dimensions must be rated from 1 to 5 stars.');
    }

    const trimmedComment = payload.comment.trim();
    if (trimmedComment.length < 10) {
      throw new Error('Please write at least 10 characters in your review comment.');
    }

    const nowIso = new Date().toISOString();
    const existing = state.feedback.find(
      (f) => f.bookingId === booking.id && f.parentId === parent.id,
    );

    let savedFeedback: ParentFeedback;
    let isUpdate = false;

    if (existing) {
      isUpdate = true;
      existing.ratings = {
        effectiveness,
        punctuality,
        communication,
        professionalism,
        engagement,
        improvement,
      };
      existing.comment = trimmedComment;
      existing.updatedAt = nowIso;
      savedFeedback = existing;
    } else {
      savedFeedback = {
        id: generateId('fb'),
        bookingId: booking.id,
        parentId: parent.id,
        tutorId: booking.tutorId,
        ratings: {
          effectiveness,
          punctuality,
          communication,
          professionalism,
          engagement,
          improvement,
        },
        comment: trimmedComment,
        isFlagged: false,
        isHiddenByAdmin: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.feedback.push(savedFeedback);
    }

    const tutor = state.tutors.find((t) => t.id === booking.tutorId);
    const subjectName = state.subjects.find((s) => s.id === booking.subjectId)?.name ?? 'Tutoring';
    if (tutor) {
      const avg = round1(getFeedbackAverageRating(savedFeedback.ratings));
      const notif: AppNotification = {
        id: generateId('notif'),
        userId: tutor.userId,
        type: 'NEW_VERIFIED_FEEDBACK',
        title: isUpdate ? 'Verified Parent Review Updated' : 'New Verified Parent Review',
        body: `A verified parent ${isUpdate ? 'updated their' : 'submitted a'} ${avg.toFixed(1)}★ evaluation for ${subjectName}.`,
        referenceId: savedFeedback.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      };
      state.notifications.push(notif);
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);

    return {
      ...savedFeedback,
      ratings: { ...savedFeedback.ratings },
    };
  },

  async getAnonymizedFeedbackForTutor(tutorUserId: string): Promise<{
    reviews: AnonymizedTutorFeedback[];
    dimensionAverages: ParentFeedback['ratings'] | null;
  }> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return { reviews: [], dimensionAverages: null };
    }

    const bookingMap = new Map(state.bookings.map((b) => [b.id, b]));
    const visible = state.feedback
      .filter((f) => f.tutorId === tutor.id && !f.isHiddenByAdmin)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const reviews: AnonymizedTutorFeedback[] = visible.map((fb) => {
      const booking = bookingMap.get(fb.bookingId);
      return {
        id: fb.id,
        ratings: { ...fb.ratings },
        averageRating: round1(getFeedbackAverageRating(fb.ratings)),
        comment: fb.comment,
        curriculumId: booking?.curriculumId ?? '',
        subjectId: booking?.subjectId ?? '',
        isFlagged: fb.isFlagged,
        createdAt: fb.createdAt,
        updatedAt: fb.updatedAt,
      };
    });

    if (visible.length === 0) {
      return { reviews, dimensionAverages: null };
    }

    const count = visible.length;
    const totals = visible.reduce(
      (acc, f) => ({
        effectiveness: acc.effectiveness + f.ratings.effectiveness,
        punctuality: acc.punctuality + f.ratings.punctuality,
        communication: acc.communication + f.ratings.communication,
        professionalism: acc.professionalism + f.ratings.professionalism,
        engagement: acc.engagement + f.ratings.engagement,
        improvement: acc.improvement + f.ratings.improvement,
      }),
      {
        effectiveness: 0,
        punctuality: 0,
        communication: 0,
        professionalism: 0,
        engagement: 0,
        improvement: 0,
      },
    );

    const dimensionAverages: ParentFeedback['ratings'] = {
      effectiveness: round1(totals.effectiveness / count),
      punctuality: round1(totals.punctuality / count),
      communication: round1(totals.communication / count),
      professionalism: round1(totals.professionalism / count),
      engagement: round1(totals.engagement / count),
      improvement: round1(totals.improvement / count),
    };

    return { reviews, dimensionAverages };
  },

  async flagFeedback(
    feedbackId: string,
    actorUserId: string,
    reason: string,
  ): Promise<ParentFeedback> {
    const state = loadMockState();
    const fb = state.feedback.find((f) => f.id === feedbackId);
    if (!fb) {
      throw new Error('Feedback record not found.');
    }

    const actorUser = state.users.find((u) => u.id === actorUserId);
    const tutor = state.tutors.find((t) => t.userId === actorUserId);
    const isAdmin = actorUser?.role === 'ADMIN';
    const isAssignedTutor = Boolean(tutor && tutor.id === fb.tutorId);

    if (!isAdmin && !isAssignedTutor) {
      throw new Error('You do not have permission to flag this review.');
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 8) {
      throw new Error('Please provide a brief moderation reason (at least 8 characters).');
    }

    const nowIso = new Date().toISOString();
    fb.isFlagged = true;
    fb.flagReason = trimmedReason;
    fb.flaggedByUserId = actorUserId;
    fb.updatedAt = nowIso;

    const admins = state.users.filter((u) => u.role === 'ADMIN');
    for (const admin of admins) {
      state.notifications.push({
        id: generateId('notif'),
        userId: admin.id,
        type: 'FEEDBACK_FLAGGED',
        title: 'Parent Review Flagged for Moderation',
        body: `${actorUser?.fullName ?? 'Tutor'} flagged a review: "${trimmedReason}"`,
        referenceId: fb.id,
        isRead: false,
        channel: 'IN_APP',
        createdAt: nowIso,
      });
    }

    saveMockState(state);
    return { ...fb, ratings: { ...fb.ratings } };
  },

  async getAllFeedbackForAdmin(): Promise<AdminModerationFeedbackItem[]> {
    const state = loadMockState();
    const parentMap = new Map(state.parents.map((p) => [p.id, p]));
    const tutorMap = new Map(state.tutors.map((t) => [t.id, t]));
    const studentMap = new Map(state.students.map((s) => [s.id, s]));
    const bookingMap = new Map(state.bookings.map((b) => [b.id, b]));

    return state.feedback
      .slice()
      .sort((a, b) => {
        if (a.isFlagged !== b.isFlagged) return a.isFlagged ? -1 : 1;
        if (a.isHiddenByAdmin !== b.isHiddenByAdmin) return a.isHiddenByAdmin ? 1 : -1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .map((fb) => {
        const booking = bookingMap.get(fb.bookingId);
        const parent = parentMap.get(fb.parentId);
        const tutor = tutorMap.get(fb.tutorId);
        const student = booking ? studentMap.get(booking.studentId) : undefined;

        return {
          feedback: { ...fb, ratings: { ...fb.ratings } },
          parentName: parent?.fullName ?? 'Parent',
          tutorName: tutor?.fullName ?? 'Tutor',
          studentName: student?.fullName ?? 'Student',
          averageRating: round1(getFeedbackAverageRating(fb.ratings)),
          bookingCompletedLessons: booking?.completedLessonsCount ?? 0,
        };
      });
  },

  async moderateFeedback(
    feedbackId: string,
    adminUserId: string,
    action: 'HIDE' | 'RESTORE' | 'DISMISS_FLAG',
    note?: string,
  ): Promise<ParentFeedback> {
    const state = loadMockState();
    const admin = state.users.find((u) => u.id === adminUserId && u.role === 'ADMIN');
    if (!admin) {
      throw new Error('Only Platform Administrators can moderate parent feedback.');
    }

    const fb = state.feedback.find((f) => f.id === feedbackId);
    if (!fb) {
      throw new Error('Feedback record not found.');
    }

    const nowIso = new Date().toISOString();
    fb.moderatedBy = adminUserId;
    fb.moderatedAt = nowIso;
    if (note?.trim()) {
      fb.moderationNote = note.trim();
    }

    if (action === 'HIDE') {
      fb.isHiddenByAdmin = true;
      fb.isFlagged = false;
    } else if (action === 'RESTORE') {
      fb.isHiddenByAdmin = false;
      fb.isFlagged = false;
    } else if (action === 'DISMISS_FLAG') {
      fb.isFlagged = false;
      if (!fb.moderationNote) {
        fb.moderationNote = 'Flag reviewed and dismissed; review remains published.';
      }
    }
    fb.updatedAt = nowIso;

    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId: adminUserId,
      actorRole: 'ADMIN',
      actorName: admin.fullName,
      action: `FEEDBACK_${action}`,
      targetType: 'FEEDBACK',
      targetId: fb.id,
      summary: `Feedback ${fb.id} moderated (${action})${note?.trim() ? `: ${note.trim()}` : ''}`,
      createdAt: nowIso,
    });

    // Recalculate Bayesian scores while leaving underlying booking/lesson logs completely untouched.
    recalculateAllTutorScoresSync(state);
    saveMockState(state);

    return { ...fb, ratings: { ...fb.ratings } };
  },
};
