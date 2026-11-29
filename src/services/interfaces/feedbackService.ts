import type { ParentFeedback } from '@/types/domain';

export interface FeedbackEligibility {
  bookingId: string;
  tutorId: string;
  tutorName: string;
  studentName: string;
  subjectId: string;
  completedLessonsCount: number;
  minLessonsRequired: number;
  isEligible: boolean;
  existingFeedback: ParentFeedback | null;
}

export interface SubmitFeedbackPayload {
  bookingId: string;
  ratings: ParentFeedback['ratings'];
  comment: string;
}

export interface AnonymizedTutorFeedback {
  id: string;
  ratings: ParentFeedback['ratings'];
  averageRating: number;
  comment: string;
  curriculumId: string;
  subjectId: string;
  isFlagged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminModerationFeedbackItem {
  feedback: ParentFeedback;
  parentName: string;
  tutorName: string;
  studentName: string;
  averageRating: number;
  bookingCompletedLessons: number;
}

export interface IFeedbackService {
  getFeedbackEligibilitiesForParent(parentUserId: string): Promise<FeedbackEligibility[]>;
  submitOrUpdateFeedback(
    parentUserId: string,
    payload: SubmitFeedbackPayload,
  ): Promise<ParentFeedback>;
  getAnonymizedFeedbackForTutor(tutorUserId: string): Promise<{
    reviews: AnonymizedTutorFeedback[];
    dimensionAverages: ParentFeedback['ratings'] | null;
  }>;
  flagFeedback(feedbackId: string, actorUserId: string, reason: string): Promise<ParentFeedback>;
  getAllFeedbackForAdmin(): Promise<AdminModerationFeedbackItem[]>;
  moderateFeedback(
    feedbackId: string,
    adminUserId: string,
    action: 'HIDE' | 'RESTORE' | 'DISMISS_FLAG',
    note?: string,
  ): Promise<ParentFeedback>;
}
