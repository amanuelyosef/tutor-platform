import type { MockDatabaseState } from '@/data/seedMockData';
import { recalculateAllTutorScoresSync } from '@/lib/rankingEngine';
import type { IRankingService, TutorRankingRow } from '@/services/interfaces/rankingService';
import type { SystemConfig, TutorProfile, TutorScore } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function stripPrivateContact(tutor: TutorProfile): Omit<TutorProfile, 'privateContact'> {
  const { privateContact: _omitted, ...publicPart } = tutor;
  return {
    ...publicPart,
    serviceAreas: [...publicPart.serviceAreas],
    curriculumIds: [...publicPart.curriculumIds],
    subjectIds: [...publicPart.subjectIds],
  };
}

function buildLeaderboardFromState(state: MockDatabaseState): TutorRankingRow[] {
  const verifiedTutorById = new Map(
    state.tutors
      .filter((t) => t.verificationStatus === 'VERIFIED')
      .map((t) => [t.id, t]),
  );

  return state.tutorScores
    .filter((score) => verifiedTutorById.has(score.tutorId))
    .slice()
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .map((score) => ({
      tutor: stripPrivateContact(verifiedTutorById.get(score.tutorId)!),
      score: {
        ...score,
        componentScores: { ...score.componentScores },
      },
    }));
}

export const mockRankingService: IRankingService = {
  async getLeaderboard(): Promise<TutorRankingRow[]> {
    const state = loadMockState();
    return buildLeaderboardFromState(state);
  },

  async getTutorScoreDetail(tutorUserId: string): Promise<{
    tutor: TutorProfile;
    score: TutorScore | null;
    totalVerifiedTutors: number;
  } | null> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === tutorUserId);
    if (!tutor) {
      return null;
    }

    const totalVerifiedTutors = state.tutors.filter(
      (t) => t.verificationStatus === 'VERIFIED',
    ).length;
    const score = state.tutorScores.find((s) => s.tutorId === tutor.id) ?? null;

    return {
      tutor: {
        ...tutor,
        serviceAreas: [...tutor.serviceAreas],
        curriculumIds: [...tutor.curriculumIds],
        subjectIds: [...tutor.subjectIds],
        privateContact: { ...tutor.privateContact },
      },
      score: score ? { ...score, componentScores: { ...score.componentScores } } : null,
      totalVerifiedTutors,
    };
  },

  async recalculateAllScores(): Promise<TutorScore[]> {
    const state = loadMockState();
    const updated = recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return updated;
  },

  async updateRankingConfigAndRecalculate(
    rankingWeights: SystemConfig['rankingWeights'],
    minLessonsForReview: number,
  ): Promise<{ config: SystemConfig; leaderboard: TutorRankingRow[] }> {
    const state = loadMockState();

    const weights = [
      rankingWeights.w1BayesianRating,
      rankingWeights.w2Completion,
      rankingWeights.w3Punctuality,
      rankingWeights.w4ProgressDelta,
      rankingWeights.w5Consistency,
    ];
    if (weights.some((w) => !Number.isFinite(w) || w < 0 || w > 1)) {
      throw new Error('Each ranking weight must be between 0% and 100%.');
    }

    const sum = weights.reduce((acc, w) => acc + w, 0);
    if (Math.abs(sum - 1) > 0.005) {
      throw new Error(
        `Ranking weights must sum to 100% (currently ${Math.round(sum * 100)}%).`,
      );
    }

    if (!Number.isFinite(rankingWeights.priorMeanC) || rankingWeights.priorMeanC < 1 || rankingWeights.priorMeanC > 5) {
      throw new Error('Bayesian prior mean (C) must be between 1.0 and 5.0.');
    }
    if (!Number.isFinite(rankingWeights.minReviewsM) || rankingWeights.minReviewsM < 0 || rankingWeights.minReviewsM > 50) {
      throw new Error('Minimum review threshold (m) must be between 0 and 50.');
    }
    if (!Number.isInteger(minLessonsForReview) || minLessonsForReview < 1 || minLessonsForReview > 20) {
      throw new Error('Minimum completed lessons before review (PO-03) must be an integer between 1 and 20.');
    }

    state.systemConfig = {
      ...state.systemConfig,
      minLessonsForReview,
      rankingWeights: {
        w1BayesianRating: Math.round(rankingWeights.w1BayesianRating * 100) / 100,
        w2Completion: Math.round(rankingWeights.w2Completion * 100) / 100,
        w3Punctuality: Math.round(rankingWeights.w3Punctuality * 100) / 100,
        w4ProgressDelta: Math.round(rankingWeights.w4ProgressDelta * 100) / 100,
        w5Consistency: Math.round(rankingWeights.w5Consistency * 100) / 100,
        priorMeanC: Math.round(rankingWeights.priorMeanC * 10) / 10,
        minReviewsM: Math.round(rankingWeights.minReviewsM),
      },
    };

    recalculateAllTutorScoresSync(state);

    const adminUser = state.users.find((u) => u.role === 'ADMIN');
    if (adminUser) {
      state.auditLogs.push({
        id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        actorUserId: adminUser.id,
        actorRole: 'ADMIN',
        actorName: adminUser.fullName,
        action: 'RANKING_WEIGHTS_UPDATED',
        targetType: 'CONFIG',
        targetId: 'system_config',
        summary: `Updated PO-03 Bayesian weights (${Math.round(state.systemConfig.rankingWeights.w1BayesianRating * 100)}/${Math.round(state.systemConfig.rankingWeights.w2Completion * 100)}/${Math.round(state.systemConfig.rankingWeights.w3Punctuality * 100)}/${Math.round(state.systemConfig.rankingWeights.w4ProgressDelta * 100)}/${Math.round(state.systemConfig.rankingWeights.w5Consistency * 100)}) and minLessonsForReview=${minLessonsForReview}.`,
        createdAt: new Date().toISOString(),
      });
    }

    saveMockState(state);

    return {
      config: {
        ...state.systemConfig,
        rankingWeights: { ...state.systemConfig.rankingWeights },
      },
      leaderboard: buildLeaderboardFromState(state),
    };
  },
};
