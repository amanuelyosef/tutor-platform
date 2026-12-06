import type { MockDatabaseState } from '@/data/seedMockData';
import type {
  AttendanceRecord,
  Booking,
  Lesson,
  ParentFeedback,
  ProgressReport,
  Qualification,
  SystemConfig,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorScore,
} from '@/types/domain';

export type RankingWeights = SystemConfig['rankingWeights'];

export interface SingleTutorScoreInputs {
  tutor: Omit<TutorProfile, 'privateContact'>;
  feedback: ParentFeedback[];
  bookings: Booking[];
  lessons: Lesson[];
  attendance: AttendanceRecord[];
  progressReports: ProgressReport[];
  qualifications: Qualification[];
  availability: TutorAvailabilitySlot[];
  weights: RankingWeights;
  nowIso?: string;
}

interface HistoricalTutorPrior {
  historicalReviewsCount: number;
  historicalAverageStars: number;
  historicalCompletedLessons: number;
  historicalCancellationPenalty: number;
  historicalPunctualityCount: number;
  historicalPunctualityAvg: number;
}

/**
 * Historical baseline priors for pre-existing platform tutors so Rank #1–#3
 * begin with realistic track records while reacting dynamically to every live review,
 * lesson completion, cancellation, and progress report.
 */
const HISTORICAL_TUTOR_PRIORS: Record<string, HistoricalTutorPrior> = {
  tut_abebe: {
    historicalReviewsCount: 13,
    historicalAverageStars: 4.82,
    historicalCompletedLessons: 38,
    historicalCancellationPenalty: 2.0,
    historicalPunctualityCount: 46,
    historicalPunctualityAvg: 93.7,
  },
  tut_yonas: {
    historicalReviewsCount: 8,
    historicalAverageStars: 4.7,
    historicalCompletedLessons: 24,
    historicalCancellationPenalty: 2.33,
    historicalPunctualityCount: 30,
    historicalPunctualityAvg: 90.7,
  },
  tut_hanna: {
    historicalReviewsCount: 1,
    historicalAverageStars: 4.3,
    historicalCompletedLessons: 4,
    historicalCancellationPenalty: 0.35,
    historicalPunctualityCount: 4,
    historicalPunctualityAvg: 90.0,
  },
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function getFeedbackAverageRating(ratings: ParentFeedback['ratings']): number {
  const sum =
    ratings.effectiveness +
    ratings.punctuality +
    ratings.communication +
    ratings.professionalism +
    ratings.engagement +
    ratings.improvement;
  return sum / 6;
}

export function computeCompositeScore(
  components: TutorScore['componentScores'],
  weights: RankingWeights,
): number {
  const rawWeightSum =
    weights.w1BayesianRating +
    weights.w2Completion +
    weights.w3Punctuality +
    weights.w4ProgressDelta +
    weights.w5Consistency;
  const weightSum = rawWeightSum > 0 ? rawWeightSum : 1;

  const weighted =
    weights.w1BayesianRating * components.bayesianRating +
    weights.w2Completion * components.completionReliability +
    weights.w3Punctuality * components.punctualityRate +
    weights.w4ProgressDelta * components.studentProgressDelta +
    weights.w5Consistency * components.profileConsistency;

  return round1(weighted / weightSum);
}

export function computeBayesianRatingComponent(
  tutorId: string,
  visibleReviews: ParentFeedback[],
  weights: RankingWeights,
): { bayesianRating: number; verifiedReviewsCount: number } {
  const prior = HISTORICAL_TUTOR_PRIORS[tutorId];
  const liveReviewsCount = visibleReviews.length;
  const liveReviewsSum = visibleReviews.reduce(
    (acc, item) => acc + getFeedbackAverageRating(item.ratings),
    0,
  );
  const histReviewsCount = prior?.historicalReviewsCount ?? 0;
  const histReviewsSum = histReviewsCount * (prior?.historicalAverageStars ?? 0);

  const v = liveReviewsCount + histReviewsCount;
  const m = Math.max(0, weights.minReviewsM);
  const C = clamp(weights.priorMeanC, 1, 5);

  let bayesianStars = C;
  if (v > 0) {
    const R = (liveReviewsSum + histReviewsSum) / v;
    const denom = v + m;
    bayesianStars = denom > 0 ? (v / denom) * R + (m / denom) * C : R;
  }
  return {
    bayesianRating: round1(clamp((bayesianStars / 5) * 100, 0, 100)),
    verifiedReviewsCount: v,
  };
}

export function computeTutorScoreFromInputs(inputs: SingleTutorScoreInputs): TutorScore {
  const { tutor, weights } = inputs;
  const nowIso = inputs.nowIso ?? new Date().toISOString();
  const prior = HISTORICAL_TUTOR_PRIORS[tutor.id];

  // 1. Bayesian Rating (0-100) from non-hidden verified reviews + historical prior
  const visibleReviews = inputs.feedback.filter(
    (f) => f.tutorId === tutor.id && !f.isHiddenByAdmin,
  );
  const { bayesianRating, verifiedReviewsCount: v } = computeBayesianRatingComponent(
    tutor.id,
    visibleReviews,
    weights,
  );

  // 2. Completion Reliability (0-100)
  const tutorBookings = inputs.bookings.filter((b) => b.tutorId === tutor.id);
  const tutorBookingIds = new Set(tutorBookings.map((b) => b.id));
  const tutorLessons = inputs.lessons.filter((l) => tutorBookingIds.has(l.bookingId));

  let liveCompleted = 0;
  for (const booking of tutorBookings) {
    const completedRowsForBooking = tutorLessons.filter(
      (l) => l.bookingId === booking.id && l.status === 'COMPLETED',
    ).length;
    liveCompleted += Math.max(completedRowsForBooking, booking.completedLessonsCount);
  }
  const totalCompletedLessons = liveCompleted + (prior?.historicalCompletedLessons ?? 0);

  const attendanceByLessonId = new Map(inputs.attendance.map((a) => [a.lessonId, a]));
  let tutorCancelled = 0;
  let lateCancellationsPenalty = 0;
  for (const lesson of tutorLessons) {
    if (lesson.status !== 'CANCELLED') continue;
    const att = attendanceByLessonId.get(lesson.id);
    if (att?.cancelledByRole === 'TUTOR') {
      tutorCancelled += 1;
      if (att.isLateCancellation) {
        lateCancellationsPenalty += 1;
      }
    }
  }
  const histCancelPenalty = prior?.historicalCancellationPenalty ?? 0;
  const reliabilityDenom =
    totalCompletedLessons + tutorCancelled + lateCancellationsPenalty + histCancelPenalty;
  const completionReliability =
    totalCompletedLessons === 0 && tutorCancelled === 0
      ? 90
      : round1(clamp((totalCompletedLessons / Math.max(1, reliabilityDenom)) * 100, 0, 100));

  // 3. Punctuality Rate (0-100)
  const completedLessons = tutorLessons.filter((l) => l.status === 'COMPLETED');
  const livePunctualityScores: number[] = [];
  for (const lesson of completedLessons) {
    const att = attendanceByLessonId.get(lesson.id);
    if (att) {
      livePunctualityScores.push(clamp(100 - att.tutorPunctualityMins * 3, 40, 100));
    }
  }
  const histPunctCount = prior?.historicalPunctualityCount ?? 0;
  const histPunctSum = histPunctCount * (prior?.historicalPunctualityAvg ?? 0);
  const totalPunctCount = livePunctualityScores.length + histPunctCount;
  const punctualityRate =
    totalPunctCount === 0
      ? 90
      : round1(
          clamp(
            (livePunctualityScores.reduce((a, b) => a + b, 0) + histPunctSum) / totalPunctCount,
            40,
            100,
          ),
        );

  // 4. Baseline-Adjusted Student Progress Delta (0-100, FR-044)
  const reportsByBooking = new Map<string, ProgressReport[]>();
  for (const report of inputs.progressReports) {
    if (report.tutorId !== tutor.id) continue;
    const list = reportsByBooking.get(report.bookingId) ?? [];
    list.push(report);
    reportsByBooking.set(report.bookingId, list);
  }

  const pairScores: number[] = [];
  for (const bookingReports of reportsByBooking.values()) {
    if (bookingReports.length < 2) continue;
    const sorted = [...bookingReports].sort(
      (a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.createdAt.localeCompare(b.createdAt),
    );
    const baseline = sorted.find((r) => r.isBaseline) ?? sorted[0];
    const followUps = sorted.filter((r) => r.id !== baseline.id);
    const latest = followUps[followUps.length - 1];
    if (!latest) continue;

    const masteryDelta = latest.masteryScore - baseline.masteryScore;
    const assessmentDelta = (latest.assessmentPercent ?? 75) - (baseline.assessmentPercent ?? 75);
    pairScores.push(clamp(75 + masteryDelta * 8 + assessmentDelta * 0.6, 40, 100));
  }

  const studentProgressDelta =
    pairScores.length === 0
      ? 80
      : round1(pairScores.reduce((sum, s) => sum + s, 0) / pairScores.length);

  // 5. Profile & Teaching Consistency (0-100)
  const tutorQuals = inputs.qualifications.filter((q) => q.tutorId === tutor.id);
  const hasVerifiedQual = tutorQuals.some((q) => Boolean(q.verifiedBy || q.verifiedAt));
  const qualPoints = hasVerifiedQual ? 30 : tutorQuals.length > 0 ? 15 : 0;

  const hasBio = tutor.bio.trim().length >= 25;
  const hasAreas = tutor.deliveryMode === 'ONLINE' || tutor.serviceAreas.length > 0;
  const hasAvailability = inputs.availability.some((a) => a.tutorId === tutor.id);
  const profilePoints = (hasBio ? 10 : 0) + (hasAreas ? 10 : 0) + (hasAvailability ? 10 : 0);

  const activeBookings = tutorBookings.filter((b) => b.status === 'ACTIVE');
  let reportingPoints = 25;
  if (activeBookings.length > 0) {
    const activeWithReports = activeBookings.filter((b) =>
      inputs.progressReports.some((r) => r.bookingId === b.id),
    ).length;
    reportingPoints = Math.round(40 * (activeWithReports / activeBookings.length));
  } else if (inputs.progressReports.some((r) => r.tutorId === tutor.id)) {
    reportingPoints = 35;
  }
  const profileConsistency = round1(clamp(qualPoints + profilePoints + reportingPoints, 0, 100));

  const componentScores: TutorScore['componentScores'] = {
    bayesianRating,
    completionReliability,
    punctualityRate,
    studentProgressDelta,
    profileConsistency,
  };

  return {
    tutorId: tutor.id,
    overallScore: computeCompositeScore(componentScores, weights),
    componentScores,
    completedLessonsCount: totalCompletedLessons,
    verifiedReviewsCount: v,
    rankPosition: 1,
    calculatedAt: nowIso,
  };
}

export function sortAndRankTutorScores(
  scores: TutorScore[],
  tutorNameById: Map<string, string>,
): TutorScore[] {
  const sorted = scores.map((s) => ({
    ...s,
    componentScores: { ...s.componentScores },
  }));

  sorted.sort((a, b) => {
    if (b.overallScore !== a.overallScore) {
      return b.overallScore - a.overallScore;
    }
    if (b.completedLessonsCount !== a.completedLessonsCount) {
      return b.completedLessonsCount - a.completedLessonsCount;
    }
    if (b.verifiedReviewsCount !== a.verifiedReviewsCount) {
      return b.verifiedReviewsCount - a.verifiedReviewsCount;
    }
    const nameA = tutorNameById.get(a.tutorId) ?? '';
    const nameB = tutorNameById.get(b.tutorId) ?? '';
    return nameA.localeCompare(nameB);
  });

  return sorted.map((item, idx) => ({
    ...item,
    rankPosition: idx + 1,
  }));
}

/**
 * Synchronously recalculates all VERIFIED tutors' anti-gaming Bayesian scores
 * and mutates `state.tutorScores` in sorted rank order.
 */
export function recalculateAllTutorScoresSync(state: MockDatabaseState): TutorScore[] {
  const nowIso = new Date().toISOString();
  const weights = state.systemConfig.rankingWeights;
  const verifiedTutors = state.tutors.filter((t) => t.verificationStatus === 'VERIFIED');
  const tutorNameById = new Map(verifiedTutors.map((t) => [t.id, t.fullName]));

  const computed = verifiedTutors.map((tutor) =>
    computeTutorScoreFromInputs({
      tutor,
      feedback: state.feedback,
      bookings: state.bookings,
      lessons: state.lessons,
      attendance: state.attendance,
      progressReports: state.progressReports,
      qualifications: state.qualifications,
      availability: state.tutorAvailability,
      weights,
      nowIso,
    }),
  );

  const ranked = sortAndRankTutorScores(computed, tutorNameById);
  state.tutorScores = ranked;
  return ranked.map((s) => ({ ...s, componentScores: { ...s.componentScores } }));
}

// ---------------------------------------------------------------------------
// Built-In Synthetic Anti-Gaming Dataset & Verification Simulator (Guideline Sec 9)
// ---------------------------------------------------------------------------

export interface SyntheticTutorProfileInput {
  id: 'syn_veteran' | 'syn_one_review' | 'syn_unreliable' | 'syn_growth';
  name: string;
  archetypeLabel: string;
  description: string;
  reviewsCount: number;
  averageStars: number;
  completionRate: number;
  punctualityRate: number;
  masteryDelta: number;
  assessmentDeltaPercent: number;
  consistencyRate: number;
}

export const SYNTHETIC_RANKING_PROFILES: SyntheticTutorProfileInput[] = [
  {
    id: 'syn_veteran',
    name: 'Consistent Veteran',
    archetypeLabel: 'Steady Long-Term Quality',
    description: '25 verified reviews @ 4.8★, 97% completion, 96% punctuality, +14% growth, 95% consistency.',
    reviewsCount: 25,
    averageStars: 4.8,
    completionRate: 97,
    punctualityRate: 96,
    masteryDelta: 1,
    assessmentDeltaPercent: 14,
    consistencyRate: 95,
  },
  {
    id: 'syn_one_review',
    name: '1-Review 5.0★ Gaming Attempt',
    archetypeLabel: 'Low-N Perfect Rating',
    description: '1 review @ 5.0★, 100% completion, 100% punctuality, 0% growth, 70% consistency.',
    reviewsCount: 1,
    averageStars: 5.0,
    completionRate: 100,
    punctualityRate: 100,
    masteryDelta: 0,
    assessmentDeltaPercent: 0,
    consistencyRate: 70,
  },
  {
    id: 'syn_unreliable',
    name: 'High-Volume Unreliable Tutor',
    archetypeLabel: 'Frequent Late Cancellations',
    description: '40 reviews @ 4.7★, 68% completion (<24h cancels), 65% punctuality, +4% growth, 72% consistency.',
    reviewsCount: 40,
    averageStars: 4.7,
    completionRate: 68,
    punctualityRate: 65,
    masteryDelta: 0,
    assessmentDeltaPercent: 4,
    consistencyRate: 72,
  },
  {
    id: 'syn_growth',
    name: 'High-Growth Specialist (Low-Baseline)',
    archetypeLabel: 'Baseline-Adjusted Impact',
    description: '8 reviews @ 4.6★, 95% completion, 94% punctuality, +24% growth (52% → 76%), 92% consistency.',
    reviewsCount: 8,
    averageStars: 4.6,
    completionRate: 95,
    punctualityRate: 94,
    masteryDelta: 2,
    assessmentDeltaPercent: 24,
    consistencyRate: 92,
  },
];

export interface SyntheticSimulationRow {
  profile: SyntheticTutorProfileInput;
  rank: number;
  overallScore: number;
  componentScores: TutorScore['componentScores'];
}

export interface SyntheticSimulationResult {
  rows: SyntheticSimulationRow[];
  assertions: {
    veteranOutranksOneReview: boolean;
    veteranOutranksUnreliable: boolean;
    growthSpecialistRewarded: boolean;
  };
}

export function runSyntheticSimulation(weights: RankingWeights): SyntheticSimulationResult {
  const m = Math.max(0, weights.minReviewsM);
  const C = clamp(weights.priorMeanC, 1, 5);

  const scored = SYNTHETIC_RANKING_PROFILES.map((profile) => {
    const v = profile.reviewsCount;
    const R = profile.averageStars;
    const denom = v + m;
    const bayesianStars = v > 0 ? (denom > 0 ? (v / denom) * R + (m / denom) * C : R) : C;
    const bayesianRating = round1(clamp((bayesianStars / 5) * 100, 0, 100));
    const studentProgressDelta = round1(
      clamp(75 + profile.masteryDelta * 8 + profile.assessmentDeltaPercent * 0.6, 40, 100),
    );

    const componentScores: TutorScore['componentScores'] = {
      bayesianRating,
      completionReliability: round1(profile.completionRate),
      punctualityRate: round1(profile.punctualityRate),
      studentProgressDelta,
      profileConsistency: round1(profile.consistencyRate),
    };

    const overallScore = computeCompositeScore(componentScores, weights);

    return {
      profile,
      rank: 1,
      overallScore,
      componentScores,
    };
  });

  scored.sort((a, b) => b.overallScore - a.overallScore);
  const rows: SyntheticSimulationRow[] = scored.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));

  const byId = new Map(rows.map((r) => [r.profile.id, r]));
  const veteran = byId.get('syn_veteran')!;
  const oneReview = byId.get('syn_one_review')!;
  const unreliable = byId.get('syn_unreliable')!;
  const growth = byId.get('syn_growth')!;

  return {
    rows,
    assertions: {
      veteranOutranksOneReview: veteran.overallScore > oneReview.overallScore,
      veteranOutranksUnreliable: veteran.overallScore > unreliable.overallScore,
      growthSpecialistRewarded:
        growth.overallScore > oneReview.overallScore &&
        growth.overallScore > unreliable.overallScore &&
        growth.componentScores.studentProgressDelta >= 88,
    },
  };
}
