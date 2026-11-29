import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Lock,
  MessageSquarePlus,
  Printer,
  Star,
  TrendingUp,
} from 'lucide-react';
import { VerifiedFeedbackModal } from '@/components/parent/VerifiedFeedbackModal';
import { NonClinicalDisclaimerBanner } from '@/components/shared/NonClinicalDisclaimerBanner';
import { StarRatingInput } from '@/components/shared/StarRatingInput';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime } from '@/lib/dateUtils';
import { getFeedbackAverageRating } from '@/lib/rankingEngine';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { feedbackService, progressService, studentService } from '@/services';
import type { FeedbackEligibility } from '@/services/interfaces/feedbackService';
import type { StudentAnalyticsSummary } from '@/services/interfaces/progressService';
import type { StudentWithAccountInfo } from '@/services/interfaces/studentService';

const ProgressChartsPanel = lazy(() => import('@/components/charts/ProgressChartsPanel'));

type ParentProgressTab = 'ANALYTICS' | 'FEEDBACK';

export function ParentProgressPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [activeTab, setActiveTab] = useState<ParentProgressTab>('ANALYTICS');

  const [loading, setLoading] = useState(true);
  const [loadingChild, setLoadingChild] = useState(false);
  const [children, setChildren] = useState<StudentWithAccountInfo[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [subjectFilterId, setSubjectFilterId] = useState('');

  const [analytics, setAnalytics] = useState<StudentAnalyticsSummary | null>(null);
  const [eligibilities, setEligibilities] = useState<FeedbackEligibility[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  const [feedbackModalTarget, setFeedbackModalTarget] = useState<FeedbackEligibility | null>(null);
  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null);

  const hydrateInitial = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [studentList, taxMaps, feedbackList] = await Promise.all([
        studentService.getStudentsByParentUserId(user.id),
        loadTaxonomyMaps(),
        feedbackService.getFeedbackEligibilitiesForParent(user.id),
      ]);
      setChildren(studentList);
      setTaxonomy(taxMaps);
      setEligibilities(feedbackList);

      const initialChildId =
        selectedStudentId && studentList.some((c) => c.student.id === selectedStudentId)
          ? selectedStudentId
          : studentList[0]?.student.id ?? '';
      setSelectedStudentId(initialChildId);

      if (initialChildId) {
        const summary = await progressService.getStudentAnalyticsForParent(user.id, initialChildId);
        setAnalytics(summary);
      } else {
        setAnalytics(null);
      }
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to load progress analytics.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, selectedStudentId]);

  useEffect(() => {
    hydrateInitial();
  }, [hydrateInitial, dataVersion]);

  async function handleSelectChild(studentId: string) {
    if (!user || studentId === selectedStudentId) return;
    setSelectedStudentId(studentId);
    setSubjectFilterId('');
    setLoadingChild(true);
    try {
      const summary = await progressService.getStudentAnalyticsForParent(user.id, studentId);
      setAnalytics(summary);
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to load child progress.',
      });
    } finally {
      setLoadingChild(false);
    }
  }

  const availableSubjects = useMemo(() => {
    if (!analytics) return [];
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string }> = [];
    for (const item of analytics.reports) {
      if (!seen.has(item.subjectId)) {
        seen.add(item.subjectId);
        list.push({
          id: item.subjectId,
          name: taxonomy.subjectMap.get(item.subjectId)?.name ?? item.subjectId,
        });
      }
    }
    return list;
  }, [analytics, taxonomy.subjectMap]);

  const filteredAnalytics = useMemo<StudentAnalyticsSummary | null>(() => {
    if (!analytics) return null;
    if (!subjectFilterId) return analytics;

    const filteredReports = analytics.reports.filter((r) => r.subjectId === subjectFilterId);
    const baseline = filteredReports.find((r) => r.report.isBaseline) ?? filteredReports[0] ?? null;
    const latest = filteredReports[filteredReports.length - 1] ?? null;

    const latestMastery = latest ? latest.report.masteryScore : null;
    const baselineMastery = baseline ? baseline.report.masteryScore : null;

    return {
      ...analytics,
      totalReports: filteredReports.length,
      latestMastery,
      baselineMastery,
      masteryDelta:
        latestMastery !== null && baselineMastery !== null
          ? latestMastery - baselineMastery
          : null,
      latestAssessment: latest?.report.assessmentPercent ?? null,
      baselineAssessment: baseline?.report.assessmentPercent ?? null,
      reports: filteredReports,
    };
  }, [analytics, subjectFilterId]);

  const selectedChild = useMemo(
    () => children.find((c) => c.student.id === selectedStudentId) ?? null,
    [children, selectedStudentId],
  );

  const unlockedCount = useMemo(
    () => eligibilities.filter((e) => e.isEligible).length,
    [eligibilities],
  );

  const growthLabel = useMemo(() => {
    if (!filteredAnalytics) return '—';
    if (
      filteredAnalytics.latestAssessment !== null &&
      filteredAnalytics.baselineAssessment !== null
    ) {
      const diff = filteredAnalytics.latestAssessment - filteredAnalytics.baselineAssessment;
      return `${diff >= 0 ? '+' : ''}${diff}%`;
    }
    if (filteredAnalytics.masteryDelta !== null) {
      const diff = filteredAnalytics.masteryDelta;
      return `${diff >= 0 ? '+' : ''}${diff} / 5`;
    }
    return 'Baseline';
  }, [filteredAnalytics]);

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
            Progress Reports &amp; Verified Feedback
          </h2>
          <p className="text-sm text-text-secondary mt-0.5">
            Track subject mastery trends, non-clinical classroom engagement, and submit verified
            tutor evaluations (FR-029 – FR-036).
          </p>
        </div>

        {activeTab === 'ANALYTICS' && filteredAnalytics && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="h-4 w-4" />}
            className="print:hidden self-start sm:self-auto"
          >
            Print / Save Summary
          </Button>
        )}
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

      {/* Primary Portal Tabs */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3 print:hidden"
        role="tablist"
        aria-label="Progress and feedback sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ANALYTICS'}
          onClick={() => setActiveTab('ANALYTICS')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'ANALYTICS'
              ? 'bg-brand-700 text-white shadow-xs'
              : 'bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary',
          )}
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          <span>Academic Progress &amp; Charts</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'FEEDBACK'}
          onClick={() => setActiveTab('FEEDBACK')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'FEEDBACK'
              ? 'bg-brand-700 text-white shadow-xs'
              : 'bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary',
          )}
        >
          <Star className="h-4 w-4" aria-hidden="true" />
          <span>Verified Tutor Feedback</span>
          <Badge variant={unlockedCount > 0 ? 'verified' : 'neutral'}>
            {unlockedCount} Unlocked
          </Badge>
        </button>
      </div>

      {/* TAB 1: ACADEMIC PROGRESS & CHARTS */}
      {activeTab === 'ANALYTICS' && (
        <div className="space-y-6">
          {children.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No Child Profiles Found"
              description="Add a child profile in My Children and book a verified tutor to start receiving structured progress reports."
            />
          ) : (
            <>
              {/* Child Selector Pills + Subject Filter */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2" aria-label="Select child">
                  {children.map(({ student }) => {
                    const currCode =
                      taxonomy.curriculumMap.get(student.curriculumId)?.code ?? 'Track';
                    const gradeName =
                      taxonomy.gradeMap.get(student.gradeId)?.name.split('(')[0].trim() ?? '';
                    const isSelected = student.id === selectedStudentId;
                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => handleSelectChild(student.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
                          isSelected
                            ? 'border-brand-700 bg-brand-50 text-brand-900 shadow-xs'
                            : 'border-border-subtle bg-surface-card text-text-secondary hover:text-text-primary',
                        )}
                      >
                        <span>{student.fullName}</span>
                        <span className="text-[11px] font-medium opacity-75">
                          • {currCode === 'ETH_NAT' ? gradeName : currCode}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {availableSubjects.length > 1 && (
                  <div className="w-full md:w-56 print:hidden">
                    <Select
                      aria-label="Filter by subject"
                      value={subjectFilterId}
                      onChange={(e) => setSubjectFilterId(e.target.value)}
                    >
                      <option value="">All Subjects</option>
                      {availableSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>

              {loadingChild || !filteredAnalytics ? (
                <div className="space-y-4">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : (
                <>
                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <Card>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                          Latest Mastery
                        </p>
                        <Award className="h-4 w-4 text-accent-500 shrink-0" aria-hidden="true" />
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">
                        {filteredAnalytics.latestMastery !== null
                          ? `${filteredAnalytics.latestMastery} / 5`
                          : '—'}
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        {filteredAnalytics.baselineMastery !== null
                          ? `Baseline: ${filteredAnalytics.baselineMastery} / 5`
                          : 'Awaiting baseline report'}
                      </p>
                    </Card>

                    <Card className="border-emerald-200 bg-emerald-50/40">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-status-verified">
                          Growth vs Baseline
                        </p>
                        <TrendingUp
                          className="h-4 w-4 text-status-verified shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">
                        {growthLabel}
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        {filteredAnalytics.baselineAssessment !== null &&
                        filteredAnalytics.latestAssessment !== null
                          ? `${filteredAnalytics.baselineAssessment}% → ${filteredAnalytics.latestAssessment}%`
                          : 'Baseline-adjusted progress'}
                      </p>
                    </Card>

                    <Card>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                          Completed Lessons
                        </p>
                        <CalendarCheck
                          className="h-4 w-4 text-brand-700 shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">
                        {filteredAnalytics.attendanceCounts.completed}
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        {filteredAnalytics.attendanceCounts.scheduled} upcoming scheduled
                      </p>
                    </Card>

                    <Card>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                          Reports Received
                        </p>
                        <BookOpen
                          className="h-4 w-4 text-brand-700 shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-2">
                        {filteredAnalytics.totalReports}
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        {selectedChild?.student.fullName ?? 'Student'}
                      </p>
                    </Card>
                  </div>

                  {/* Lazy-Loaded Recharts Analytics Panel */}
                  <Suspense fallback={<SkeletonCard />}>
                    <ProgressChartsPanel
                      summary={filteredAnalytics}
                      subjectMap={taxonomy.subjectMap}
                    />
                  </Suspense>

                  {/* Periodic Reports Timeline */}
                  <section className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-text-primary">
                          Periodic Progress Reports Timeline
                        </h3>
                        <p className="text-xs text-text-secondary">
                          Structured academic feedback and non-clinical engagement observations
                        </p>
                      </div>
                      <Badge variant="neutral">
                        {filteredAnalytics.reports.length}{' '}
                        {filteredAnalytics.reports.length === 1 ? 'Report' : 'Reports'}
                      </Badge>
                    </div>

                    <NonClinicalDisclaimerBanner />

                    {filteredAnalytics.reports.length === 0 ? (
                      <EmptyState
                        icon={ClipboardList}
                        title="No Progress Reports Yet"
                        description="Reports submitted by your child's verified tutor will appear here with mastery trends and study recommendations."
                      />
                    ) : (
                      <div className="space-y-4">
                        {[...filteredAnalytics.reports].reverse().map((item) => {
                          const { report } = item;
                          const subjectName =
                            taxonomy.subjectMap.get(item.subjectId)?.name ?? 'Subject';
                          const currCode =
                            taxonomy.curriculumMap.get(item.curriculumId)?.code ?? '';

                          return (
                            <Card key={report.id}>
                              <CardHeader className="flex-col sm:flex-row sm:items-start">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Badge variant="brand">
                                      {subjectName}
                                      {currCode ? ` (${currCode})` : ''}
                                    </Badge>
                                    {report.isBaseline && (
                                      <Badge variant="pending">Baseline Report</Badge>
                                    )}
                                    <span className="text-xs text-text-secondary">
                                      {report.periodStart} → {report.periodEnd}
                                    </span>
                                  </div>
                                  <CardTitle className="text-base sm:text-lg pt-0.5">
                                    {report.topicsCovered}
                                  </CardTitle>
                                  <CardDescription>
                                    Prepared by <strong>{item.tutorName}</strong>
                                  </CardDescription>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                  <Badge variant="verified">
                                    Mastery {report.masteryScore} / 5
                                  </Badge>
                                  {typeof report.assessmentPercent === 'number' && (
                                    <Badge variant="info">
                                      Assessment {report.assessmentPercent}%
                                    </Badge>
                                  )}
                                </div>
                              </CardHeader>

                              <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                                      Strengths &amp; Improvement
                                    </p>
                                    <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                                      {report.areasOfImprovement}
                                    </p>
                                  </div>
                                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                                      Areas Requiring Attention
                                    </p>
                                    <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                                      {report.attentionAreas}
                                    </p>
                                  </div>
                                  <div className="rounded-xl border border-brand-700/15 bg-brand-50/50 p-3">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
                                      Tutor Recommendations
                                    </p>
                                    <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                                      {report.recommendations}
                                    </p>
                                  </div>
                                </div>

                                {/* 4-Dimension Classroom Engagement Bars */}
                                <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-text-primary">
                                      Classroom Engagement Indicators (Non-Clinical)
                                    </p>
                                    <span className="text-[11px] text-text-secondary">
                                      Educational observation scale (1–5)
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                    {(
                                      [
                                        ['Participation', report.behavioralNotes.participation],
                                        ['Motivation', report.behavioralNotes.motivation],
                                        ['Confidence', report.behavioralNotes.confidence],
                                        ['Engagement', report.behavioralNotes.engagement],
                                      ] as const
                                    ).map(([label, score]) => (
                                      <div key={label} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                          <span className="text-text-secondary">{label}</span>
                                          <span className="font-bold text-text-primary tabular-nums">
                                            {score}/5
                                          </span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                                          <div
                                            className="h-full rounded-full bg-brand-700 transition-all"
                                            style={{ width: `${(score / 5) * 100}%` }}
                                          />
                                        </div>
                                      </div>
                                    ))}
                                  </div>

                                  {report.behavioralNotes.comment && (
                                    <p className="text-xs text-text-secondary pt-1 border-t border-border-subtle">
                                      <strong className="text-text-primary">
                                        Observation Note:
                                      </strong>{' '}
                                      {report.behavioralNotes.comment}
                                    </p>
                                  )}
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: VERIFIED TUTOR FEEDBACK */}
      {activeTab === 'FEEDBACK' && (
        <div className="space-y-5">
          <Alert
            variant="info"
            title="Verified-Only Parent Feedback Policy (FR-033 – FR-036)"
          >
            Reviews unlock automatically once a tutoring engagement reaches the minimum completed
            lessons threshold (currently{' '}
            <strong>{eligibilities[0]?.minLessonsRequired ?? 2} completed lessons</strong>). You
            may submit one verified review per booking and update it anytime.
          </Alert>

          {eligibilities.length === 0 ? (
            <EmptyState
              icon={Star}
              title="No Tutoring Engagements Yet"
              description="Once you have an active or completed booking with a verified tutor, feedback eligibility will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {eligibilities.map((item) => {
                const subjectName = taxonomy.subjectMap.get(item.subjectId)?.name ?? 'Subject';
                const progressPct = Math.min(
                  100,
                  Math.round(
                    (item.completedLessonsCount / Math.max(1, item.minLessonsRequired)) * 100,
                  ),
                );
                const existingAvg = item.existingFeedback
                  ? getFeedbackAverageRating(item.existingFeedback.ratings).toFixed(1)
                  : null;

                return (
                  <Card key={item.bookingId} className="flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-base font-bold text-text-primary">
                              {item.tutorName}
                            </h3>
                            {item.isEligible ? (
                              <Badge
                                variant="verified"
                                icon={<CheckCircle2 className="h-3 w-3" />}
                              >
                                Verified Eligible
                              </Badge>
                            ) : (
                              <Badge variant="pending" icon={<Lock className="h-3 w-3" />}>
                                Feedback Locked
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                            Student: <strong>{item.studentName}</strong> • {subjectName}
                          </p>
                        </div>

                        <Badge variant="neutral">
                          {item.completedLessonsCount} / {item.minLessonsRequired} lessons
                        </Badge>
                      </div>

                      {!item.isEligible ? (
                        <div className="rounded-xl border border-amber-200 bg-accent-100/40 p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-amber-950">
                            <span>Verification Gate Progress</span>
                            <span>
                              {item.completedLessonsCount} of {item.minLessonsRequired} lessons
                              completed
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-amber-200/70 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-accent-500 transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <p className="text-xs text-amber-900 leading-relaxed">
                            Complete{' '}
                            {item.minLessonsRequired - item.completedLessonsCount} more verified{' '}
                            {item.minLessonsRequired - item.completedLessonsCount === 1
                              ? 'lesson'
                              : 'lessons'}{' '}
                            with {item.tutorName} to unlock verified 6-dimension feedback (FR-035).
                          </p>
                        </div>
                      ) : item.existingFeedback ? (
                        <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
                              <Star className="h-4 w-4 fill-accent-500 text-accent-500" />
                              Your Rating: {existingAvg} / 5.0
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.existingFeedback.isHiddenByAdmin && (
                                <Badge variant="danger">Hidden by Admin</Badge>
                              )}
                              {item.existingFeedback.isFlagged && (
                                <Badge variant="pending">Under Review</Badge>
                              )}
                              <span className="text-[11px] text-text-secondary">
                                Updated {formatEatDateTime(item.existingFeedback.updatedAt)}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs sm:text-sm text-text-primary italic leading-relaxed">
                            &ldquo;{item.existingFeedback.comment}&rdquo;
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1 border-t border-border-subtle">
                            <StarRatingInput
                              label="Effectiveness"
                              value={item.existingFeedback.ratings.effectiveness}
                              readOnly
                              size="sm"
                            />
                            <StarRatingInput
                              label="Punctuality"
                              value={item.existingFeedback.ratings.punctuality}
                              readOnly
                              size="sm"
                            />
                            <StarRatingInput
                              label="Communication"
                              value={item.existingFeedback.ratings.communication}
                              readOnly
                              size="sm"
                            />
                            <StarRatingInput
                              label="Professionalism"
                              value={item.existingFeedback.ratings.professionalism}
                              readOnly
                              size="sm"
                            />
                            <StarRatingInput
                              label="Engagement"
                              value={item.existingFeedback.ratings.engagement}
                              readOnly
                              size="sm"
                            />
                            <StarRatingInput
                              label="Improvement"
                              value={item.existingFeedback.ratings.improvement}
                              readOnly
                              size="sm"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs text-emerald-950 leading-relaxed">
                          This engagement has met the verified lesson requirement. Share a
                          6-dimension evaluation to help parents discover great educators and update
                          the tutor&apos;s Bayesian score.
                        </div>
                      )}
                    </div>

                    <div className="pt-4 mt-4 border-t border-border-subtle flex items-center justify-end">
                      {!item.isEligible ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled
                          leftIcon={<Lock className="h-4 w-4" />}
                        >
                          Locked ({item.completedLessonsCount} of {item.minLessonsRequired}{' '}
                          lessons completed)
                        </Button>
                      ) : item.existingFeedback ? (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Edit3 className="h-4 w-4" />}
                          onClick={() => setFeedbackModalTarget(item)}
                        >
                          Edit Your Review
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<MessageSquarePlus className="h-4 w-4" />}
                          onClick={() => setFeedbackModalTarget(item)}
                        >
                          Submit Verified Feedback
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Feedback Modal */}
      {user && (
        <VerifiedFeedbackModal
          isOpen={Boolean(feedbackModalTarget)}
          onClose={() => setFeedbackModalTarget(null)}
          parentUserId={user.id}
          eligibility={feedbackModalTarget}
          subjectName={
            feedbackModalTarget
              ? taxonomy.subjectMap.get(feedbackModalTarget.subjectId)?.name ?? 'Tutoring'
              : 'Tutoring'
          }
          onSuccess={() => {
            bumpDataVersion();
            setBanner({
              variant: 'success',
              text: feedbackModalTarget?.existingFeedback
                ? 'Your verified review was updated and the tutor’s Bayesian ranking score has been recalculated.'
                : 'Thank you! Your verified review was published and the tutor’s Bayesian ranking score has been recalculated.',
            });
          }}
        />
      )}
    </div>
  );
}
