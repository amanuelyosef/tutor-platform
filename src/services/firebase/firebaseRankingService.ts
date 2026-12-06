import { doc, setDoc } from 'firebase/firestore';
import { assertFirebaseAuth, assertFirebaseDb } from '@/lib/firebase';
import type { IRankingService, TutorRankingRow } from '@/services/interfaces/rankingService';
import type { SystemConfig, TutorProfile, TutorScore } from '@/types/domain';
import {
  appendAuditLogDoc,
  fetchRankedTutorScores,
  findTutorRecordByUserId,
  getAdminRecipientUserIds,
  getSystemConfigDoc,
  getTutorPrivateContact,
  recalculateAllTutorScoresInFirestore,
  stripUndefined,
} from './firebaseHelpers';

async function buildLeaderboardFromFirestore(): Promise<TutorRankingRow[]> {
  const { verifiedTutors, rankedScores } = await fetchRankedTutorScores();
  const tutorById = new Map(verifiedTutors.map((t) => [t.id, t]));

  return rankedScores
    .filter((score) => tutorById.has(score.tutorId))
    .map((score) => ({
      tutor: tutorById.get(score.tutorId)!,
      score,
    }));
}

export const firebaseRankingService: IRankingService = {
  async getLeaderboard(): Promise<TutorRankingRow[]> {
    return buildLeaderboardFromFirestore();
  },

  async getTutorScoreDetail(tutorUserId: string): Promise<{
    tutor: TutorProfile;
    score: TutorScore | null;
    totalVerifiedTutors: number;
  } | null> {
    const record = await findTutorRecordByUserId(tutorUserId);
    if (!record) {
      return null;
    }

    const [{ verifiedTutors, scoreByTutorId }, contact] = await Promise.all([
      fetchRankedTutorScores(),
      getTutorPrivateContact(record.id),
    ]);

    return {
      tutor: {
        ...record.tutor,
        privateContact: contact ?? { phone: '', email: '' },
      },
      score: scoreByTutorId.get(record.id) ?? null,
      totalVerifiedTutors: verifiedTutors.length,
    };
  },

  async recalculateAllScores(): Promise<TutorScore[]> {
    return recalculateAllTutorScoresInFirestore();
  },

  async updateRankingConfigAndRecalculate(
    rankingWeights: SystemConfig['rankingWeights'],
    minLessonsForReview: number,
  ): Promise<{ config: SystemConfig; leaderboard: TutorRankingRow[] }> {
    const db = assertFirebaseDb();
    const auth = assertFirebaseAuth();
    const current = await getSystemConfigDoc();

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

    if (
      !Number.isFinite(rankingWeights.priorMeanC) ||
      rankingWeights.priorMeanC < 1 ||
      rankingWeights.priorMeanC > 5
    ) {
      throw new Error('Bayesian prior mean (C) must be between 1.0 and 5.0.');
    }
    if (
      !Number.isFinite(rankingWeights.minReviewsM) ||
      rankingWeights.minReviewsM < 0 ||
      rankingWeights.minReviewsM > 50
    ) {
      throw new Error('Minimum review threshold (m) must be between 0 and 50.');
    }
    if (
      !Number.isInteger(minLessonsForReview) ||
      minLessonsForReview < 1 ||
      minLessonsForReview > 20
    ) {
      throw new Error(
        'Minimum completed lessons before review (PO-03) must be an integer between 1 and 20.',
      );
    }

    const nextConfig: SystemConfig = {
      ...current,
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

    await setDoc(
      doc(db, 'system_configs', 'default'),
      stripUndefined({
        ...nextConfig,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true },
    );

    const adminIds = await getAdminRecipientUserIds();
    const actorUserId = auth.currentUser?.uid ?? adminIds[0] ?? 'admin';
    const actorName = auth.currentUser?.displayName ?? 'Platform Admin';

    await Promise.all([
      recalculateAllTutorScoresInFirestore(),
      appendAuditLogDoc({
        actorUserId,
        actorRole: 'ADMIN',
        actorName,
        action: 'RANKING_WEIGHTS_UPDATED',
        targetType: 'CONFIG',
        targetId: 'system_config',
        summary: `Updated PO-03 Bayesian weights (${Math.round(nextConfig.rankingWeights.w1BayesianRating * 100)}/${Math.round(nextConfig.rankingWeights.w2Completion * 100)}/${Math.round(nextConfig.rankingWeights.w3Punctuality * 100)}/${Math.round(nextConfig.rankingWeights.w4ProgressDelta * 100)}/${Math.round(nextConfig.rankingWeights.w5Consistency * 100)}) and minLessonsForReview=${minLessonsForReview}.`,
      }),
    ]);

    const leaderboard = await buildLeaderboardFromFirestore();
    return {
      config: nextConfig,
      leaderboard,
    };
  },
};
