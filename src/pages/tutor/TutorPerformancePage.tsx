import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Flag,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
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
import { useAuth } from '@/context/AuthContext';
import { formatEatDate } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { configService, feedbackService, rankingService } from '@/services';
import type { AnonymizedTutorFeedback } from '@/services/interfaces/feedbackService';
import type { ParentFeedback, SystemConfig, TutorProfile, TutorScore } from '@/types/domain';

export function TutorPerformancePage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tutor, setTutor] = useState<TutorProfile | null>(null);
  const [score, setScore] = useState<TutorScore | null>(null);
  const [totalVerifiedTutors, setTotalVerifiedTutors] = useState(0);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [reviews, setReviews] = useState<AnonymizedTutorFeedback[]>([]);
  const [dimensionAverages, setDimensionAverages] = useState<ParentFeedback['ratings'] | null>(
    null,
  );
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  // Flag review modal state
  const [flagTarget, setFlagTarget] = useState<AnonymizedTutorFeedback | null>(null);
  const [flagReason, setFlagReason] = useState('');
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagSubmitting, setFlagSubmitting] = useState(false);

  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null);

  const hydratePerformance = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [scoreDetail, sysConfig, fbResult, taxMaps] = await Promise.all([
        rankingService.getTutorScoreDetail(user.id),
        configService.getSystemConfig(),
        feedbackService.getAnonymizedFeedbackForTutor(user.id),
        loadTaxonomyMaps(),
      ]);

      setTutor(scoreDetail?.tutor ?? null);
      setScore(scoreDetail?.score ?? null);
      setTotalVerifiedTutors(scoreDetail?.totalVerifiedTutors ?? 0);
      setConfig(sysConfig);
      setReviews(fbResult.reviews);
      setDimensionAverages(fbResult.dimensionAverages);
      setTaxonomy(taxMaps);
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to load performance standing.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    hydratePerformance();
  }, [hydratePerformance, dataVersion]);

  async function handleSubmitFlag(e: FormEvent) {
    e.preventDefault();
    if (!user || !flagTarget) return;

    setFlagError(null);
    setFlagSubmitting(true);
    try {
      await feedbackService.flagFeedback(flagTarget.id, user.id, flagReason);
      setFlagTarget(null);
      setFlagReason('');
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Review flagged for Platform Administrator moderation. Underlying lesson logs remain unchanged.',
      });
    } catch (err) {
      setFlagError(err instanceof Error ? err.message : 'Could not flag review.');
    } finally {
      setFlagSubmitting(false);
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

  if (!tutor) {
    return (
      <Alert variant="warning" title="Tutor Profile Not Found">
        No tutor profile is associated with this account.
      </Alert>
    );
  }

  const weights = config?.rankingWeights;

  const breakdownRows = score
    ? [
        {
          label: 'Bayesian Parent Rating',
          weightPct: weights ? Math.round(weights.w1BayesianRating * 100) : 35,
          value: score.componentScores.bayesianRating,
          hint: 'Smoothed toward prior mean to prevent 1-review rating manipulation',
          barColor: 'bg-accent-500',
        },
        {
          label: 'Lesson Completion Reliability',
          weightPct: weights ? Math.round(weights.w2Completion * 100) : 25,
          value: score.componentScores.completionReliability,
          hint: 'Completed sessions vs tutor cancellations and <24h late cancellations',
          barColor: 'bg-status-verified',
        },
        {
          label: 'Punctuality Rate',
          weightPct: weights ? Math.round(weights.w3Punctuality * 100) : 15,
          value: score.componentScores.punctualityRate,
          hint: 'Derived from verified lesson attendance & punctuality timestamps',
          barColor: 'bg-brand-700',
        },
        {
          label: 'Baseline-Adjusted Student Progress Delta',
          weightPct: weights ? Math.round(weights.w4ProgressDelta * 100) : 15,
          value: score.componentScores.studentProgressDelta,
          hint: 'Measures student mastery & assessment growth relative to starting baseline (FR-044)',
          barColor: 'bg-status-info',
        },
        {
          label: 'Profile & Teaching Consistency',
          weightPct: weights ? Math.round(weights.w5Consistency * 100) : 10,
          value: score.componentScores.profileConsistency,
          hint: 'Verified credentials, complete schedule availability, and active reporting',
          barColor: 'bg-brand-600',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
          Performance Score &amp; Anonymized Reviews
        </h2>
        <p className="text-sm text-text-secondary mt-0.5">
          Inspect your anti-gaming Bayesian standing, component metrics, and anonymized parent
          feedback (FR-038 – FR-045).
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

      {/* Pending / Unverified Explanation */}
      {tutor.verificationStatus !== 'VERIFIED' || !score ? (
        <Alert
          variant="warning"
          title={
            tutor.verificationStatus === 'PENDING'
              ? 'Performance Scoring Pending Verification'
              : 'Verification Action Required'
          }
          icon={<Clock className="h-5 w-5" />}
          action={
            <Link to="/tutor/profile">
              <Button size="sm" variant="outline">
                Go to Profile &amp; Credentials
              </Button>
            </Link>
          }
        >
          {tutor.verificationStatus === 'PENDING'
            ? 'Your academic credentials are currently awaiting Administrator verification. Once approved, your Bayesian composite standing and discovery rank will activate automatically.'
            : tutor.rejectionReason ??
              'Please update your credentials in Profile & Credentials for Administrator approval.'}
        </Alert>
      ) : (
        <>
          {/* Composite Standing Hero Card */}
          <Card className="border-brand-700/20 bg-gradient-to-br from-brand-50 via-surface-card to-surface-card">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="verified" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                    Verified Tutor Standing
                  </Badge>
                  <Badge variant="pending" icon={<Award className="h-3.5 w-3.5" />}>
                    Rank #{score.rankPosition} of {totalVerifiedTutors} Verified Tutors
                  </Badge>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="font-display text-4xl sm:text-5xl font-extrabold text-brand-900 tabular-nums">
                    {score.overallScore.toFixed(1)}
                  </span>
                  <span className="text-base font-semibold text-text-secondary">/ 100 Composite</span>
                </div>
                <p className="text-xs sm:text-sm text-text-secondary max-w-xl">
                  Calculated deterministically using the platform&apos;s anti-gaming Bayesian
                  scoring engine across verified lessons, punctuality logs, baseline-adjusted student
                  growth, and parent reviews.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 shrink-0">
                <div className="rounded-xl border border-border-subtle bg-surface-card px-4 py-3 text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                    Completed Lessons
                  </p>
                  <p className="font-display text-2xl font-extrabold text-text-primary mt-1 tabular-nums">
                    {score.completedLessonsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border-subtle bg-surface-card px-4 py-3 text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                    Verified Reviews
                  </p>
                  <p className="font-display text-2xl font-extrabold text-text-primary mt-1 tabular-nums">
                    {score.verifiedReviewsCount}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* 5-Component Score Breakdown Card */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  5-Component Score Breakdown
                </CardTitle>
                <CardDescription>
                  Live policy weights governed by Platform Administrators (PO-03 / FR-043)
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="space-y-4">
                {breakdownRows.map((row) => (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-text-primary">{row.label}</span>
                        <Badge variant="neutral">Weight {row.weightPct}%</Badge>
                      </div>
                      <span className="font-display font-bold text-text-primary tabular-nums">
                        {row.value.toFixed(1)} / 100
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${row.barColor}`}
                        style={{ width: `${Math.min(100, Math.max(0, row.value))}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-text-secondary">{row.hint}</p>
                  </div>
                ))}
              </div>

              {weights && (
                <div className="rounded-xl border border-brand-700/20 bg-brand-50 p-3.5 flex items-start gap-2.5">
                  <Sparkles className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs text-brand-900 leading-relaxed">
                    <strong>Anti-Gaming Fairness Guarantee (FR-044 / FR-045):</strong> Parent
                    ratings are Bayesian-smoothed toward the platform prior{' '}
                    <strong>C = {weights.priorMeanC.toFixed(1)}★</strong> with minimum review
                    threshold <strong>m = {weights.minReviewsM}</strong>, preventing single-review
                    manipulation. Progress Delta rewards measurable improvement from each
                    student&apos;s diagnostic baseline rather than raw starting grades.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Anonymized Parent Feedback Section */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-status-verified" aria-hidden="true" />
              Anonymized Verified Parent Reviews
            </CardTitle>
            <CardDescription>
              Parent identities remain strictly confidential; only verified lesson evaluations are
              displayed (Guideline Sec 3 / RBAC).
            </CardDescription>
          </div>
          <Badge variant="neutral">{reviews.length} Published</Badge>
        </CardHeader>

        <CardContent className="space-y-5">
          {dimensionAverages && (
            <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                6-Dimension Average Strip (Visible Platform Reviews)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {(
                  [
                    ['Effectiveness', dimensionAverages.effectiveness],
                    ['Punctuality', dimensionAverages.punctuality],
                    ['Communication', dimensionAverages.communication],
                    ['Professionalism', dimensionAverages.professionalism],
                    ['Engagement', dimensionAverages.engagement],
                    ['Improvement', dimensionAverages.improvement],
                  ] as const
                ).map(([label, avg]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-border-subtle bg-surface-card p-2.5 text-center"
                  >
                    <p className="text-[11px] font-medium text-text-secondary">{label}</p>
                    <p className="font-display text-base font-extrabold text-brand-900 mt-0.5 inline-flex items-center justify-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-accent-500 text-accent-500" />
                      <span>{avg.toFixed(1)}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {reviews.length === 0 ? (
            <EmptyState
              icon={Star}
              title="No Live Reviews Displayed Yet"
              description="Once parents complete the minimum required lessons and submit verified feedback, anonymized evaluations will appear here."
            />
          ) : (
            <div className="space-y-3.5">
              {reviews.map((rev) => {
                const currName =
                  taxonomy.curriculumMap.get(rev.curriculumId)?.code ?? 'Curriculum';
                const subjName = taxonomy.subjectMap.get(rev.subjectId)?.name ?? 'Tutoring';

                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="verified">
                          Verified Parent • {currName} {subjName}
                        </Badge>
                        {rev.isFlagged && (
                          <Badge variant="pending">Flagged for Admin Review</Badge>
                        )}
                        <span className="text-xs text-text-secondary">
                          {formatEatDate(rev.updatedAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-accent-100 border border-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950">
                          <Star className="h-3.5 w-3.5 fill-accent-500 text-accent-500" />
                          {rev.averageRating.toFixed(1)} / 5.0
                        </span>

                        {!rev.isFlagged && (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Flag className="h-3.5 w-3.5 text-status-danger" />}
                            onClick={() => {
                              setFlagTarget(rev);
                              setFlagReason('');
                              setFlagError(null);
                            }}
                          >
                            Flag Review
                          </Button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-text-primary leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 pt-2 border-t border-border-subtle">
                      <StarRatingInput
                        label="Effectiveness"
                        value={rev.ratings.effectiveness}
                        readOnly
                        size="sm"
                      />
                      <StarRatingInput
                        label="Punctuality"
                        value={rev.ratings.punctuality}
                        readOnly
                        size="sm"
                      />
                      <StarRatingInput
                        label="Communication"
                        value={rev.ratings.communication}
                        readOnly
                        size="sm"
                      />
                      <StarRatingInput
                        label="Professionalism"
                        value={rev.ratings.professionalism}
                        readOnly
                        size="sm"
                      />
                      <StarRatingInput
                        label="Engagement"
                        value={rev.ratings.engagement}
                        readOnly
                        size="sm"
                      />
                      <StarRatingInput
                        label="Improvement"
                        value={rev.ratings.improvement}
                        readOnly
                        size="sm"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Flag Review Modal (FR-037) */}
      <Modal
        isOpen={Boolean(flagTarget)}
        onClose={() => setFlagTarget(null)}
        size="sm"
        title="Flag Review for Admin Moderation"
        description="Submit a clear reason if this review contains abusive remarks or off-topic content unrelated to teaching (FR-037)."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setFlagTarget(null)}
              disabled={flagSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="flag-review-form"
              variant="danger"
              isLoading={flagSubmitting}
            >
              Submit Flag
            </Button>
          </>
        }
      >
        <form id="flag-review-form" onSubmit={handleSubmitFlag} className="space-y-3">
          {flagError && <Alert variant="danger">{flagError}</Alert>}
          <Textarea
            label="Moderation Reason"
            required
            rows={3}
            placeholder="Explain why an Administrator should inspect this review (minimum 8 characters)..."
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
