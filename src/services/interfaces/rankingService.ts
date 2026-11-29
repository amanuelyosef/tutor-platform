import type { SystemConfig, TutorProfile, TutorScore } from '@/types/domain';

export interface TutorRankingRow {
  tutor: Omit<TutorProfile, 'privateContact'>;
  score: TutorScore;
}

export interface IRankingService {
  getLeaderboard(): Promise<TutorRankingRow[]>;
  getTutorScoreDetail(tutorUserId: string): Promise<{
    tutor: TutorProfile;
    score: TutorScore | null;
    totalVerifiedTutors: number;
  } | null>;
  recalculateAllScores(): Promise<TutorScore[]>;
  updateRankingConfigAndRecalculate(
    rankingWeights: SystemConfig['rankingWeights'],
    minLessonsForReview: number,
  ): Promise<{ config: SystemConfig; leaderboard: TutorRankingRow[] }>;
}
