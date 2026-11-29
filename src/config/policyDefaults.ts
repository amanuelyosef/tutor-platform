import type { SystemConfig } from '@/types/domain';

export const POLICY_DEFAULTS = {
  /** PO-01: Independent student logins behind configurable flag (nullable students.userId). */
  allowIndependentStudentLogin: true,
  /** PO-02: Trial lesson support flag. */
  allowTrialLessons: true,
  /** PO-03: Minimum completed lessons before parent review unlocks. */
  minLessonsForReview: 2,
  /** PO-04: MVP offline/direct payment confirmation mode. */
  paymentSettlementMode: 'OFFLINE_MANUAL' as const,
  /** PO-05: External meeting URL video classroom mode. */
  videoClassroomMode: 'EXTERNAL_MEETING_URL' as const,
  /** PO-06: Mandatory Admin verification before tutor search visibility & retention window. */
  requireAdminTutorVerification: true,
  dataRetentionDays: 1095,
  lateCancellationThresholdHours: 24,
} as const;

export const DEFAULT_RANKING_WEIGHTS = {
  w1BayesianRating: 0.35,
  w2Completion: 0.25,
  w3Punctuality: 0.15,
  w4ProgressDelta: 0.15,
  w5Consistency: 0.10,
  priorMeanC: 4.2,
  minReviewsM: 5,
} as const;

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  minLessonsForReview: POLICY_DEFAULTS.minLessonsForReview,
  allowIndependentStudentLogin: POLICY_DEFAULTS.allowIndependentStudentLogin,
  allowTrialLessons: POLICY_DEFAULTS.allowTrialLessons,
  dataRetentionDays: POLICY_DEFAULTS.dataRetentionDays,
  rankingWeights: { ...DEFAULT_RANKING_WEIGHTS },
};
