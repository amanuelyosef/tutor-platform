import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { StarRatingInput } from '@/components/shared/StarRatingInput';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { DEFAULT_RANKING_WEIGHTS, POLICY_DEFAULTS } from '@/config/policyDefaults';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime } from '@/lib/dateUtils';
import { runSyntheticSimulation, type RankingWeights } from '@/lib/rankingEngine';
import { configService, feedbackService, rankingService } from '@/services';
import type { AdminModerationFeedbackItem } from '@/services/interfaces/feedbackService';
import type { TutorRankingRow } from '@/services/interfaces/rankingService';

type AdminRankingTab = 'CONFIG' | 'SIMULATOR' | 'MODERATION';
type ModerationFilter = 'FLAGGED' | 'ALL' | 'HIDDEN';

const WEIGHT_FIELDS: Array<{
  key: 'w1BayesianRating' | 'w2Completion' | 'w3Punctuality' | 'w4ProgressDelta' | 'w5Consistency';
  code: string;
  label: string;
  description: string;
}> = [
  {
    key: 'w1BayesianRating',
    code: 'w1',
    label: 'Bayesian Parent Rating',
    description: 'Smoothed 6-dimension parent rating pulled toward prior mean C',
  },
  {
    key: 'w2Completion',
    code: 'w2',
    label: 'Lesson Completion Reliability',
    description: 'Completed lessons vs tutor cancellations and <24h late cancellations',
  },
  {
    key: 'w3Punctuality',
    code: 'w3',
    label: 'Punctuality Rate',
    description: 'On-time lesson start logs from verified attendance records',
  },
  {
    key: 'w4ProgressDelta',
    code: 'w4',
    label: 'Baseline-Adjusted Progress Delta',
    description: 'Mastery & assessment improvement relative to each student’s diagnostic baseline',
  },
  {
    key: 'w5Consistency',
    code: 'w5',
    label: 'Profile & Teaching Consistency',
    description: 'Verified credentials, complete schedule availability, and active reporting',
  },
];

export function AdminRankingPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminRankingTab>('CONFIG');
  const [loading, setLoading] = useState(true);

  const [leaderboard, setLeaderboard] = useState<TutorRankingRow[]>([]);
  const [moderationItems, setModerationItems] = useState<AdminModerationFeedbackItem[]>([]);
  const [moderationFilter, setModerationFilter] = useState<ModerationFilter>('FLAGGED');

  // Draft ranking configurator state
  const [draftWeights, setDraftWeights] = useState<RankingWeights>({
    ...DEFAULT_RANKING_WEIGHTS,
  });
  const [draftMinLessons, setDraftMinLessons] = useState<number>(
    POLICY_DEFAULTS.minLessonsForReview,
  );
  const [savingConfig, setSavingConfig] = useState(false);

  // Hide review moderation modal
  const [hideTarget, setHideTarget] = useState<AdminModerationFeedbackItem | null>(null);
  const [hideNote, setHideNote] = useState('');
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const hydrateAdminRanking = useCallback(async () => {
    setLoading(true);
    try {
      const [sysConfig, board, feedbackRows] = await Promise.all([
        configService.getSystemConfig(),
        rankingService.getLeaderboard(),
        feedbackService.getAllFeedbackForAdmin(),
      ]);
      setDraftWeights({ ...sysConfig.rankingWeights });
      setDraftMinLessons(sysConfig.minLessonsForReview);
      setLeaderboard(board);
      setModerationItems(feedbackRows);
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to load ranking & moderation data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateAdminRanking();
  }, [hydrateAdminRanking, dataVersion]);

  const weightPercentSum = useMemo(() => {
    return (
      Math.round(draftWeights.w1BayesianRating * 100) +
      Math.round(draftWeights.w2Completion * 100) +
      Math.round(draftWeights.w3Punctuality * 100) +
      Math.round(draftWeights.w4ProgressDelta * 100) +
      Math.round(draftWeights.w5Consistency * 100)
    );
  }, [draftWeights]);

  const isWeightSumValid = weightPercentSum === 100;

  const simulation = useMemo(() => runSyntheticSimulation(draftWeights), [draftWeights]);

  const moderationCounts = useMemo(() => {
    return {
      flagged: moderationItems.filter((item) => item.feedback.isFlagged).length,
      hidden: moderationItems.filter((item) => item.feedback.isHiddenByAdmin).length,
      all: moderationItems.length,
    };
  }, [moderationItems]);

  const filteredModerationItems = useMemo(() => {
    if (moderationFilter === 'FLAGGED') {
      return moderationItems.filter((item) => item.feedback.isFlagged);
    }
    if (moderationFilter === 'HIDDEN') {
      return moderationItems.filter((item) => item.feedback.isHiddenByAdmin);
    }
    return moderationItems;
  }, [moderationItems, moderationFilter]);

  async function handleSaveAndRecalculate() {
    if (!isWeightSumValid) {
      setBanner({
        variant: 'danger',
        text: `Weights w1–w5 must equal 100% before saving (currently ${weightPercentSum}%).`,
      });
      return;
    }
    setSavingConfig(true);
    setBanner(null);
    try {
      const result = await rankingService.updateRankingConfigAndRecalculate(
        draftWeights,
        draftMinLessons,
      );
      setDraftWeights({ ...result.config.rankingWeights });
      setDraftMinLessons(result.config.minLessonsForReview);
      setLeaderboard(result.leaderboard);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Ranking formula weights saved and all verified tutor scores recalculated live.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Failed to save ranking configuration.',
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleResetDefaults() {
    setSavingConfig(true);
    setBanner(null);
    try {
      const defaultWeights: RankingWeights = { ...DEFAULT_RANKING_WEIGHTS };
      const defaultMinLessons = POLICY_DEFAULTS.minLessonsForReview;
      const result = await rankingService.updateRankingConfigAndRecalculate(
        defaultWeights,
        defaultMinLessons,
      );
      setDraftWeights({ ...result.config.rankingWeights });
      setDraftMinLessons(result.config.minLessonsForReview);
      setLeaderboard(result.leaderboard);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Restored default PO-03 Bayesian weights (35/25/15/15/10, C=4.2, m=5) and recalculated leaderboard.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Could not restore defaults.',
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleConfirmHideReview(e: FormEvent) {
    e.preventDefault();
    if (!user || !hideTarget) return;

    setModeratingId(hideTarget.feedback.id);
    setBanner(null);
    try {
      await feedbackService.moderateFeedback(
        hideTarget.feedback.id,
        user.id,
        'HIDE',
        hideNote || 'Hidden from public ranking due to moderation policy.',
      );
      setHideTarget(null);
      setHideNote('');
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Review hidden from public ratings and Bayesian scores recalculated. Completed lesson records remain completely intact.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Failed to hide review.',
      });
    } finally {
      setModeratingId(null);
    }
  }

  async function handleQuickModerate(
    feedbackId: string,
    action: 'RESTORE' | 'DISMISS_FLAG',
  ) {
    if (!user) return;
    setModeratingId(feedbackId);
    setBanner(null);
    try {
      await feedbackService.moderateFeedback(feedbackId, user.id, action);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text:
          action === 'RESTORE'
            ? 'Review restored to public visibility and Bayesian scores recalculated.'
            : 'Flag dismissed and review kept published.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Moderation action failed.',
      });
    } finally {
      setModeratingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
          Ranking Governance, Simulator &amp; Moderation
        </h2>
        <p className="text-sm text-text-secondary mt-0.5">
          Tune Bayesian weights (PO-03 / FR-043), audit anti-gaming resilience against synthetic
          profiles (FR-045), and moderate flagged parent feedback (FR-037).
        </p>
      </div>

      {banner && (
        <Alert
          variant={banner.variant}
          action={
            <Button variant="ghost" size="sm" onClick={() => setBanner(null)}>
              Dismiss
            </Button>
          }
        >
          {banner.text}
        </Alert>
      )}

      {/* 3 Governance Tabs */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3"
        role="tablist"
        aria-label="Ranking governance sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'CONFIG'}
          onClick={() => setActiveTab('CONFIG')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'CONFIG'
              ? 'bg-brand-700 text-white shadow-xs'
              : 'bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary',
          )}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Formula Weights &amp; Live Leaderboard</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'SIMULATOR'}
          onClick={() => setActiveTab('SIMULATOR')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'SIMULATOR'
              ? 'bg-brand-700 text-white shadow-xs'
              : 'bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary',
          )}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Anti-Gaming Simulator</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'MODERATION'}
          onClick={() => setActiveTab('MODERATION')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'MODERATION'
              ? 'bg-brand-700 text-white shadow-xs'
              : 'bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary',
          )}
        >
          <Flag className="h-4 w-4" aria-hidden="true" />
          <span>Moderation Queue</span>
          <Badge variant={moderationCounts.flagged > 0 ? 'danger' : 'neutral'}>
            {moderationCounts.flagged} Flagged
          </Badge>
        </button>
      </div>

      {/* TAB 1: FORMULA WEIGHTS & LIVE LEADERBOARD */}
      {activeTab === 'CONFIG' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Weight Sliders Card */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <div>
                  <CardTitle>Composite Ranking Formula Weights (w1–w5)</CardTitle>
                  <CardDescription>
                    Weights must sum to exactly 100% before recalculating live tutor standings
                  </CardDescription>
                </div>
                <Badge variant={isWeightSumValid ? 'verified' : 'danger'}>
                  Total: {weightPercentSum}%
                </Badge>
              </CardHeader>

              <CardContent className="space-y-4">
                {WEIGHT_FIELDS.map((field) => {
                  const pctValue = Math.round(draftWeights[field.key] * 100);
                  return (
                    <div
                      key={field.key}
                      className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs sm:text-sm font-semibold text-text-primary">
                            <span className="font-mono text-brand-700 mr-1.5">{field.code}</span>
                            {field.label}
                          </p>
                          <p className="text-[11px] text-text-secondary">{field.description}</p>
                        </div>
                        <span className="font-display text-base font-extrabold text-brand-900 tabular-nums shrink-0">
                          {pctValue}%
                        </span>
                      </div>

                      <input
                        type="range"
                        aria-label={`${field.label} percentage`}
                        min={0}
                        max={100}
                        step={5}
                        value={pctValue}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) / 100;
                          setDraftWeights((prev) => ({
                            ...prev,
                            [field.key]: nextVal,
                          }));
                        }}
                        className="w-full accent-brand-700 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Bayesian Prior + Policy Gate Card */}
            <Card className="lg:col-span-5 flex flex-col justify-between">
              <div className="space-y-4">
                <CardHeader>
                  <div>
                    <CardTitle>Bayesian Smoothing &amp; Feedback Gate</CardTitle>
                    <CardDescription>
                      Configure prior mean C, minimum reviews m, and verified lesson gate (PO-03)
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Prior Mean C */}
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-text-primary">
                          Bayesian Prior Mean (C)
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          Neutral anchor rating pulled toward until volume reaches m
                        </p>
                      </div>
                      <span className="font-display text-base font-extrabold text-brand-900 tabular-nums">
                        {draftWeights.priorMeanC.toFixed(1)}★
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Bayesian prior mean C"
                      min={1.0}
                      max={5.0}
                      step={0.1}
                      value={draftWeights.priorMeanC}
                      onChange={(e) =>
                        setDraftWeights((prev) => ({
                          ...prev,
                          priorMeanC: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-brand-700 cursor-pointer"
                    />
                  </div>

                  {/* Minimum Reviews Threshold m */}
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-text-primary">
                          Min Review Threshold (m)
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          Higher m dampens 1-review 5.0★ gaming attempts more strongly
                        </p>
                      </div>
                      <span className="font-display text-base font-extrabold text-brand-900 tabular-nums">
                        {draftWeights.minReviewsM}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Minimum review threshold m"
                      min={0}
                      max={20}
                      step={1}
                      value={draftWeights.minReviewsM}
                      onChange={(e) =>
                        setDraftWeights((prev) => ({
                          ...prev,
                          minReviewsM: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-brand-700 cursor-pointer"
                    />
                  </div>

                  {/* PO-03 Min Lessons For Review */}
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-text-primary">
                          Min Completed Lessons for Review (PO-03)
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          Minimum lessons required before parent feedback unlocks (FR-035)
                        </p>
                      </div>
                      <span className="font-display text-base font-extrabold text-brand-900 tabular-nums">
                        {draftMinLessons}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Minimum completed lessons before review"
                      min={1}
                      max={10}
                      step={1}
                      value={draftMinLessons}
                      onChange={(e) => setDraftMinLessons(Number(e.target.value))}
                      className="w-full accent-brand-700 cursor-pointer"
                    />
                  </div>

                  {!isWeightSumValid && (
                    <Alert variant="danger" title="Weight Sum Must Equal 100%">
                      Currently {weightPercentSum}%. Adjust sliders so w1 + w2 + w3 + w4 + w5 = 100%.
                    </Alert>
                  )}
                </CardContent>
              </div>

              <div className="pt-4 mt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetDefaults}
                  disabled={savingConfig}
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                >
                  Reset to Defaults
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={savingConfig}
                  disabled={!isWeightSumValid}
                  onClick={handleSaveAndRecalculate}
                  leftIcon={<Save className="h-4 w-4" />}
                >
                  Save &amp; Recalculate Rankings
                </Button>
              </div>
            </Card>
          </div>

          {/* Live Verified Tutor Leaderboard */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-accent-500" aria-hidden="true" />
                  Live Verified Tutor Leaderboard
                </CardTitle>
                <CardDescription>
                  Sorted deterministically by Composite Overall Score across all verified tutors
                </CardDescription>
              </div>
              <Badge variant="verified">{leaderboard.length} Verified Tutors</Badge>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[680px]">
                  <thead className="bg-surface-canvas border-b border-border-subtle text-xs font-semibold text-text-secondary">
                    <tr>
                      <th className="py-3 px-3">Rank</th>
                      <th className="py-3 px-3">Verified Tutor</th>
                      <th className="py-3 px-3 text-right">Composite</th>
                      <th className="py-3 px-3 text-right">Bayesian (w1)</th>
                      <th className="py-3 px-3 text-right">Completion (w2)</th>
                      <th className="py-3 px-3 text-right">Punctuality (w3)</th>
                      <th className="py-3 px-3 text-right">Progress Δ (w4)</th>
                      <th className="py-3 px-3 text-right">Consistency (w5)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle bg-surface-card">
                    {leaderboard.map(({ tutor, score }) => (
                      <tr key={tutor.id} className="hover:bg-surface-canvas/60 transition-colors">
                        <td className="py-3 px-3">
                          <Badge variant={score.rankPosition === 1 ? 'pending' : 'neutral'}>
                            #{score.rankPosition}
                          </Badge>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-text-primary">{tutor.fullName}</p>
                          <p className="text-[11px] text-text-secondary">
                            {score.completedLessonsCount} lessons • {score.verifiedReviewsCount}{' '}
                            reviews
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-display font-extrabold text-brand-900 tabular-nums">
                          {score.overallScore.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {score.componentScores.bayesianRating.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {score.componentScores.completionReliability.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {score.componentScores.punctualityRate.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-status-verified">
                          {score.componentScores.studentProgressDelta.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {score.componentScores.profileConsistency.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: ANTI-GAMING VERIFICATION SIMULATOR */}
      {activeTab === 'SIMULATOR' && (
        <div className="space-y-5">
          <Alert
            variant="info"
            title="Live Synthetic Anti-Gaming Verification (FR-045 / Guideline Sec 9)"
          >
            This simulator tests your current draft weights (
            <strong>
              {Math.round(draftWeights.w1BayesianRating * 100)}/
              {Math.round(draftWeights.w2Completion * 100)}/
              {Math.round(draftWeights.w3Punctuality * 100)}/
              {Math.round(draftWeights.w4ProgressDelta * 100)}/
              {Math.round(draftWeights.w5Consistency * 100)}
            </strong>
            , C={draftWeights.priorMeanC.toFixed(1)}, m={draftWeights.minReviewsM}) against four
            adversarial &amp; benchmark tutor archetypes in real time.
          </Alert>

          {/* 3 Anti-Gaming Invariant Assertion Pills */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                passed: simulation.assertions.veteranOutranksOneReview,
                title: 'Veteran > 1-Review 5.0★',
                detail: '25-review 4.8★ veteran outranks 1-review 5.0★ gaming attempt',
              },
              {
                passed: simulation.assertions.veteranOutranksUnreliable,
                title: 'Veteran > Unreliable High-Volume',
                detail: 'Frequent <24h cancellations & lateness penalize 40-review tutor',
              },
              {
                passed: simulation.assertions.growthSpecialistRewarded,
                title: 'Low-Baseline High-Growth Rewarded',
                detail: '+24% baseline-adjusted student growth outranks gaming/unreliable tutors',
              },
            ].map((inv) => (
              <Card
                key={inv.title}
                className={cn(
                  inv.passed
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-red-200 bg-red-50/40',
                )}
              >
                <div className="flex items-start gap-2.5">
                  {inv.passed ? (
                    <CheckCircle2
                      className="h-5 w-5 text-status-verified shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="h-5 w-5 text-status-danger shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-text-primary">
                        {inv.title}
                      </span>
                      <Badge variant={inv.passed ? 'verified' : 'danger'}>
                        {inv.passed ? 'PASS' : 'WARN'}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">{inv.detail}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Synthetic Ranked Table */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Synthetic Tutor Archetypes Comparison</CardTitle>
                <CardDescription>
                  Adjust sliders on the Formula Weights tab to observe how each archetype responds
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[700px]">
                  <thead className="bg-surface-canvas border-b border-border-subtle text-xs font-semibold text-text-secondary">
                    <tr>
                      <th className="py-3 px-3">Sim Rank</th>
                      <th className="py-3 px-3">Synthetic Archetype</th>
                      <th className="py-3 px-3 text-right">Composite</th>
                      <th className="py-3 px-3 text-right">Bayesian</th>
                      <th className="py-3 px-3 text-right">Completion</th>
                      <th className="py-3 px-3 text-right">Punctuality</th>
                      <th className="py-3 px-3 text-right">Progress Δ</th>
                      <th className="py-3 px-3 text-right">Consistency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle bg-surface-card">
                    {simulation.rows.map((row) => (
                      <tr key={row.profile.id}>
                        <td className="py-3 px-3">
                          <Badge
                            variant={
                              row.rank === 1
                                ? 'verified'
                                : row.profile.id === 'syn_unreliable'
                                  ? 'danger'
                                  : 'neutral'
                            }
                          >
                            #{row.rank}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 max-w-[260px]">
                          <p className="font-semibold text-text-primary">{row.profile.name}</p>
                          <p className="text-[11px] text-text-secondary leading-snug mt-0.5">
                            {row.profile.description}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-display font-extrabold text-brand-900 tabular-nums">
                          {row.overallScore.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {row.componentScores.bayesianRating.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {row.componentScores.completionReliability.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {row.componentScores.punctualityRate.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold">
                          {row.componentScores.studentProgressDelta.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {row.componentScores.profileConsistency.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: PARENT FEEDBACK MODERATION QUEUE */}
      {activeTab === 'MODERATION' && (
        <div className="space-y-5">
          {/* Safeguarding Policy Banner */}
          <Alert
            variant="info"
            icon={<ShieldCheck className="h-5 w-5" />}
            title="Safeguarding & Audit Integrity Rule (FR-037)"
          >
            Hiding a review removes abusive text and excludes it from rating calculations without
            altering verified lesson or attendance records.
          </Alert>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['FLAGGED', `Flagged Only (${moderationCounts.flagged})`],
                ['ALL', `All Reviews (${moderationCounts.all})`],
                ['HIDDEN', `Hidden (${moderationCounts.hidden})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModerationFilter(key)}
                aria-pressed={moderationFilter === key}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  moderationFilter === key
                    ? 'border-brand-700 bg-brand-700 text-white'
                    : 'border-border-subtle bg-surface-card text-text-secondary hover:text-text-primary',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredModerationItems.length === 0 ? (
            <EmptyState
              icon={Flag}
              title="No Reviews in This Filter"
              description={
                moderationFilter === 'FLAGGED'
                  ? 'All flagged parent reviews have been moderated. Switch to All Reviews to inspect published evaluations.'
                  : 'No parent feedback entries match this moderation filter.'
              }
            />
          ) : (
            <div className="space-y-4">
              {filteredModerationItems.map((item) => {
                const { feedback } = item;
                const isBusy = moderatingId === feedback.id;
                const statusBadge = feedback.isHiddenByAdmin ? (
                  <Badge variant="danger" icon={<EyeOff className="h-3 w-3" />}>
                    Hidden by Admin
                  </Badge>
                ) : feedback.isFlagged ? (
                  <Badge variant="pending" icon={<Flag className="h-3 w-3" />}>
                    Flagged
                  </Badge>
                ) : (
                  <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                    Published
                  </Badge>
                );

                return (
                  <Card
                    key={feedback.id}
                    className={cn(
                      feedback.isFlagged && !feedback.isHiddenByAdmin && 'border-amber-300',
                      feedback.isHiddenByAdmin && 'border-red-200 bg-red-50/20',
                    )}
                  >
                    <CardHeader className="flex-col sm:flex-row sm:items-start">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {statusBadge}
                          <Badge variant="neutral">
                            {item.bookingCompletedLessons} completed lessons (preserved)
                          </Badge>
                          <span className="text-xs text-text-secondary">
                            {formatEatDateTime(feedback.updatedAt)}
                          </span>
                        </div>
                        <CardTitle className="text-base pt-0.5">
                          Tutor: {item.tutorName} • Parent: {item.parentName}
                        </CardTitle>
                        <CardDescription>Student: {item.studentName}</CardDescription>
                      </div>

                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-accent-100 px-3 py-1.5 shrink-0">
                        <Star className="h-4 w-4 fill-accent-500 text-accent-500" />
                        <span className="font-display text-base font-extrabold text-amber-950 tabular-nums">
                          {item.averageRating.toFixed(1)}
                        </span>
                        <span className="text-xs text-amber-900">/ 5.0</span>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5">
                        <p className="text-sm text-text-primary leading-relaxed">
                          &ldquo;{feedback.comment}&rdquo;
                        </p>
                      </div>

                      {feedback.flagReason && (
                        <Alert variant="warning" title="Flagged Reason">
                          {feedback.flagReason}
                        </Alert>
                      )}

                      {feedback.moderationNote && (
                        <p className="text-xs text-text-secondary">
                          <strong className="text-text-primary">Admin Moderation Note:</strong>{' '}
                          {feedback.moderationNote}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 pt-1">
                        <StarRatingInput
                          label="Effectiveness"
                          value={feedback.ratings.effectiveness}
                          readOnly
                          size="sm"
                        />
                        <StarRatingInput
                          label="Punctuality"
                          value={feedback.ratings.punctuality}
                          readOnly
                          size="sm"
                        />
                        <StarRatingInput
                          label="Communication"
                          value={feedback.ratings.communication}
                          readOnly
                          size="sm"
                        />
                        <StarRatingInput
                          label="Professionalism"
                          value={feedback.ratings.professionalism}
                          readOnly
                          size="sm"
                        />
                        <StarRatingInput
                          label="Engagement"
                          value={feedback.ratings.engagement}
                          readOnly
                          size="sm"
                        />
                        <StarRatingInput
                          label="Improvement"
                          value={feedback.ratings.improvement}
                          readOnly
                          size="sm"
                        />
                      </div>

                      <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-end gap-2">
                        {feedback.isFlagged && !feedback.isHiddenByAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={isBusy}
                            onClick={() => handleQuickModerate(feedback.id, 'DISMISS_FLAG')}
                          >
                            Dismiss Flag
                          </Button>
                        )}

                        {feedback.isHiddenByAdmin ? (
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={isBusy}
                            leftIcon={<Eye className="h-4 w-4" />}
                            onClick={() => handleQuickModerate(feedback.id, 'RESTORE')}
                          >
                            Restore Review
                          </Button>
                        ) : (
                          <Button
                            variant="danger"
                            size="sm"
                            isLoading={isBusy}
                            leftIcon={<EyeOff className="h-4 w-4" />}
                            onClick={() => {
                              setHideTarget(item);
                              setHideNote(
                                item.feedback.flagReason
                                  ? `Moderation action: ${item.feedback.flagReason}`
                                  : '',
                              );
                            }}
                          >
                            Hide Review
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Hide Review Note Modal */}
      <Modal
        isOpen={Boolean(hideTarget)}
        onClose={() => setHideTarget(null)}
        size="sm"
        title="Hide Review from Public Scoring"
        description="Hiding this review excludes it from the tutor's Bayesian rating while leaving verified lesson counts untouched."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setHideTarget(null)}
              disabled={Boolean(moderatingId)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="hide-review-form"
              variant="danger"
              isLoading={Boolean(moderatingId)}
            >
              Confirm Hide Review
            </Button>
          </>
        }
      >
        <form id="hide-review-form" onSubmit={handleConfirmHideReview} className="space-y-3">
          <Textarea
            label="Admin Moderation Note"
            rows={3}
            placeholder="Record audit note for hiding this review..."
            value={hideNote}
            onChange={(e) => setHideNote(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
