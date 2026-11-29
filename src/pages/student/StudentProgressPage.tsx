import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, Lightbulb, Sparkles, TrendingUp } from 'lucide-react';
import { NonClinicalDisclaimerBanner } from '@/components/shared/NonClinicalDisclaimerBanner';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { progressService } from '@/services';
import type { StudentAnalyticsSummary } from '@/services/interfaces/progressService';

const ProgressChartsPanel = lazy(() => import('@/components/charts/ProgressChartsPanel'));

export function StudentProgressPage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<StudentAnalyticsSummary | null>(null);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function hydrateStudentProgress() {
      if (!user) return;
      setLoading(true);
      setError(null);
      try {
        const [analytics, taxMaps] = await Promise.all([
          progressService.getStudentAnalyticsForStudent(user.id),
          loadTaxonomyMaps(),
        ]);
        if (active) {
          setSummary(analytics);
          setTaxonomy(taxMaps);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load your progress summary.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateStudentProgress();
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  const firstName = user?.fullName.split(' ')[0] ?? 'Student';

  const milestoneMessage = useMemo(() => {
    if (!summary || summary.totalReports === 0) {
      return `Keep going, ${firstName}! Your upcoming tutoring sessions and study milestones will appear right here.`;
    }
    if (
      summary.baselineAssessment !== null &&
      summary.latestAssessment !== null &&
      summary.latestAssessment > summary.baselineAssessment
    ) {
      const gain = summary.latestAssessment - summary.baselineAssessment;
      return `Great progress, ${firstName}! You improved by +${gain}% since your baseline report.`;
    }
    if (summary.masteryDelta !== null && summary.masteryDelta > 0) {
      return `Great progress, ${firstName}! Your subject mastery improved by +${summary.masteryDelta} level${summary.masteryDelta === 1 ? '' : 's'} since your baseline report.`;
    }
    return `You have ${summary.totalReports} learning report${summary.totalReports === 1 ? '' : 's'} logged. Keep building steady momentum with your tutor!`;
  }, [summary, firstName]);

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="danger" title="Could Not Load Progress">
        {error}
      </Alert>
    );
  }

  if (!summary) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="Student Profile Not Linked"
        description="Ask your parent to verify your student login linkage in My Children."
      />
    );
  }

  const latestReport = summary.reports[summary.reports.length - 1] ?? null;

  return (
    <div className="space-y-6">
      {/* Calm, Encouraging Student Milestone Banner */}
      <div className="rounded-2xl border border-[#047857]/20 bg-gradient-to-r from-[#ECFDF5] via-brand-50 to-surface-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="student" icon={<Sparkles className="h-3.5 w-3.5" />}>
                Learning Milestones
              </Badge>
              {summary.latestMastery !== null && (
                <Badge variant="verified" icon={<Award className="h-3.5 w-3.5" />}>
                  Current Mastery: {summary.latestMastery} / 5
                </Badge>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              {milestoneMessage}
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary">
              Read-only summary of your topic mastery, completed lessons, and tutor study tips.
            </p>
          </div>
        </div>
      </div>

      {/* Lazy-Loaded Recharts Progress & Attendance Charts */}
      <Suspense fallback={<SkeletonCard />}>
        <ProgressChartsPanel
          summary={summary}
          subjectMap={taxonomy.subjectMap}
          studentFriendly
        />
      </Suspense>

      {/* Current Study Focus Highlight */}
      {latestReport && (
        <Card className="border-brand-700/20 bg-brand-50/40">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-100 text-accent-600">
                <Lightbulb className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>Your Latest Tutor Study Tip</CardTitle>
                <CardDescription>
                  From {latestReport.tutorName} •{' '}
                  {taxonomy.subjectMap.get(latestReport.subjectId)?.name ?? 'Subject'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium text-text-primary leading-relaxed">
              {latestReport.report.recommendations}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Mandatory Non-Clinical Educational Disclaimer */}
      <NonClinicalDisclaimerBanner />

      {/* Recent Progress Reports (Read-Only) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-text-primary">
              Recent Study Reports
            </h3>
            <p className="text-xs text-text-secondary">
              Topics mastered and next study goals shared by your tutor
            </p>
          </div>
          <Badge variant="neutral">{summary.reports.length} Total</Badge>
        </div>

        {summary.reports.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No Study Reports Yet"
            description="Once your tutor submits your first progress report, your mastery milestones and study tips will appear here."
          />
        ) : (
          <div className="space-y-3.5">
            {[...summary.reports].reverse().map((item) => {
              const { report } = item;
              const subjectName = taxonomy.subjectMap.get(item.subjectId)?.name ?? 'Subject';

              return (
                <Card key={report.id}>
                  <CardHeader className="flex-col sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="brand">{subjectName}</Badge>
                        {report.isBaseline && <Badge variant="pending">Starting Baseline</Badge>}
                        <span className="text-xs text-text-secondary">
                          {report.periodStart} → {report.periodEnd}
                        </span>
                      </div>
                      <CardTitle className="text-base">{report.topicsCovered}</CardTitle>
                      <CardDescription>Tutor: {item.tutorName}</CardDescription>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <Badge variant="verified">Mastery {report.masteryScore} / 5</Badge>
                      {typeof report.assessmentPercent === 'number' && (
                        <Badge variant="info">Score {report.assessmentPercent}%</Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                        What Went Well
                      </p>
                      <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                        {report.areasOfImprovement}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-status-verified">
                        Study Tips for Next Week
                      </p>
                      <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                        {report.recommendations}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
