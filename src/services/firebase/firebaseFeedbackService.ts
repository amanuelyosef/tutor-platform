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
import { getFeedbackAverageRating, round1 } from '@/lib/rankingEngine';
import type {
  AdminModerationFeedbackItem,
  AnonymizedTutorFeedback,
  FeedbackEligibility,
  IFeedbackService,
  SubmitFeedbackPayload,
} from '@/services/interfaces/feedbackService';
import type { ParentFeedback } from '@/types/domain';
import {
  appendAuditLogDoc,
  findParentByUserId,
  findTutorRecordByUserId,
  getAdminRecipientUserIds,
  getSystemConfigDoc,
  pushNotificationDoc,
  recalculateAllTutorScoresInFirestore,
  refreshTutorBayesianScoreForParent,
  stripUndefined,
  toBooking,
  toParentFeedback,
  toParentProfile,
  toPublicTutorProfile,
  toStudentProfile,
} from './firebaseHelpers';

function isValidRating1To5(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export const firebaseFeedbackService: IFeedbackService = {
  async getFeedbackEligibilitiesForParent(parentUserId: string): Promise<FeedbackEligibility[]> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      return [];
    }

    const [bookingsSnap, studentsSnap, feedbackSnap, sysConfig] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'students'), where('parentUserId', '==', parentUserId))),
      getDocs(query(collection(db, 'feedback'), where('parentUserId', '==', parentUserId))),
      getSystemConfigDoc(),
    ]);

    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const feedbackByBooking = new Map(
      feedbackSnap.docs.map((d) => {
        const fb = toParentFeedback(d.id, d.data());
        return [fb.bookingId, fb] as const;
      }),
    );

    const eligibleBookings = bookingsSnap.docs
      .map((d) => ({ booking: toBooking(d.id, d.data()), raw: d.data() }))
      .filter(
        ({ booking }) =>
          booking.parentId === parent.id &&
          (booking.status === 'ACCEPTED' ||
            booking.status === 'ACTIVE' ||
            booking.status === 'COMPLETED' ||
            (booking.status === 'CANCELLED' && booking.completedLessonsCount > 0)),
      )
      .sort(
        (a, b) =>
          b.booking.completedLessonsCount - a.booking.completedLessonsCount ||
          b.booking.createdAt.localeCompare(a.booking.createdAt),
      );

    return eligibleBookings.map(({ booking, raw }) => {
      const tutorSummary = raw.tutorSummary as Record<string, unknown> | undefined;
      return {
        bookingId: booking.id,
        tutorId: booking.tutorId,
        tutorName: String(tutorSummary?.fullName ?? 'Assigned Tutor'),
        studentName: studentMap.get(booking.studentId)?.fullName ?? 'Student',
        subjectId: booking.subjectId,
        completedLessonsCount: booking.completedLessonsCount,
        minLessonsRequired: sysConfig.minLessonsForReview,
        isEligible: booking.completedLessonsCount >= sysConfig.minLessonsForReview,
        existingFeedback: feedbackByBooking.get(booking.id) ?? null,
      };
    });
  },

  async submitOrUpdateFeedback(
    parentUserId: string,
    payload: SubmitFeedbackPayload,
  ): Promise<ParentFeedback> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const [bookingSnap, sysConfig] = await Promise.all([
      getDoc(doc(db, 'bookings', payload.bookingId)),
      getSystemConfigDoc(),
    ]);

    if (!bookingSnap.exists()) {
      throw new Error('Referenced booking could not be found.');
    }
    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    if (booking.parentId !== parent.id) {
      throw new Error('You can only submit feedback for your own tutoring bookings.');
    }

    const minRequired = sysConfig.minLessonsForReview;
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

    // Deterministic composite doc ID enforces 1 review per booking (FR-036)
    const docId = `${booking.id}_${parent.id}`;
    const fbRef = doc(db, 'feedback', docId);
    const existingSnap = await getDoc(fbRef);
    const nowIso = new Date().toISOString();
    const tutorUserId = String(bookingRaw.tutorUserId ?? '');

    const ratings: ParentFeedback['ratings'] = {
      effectiveness,
      punctuality,
      communication,
      professionalism,
      engagement,
      improvement,
    };

    let savedFeedback: ParentFeedback;
    const isUpdate = existingSnap.exists();

    if (isUpdate) {
      const existing = toParentFeedback(existingSnap.id, existingSnap.data());
      savedFeedback = {
        ...existing,
        ratings,
        comment: trimmedComment,
        updatedAt: nowIso,
      };
      await updateDoc(fbRef, {
        ratings,
        comment: trimmedComment,
        updatedAt: nowIso,
      });
    } else {
      savedFeedback = {
        id: docId,
        bookingId: booking.id,
        parentId: parent.id,
        tutorId: booking.tutorId,
        ratings,
        comment: trimmedComment,
        isFlagged: false,
        isHiddenByAdmin: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(
        fbRef,
        stripUndefined({
          ...savedFeedback,
          parentUserId,
          tutorUserId,
        }),
      );
    }

    if (tutorUserId) {
      const subjSnap = await getDoc(doc(db, 'subjects', booking.subjectId));
      const subjectName = subjSnap.exists() ? String(subjSnap.data().name ?? 'Tutoring') : 'Tutoring';
      const avg = round1(getFeedbackAverageRating(savedFeedback.ratings));
      await pushNotificationDoc({
        userId: tutorUserId,
        type: 'NEW_VERIFIED_FEEDBACK',
        title: isUpdate ? 'Verified Parent Review Updated' : 'New Verified Parent Review',
        body: `A verified parent ${isUpdate ? 'updated their' : 'submitted a'} ${avg.toFixed(1)}★ evaluation for ${subjectName}.`,
        referenceId: savedFeedback.id,
        createdAt: nowIso,
      });
    }

    await refreshTutorBayesianScoreForParent(booking.tutorId);
    return savedFeedback;
  },

  async getAnonymizedFeedbackForTutor(tutorUserId: string): Promise<{
    reviews: AnonymizedTutorFeedback[];
    dimensionAverages: ParentFeedback['ratings'] | null;
  }> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      return { reviews: [], dimensionAverages: null };
    }

    const [feedbackSnap, bookingsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'feedback'),
          where('tutorUserId', '==', tutorUserId),
          where('isHiddenByAdmin', '==', false),
        ),
      ),
      getDocs(query(collection(db, 'bookings'), where('tutorUserId', '==', tutorUserId))),
    ]);

    const bookingMap = new Map(bookingsSnap.docs.map((d) => [d.id, toBooking(d.id, d.data())]));
    const visible = feedbackSnap.docs
      .map((d) => toParentFeedback(d.id, d.data()))
      .filter((f) => f.tutorId === tutorRecord.id && !f.isHiddenByAdmin)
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
    const db = assertFirebaseDb();
    const fbRef = doc(db, 'feedback', feedbackId);
    const [fbSnap, actorSnap, tutorRecord] = await Promise.all([
      getDoc(fbRef),
      getDoc(doc(db, 'users', actorUserId)),
      findTutorRecordByUserId(actorUserId),
    ]);

    if (!fbSnap.exists()) {
      throw new Error('Feedback record not found.');
    }
    const fb = toParentFeedback(fbSnap.id, fbSnap.data());
    const isAdmin = actorSnap.exists() && actorSnap.data().role === 'ADMIN';
    const isAssignedTutor = Boolean(tutorRecord && tutorRecord.id === fb.tutorId);

    if (!isAdmin && !isAssignedTutor) {
      throw new Error('You do not have permission to flag this review.');
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 8) {
      throw new Error('Please provide a brief moderation reason (at least 8 characters).');
    }

    const nowIso = new Date().toISOString();
    await updateDoc(fbRef, {
      isFlagged: true,
      flagReason: trimmedReason,
      flaggedByUserId: actorUserId,
      updatedAt: nowIso,
    });

    const actorName = actorSnap.exists() ? String(actorSnap.data().fullName ?? 'Tutor') : 'Tutor';
    const adminIds = await getAdminRecipientUserIds();
    await Promise.all(
      adminIds.map((adminId) =>
        pushNotificationDoc({
          userId: adminId,
          type: 'FEEDBACK_FLAGGED',
          title: 'Parent Review Flagged for Moderation',
          body: `${actorName} flagged a review: "${trimmedReason}"`,
          referenceId: fb.id,
          createdAt: nowIso,
        }),
      ),
    );

    return {
      ...fb,
      isFlagged: true,
      flagReason: trimmedReason,
      flaggedByUserId: actorUserId,
      updatedAt: nowIso,
    };
  },

  async getAllFeedbackForAdmin(): Promise<AdminModerationFeedbackItem[]> {
    const db = assertFirebaseDb();
    const [feedbackSnap, parentsSnap, tutorsSnap, studentsSnap, bookingsSnap] = await Promise.all([
      getDocs(collection(db, 'feedback')),
      getDocs(collection(db, 'parents')),
      getDocs(collection(db, 'tutors')),
      getDocs(collection(db, 'students')),
      getDocs(collection(db, 'bookings')),
    ]);

    const parentMap = new Map(parentsSnap.docs.map((d) => [d.id, toParentProfile(d.id, d.data())]));
    const tutorMap = new Map(
      tutorsSnap.docs.map((d) => [d.id, toPublicTutorProfile(d.id, d.data())]),
    );
    const studentMap = new Map(
      studentsSnap.docs.map((d) => [d.id, toStudentProfile(d.id, d.data())]),
    );
    const bookingMap = new Map(bookingsSnap.docs.map((d) => [d.id, toBooking(d.id, d.data())]));

    return feedbackSnap.docs
      .map((d) => toParentFeedback(d.id, d.data()))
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
          feedback: fb,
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
    const db = assertFirebaseDb();
    const adminSnap = await getDoc(doc(db, 'users', adminUserId));
    if (!adminSnap.exists() || adminSnap.data().role !== 'ADMIN') {
      throw new Error('Only Platform Administrators can moderate parent feedback.');
    }
    const adminName = String(adminSnap.data().fullName ?? 'Platform Admin');

    const fbRef = doc(db, 'feedback', feedbackId);
    const fbSnap = await getDoc(fbRef);
    if (!fbSnap.exists()) {
      throw new Error('Feedback record not found.');
    }

    const fb = toParentFeedback(fbSnap.id, fbSnap.data());
    const nowIso = new Date().toISOString();
    const trimmedNote = note?.trim();

    let nextHidden = fb.isHiddenByAdmin;
    let nextFlagged = fb.isFlagged;
    let nextModerationNote = trimmedNote || fb.moderationNote;

    if (action === 'HIDE') {
      nextHidden = true;
      nextFlagged = false;
    } else if (action === 'RESTORE') {
      nextHidden = false;
      nextFlagged = false;
    } else if (action === 'DISMISS_FLAG') {
      nextFlagged = false;
      if (!nextModerationNote) {
        nextModerationNote = 'Flag reviewed and dismissed; review remains published.';
      }
    }

    await updateDoc(
      fbRef,
      stripUndefined({
        isHiddenByAdmin: nextHidden,
        isFlagged: nextFlagged,
        moderatedBy: adminUserId,
        moderatedAt: nowIso,
        moderationNote: nextModerationNote,
        updatedAt: nowIso,
      }),
    );

    await Promise.all([
      appendAuditLogDoc(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          actorName: adminName,
          action: `FEEDBACK_${action}`,
          targetType: 'FEEDBACK',
          targetId: fb.id,
          summary: `Feedback ${fb.id} moderated (${action})${trimmedNote ? `: ${trimmedNote}` : ''}`,
        },
        nowIso,
      ),
      recalculateAllTutorScoresInFirestore(),
    ]);

    return {
      ...fb,
      isHiddenByAdmin: nextHidden,
      isFlagged: nextFlagged,
      moderatedBy: adminUserId,
      moderatedAt: nowIso,
      moderationNote: nextModerationNote,
      updatedAt: nowIso,
    };
  },
};
