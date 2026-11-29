import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  FilePlus2,
  Plus,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { NonClinicalDisclaimerBanner } from '@/components/shared/NonClinicalDisclaimerBanner';
import {
  SubmitProgressReportModal,
  type AssignedBookingOption,
} from '@/components/tutor/SubmitProgressReportModal';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { progressService } from '@/services';
import type { ResolvedProgressReport } from '@/services/interfaces/progressService';

export function TutorReportsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [assignedBookings, setAssignedBookings] = useState<AssignedBookingOption[]>([]);
  const [reports, setReports] = useState<ResolvedProgressReport[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  const [bookingFilter, setBookingFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [defaultBookingId, setDefaultBookingId] = useState<string | undefined>(undefined);
  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null);

  const hydrateReports = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [bookingsList, reportList, taxMaps] = await Promise.all([
        progressService.getAssignedBookingsForTutorReporting(user.id),
        progressService.getReportsByTutor(user.id),
        loadTaxonomyMaps(),
      ]);
      setAssignedBookings(bookingsList);
      setReports(reportList);
      setTaxonomy(taxMaps);
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to load student progress reports.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    hydrateReports();
  }, [hydrateReports, dataVersion]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((item) => {
      if (bookingFilter && item.report.bookingId !== bookingFilter) {
        return false;
      }
      if (!q) return true;
      const subjectName = taxonomy.subjectMap.get(item.subjectId)?.name ?? '';
      const haystack = [
        item.studentName,
        subjectName,
        item.report.topicsCovered,
        item.report.recommendations,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [reports, bookingFilter, searchQuery, taxonomy.subjectMap]);

  function openNewReportModal(preselectedBookingId?: string) {
    setDefaultBookingId(preselectedBookingId);
    setModalOpen(true);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
            Student Progress Reports
          </h2>
          <p className="text-sm text-text-secondary mt-0.5">
            Submit structured mastery evaluations and non-clinical engagement observations for your
            assigned students (FR-027 – FR-032).
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          disabled={assignedBookings.length === 0}
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => openNewReportModal()}
          className="self-start sm:self-auto"
        >
          New Progress Report
        </Button>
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

      {/* Mandatory Non-Clinical Disclaimer */}
      <NonClinicalDisclaimerBanner />

      {/* Assigned Students Summary Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-text-primary">
              Assigned Students ({assignedBookings.length})
            </h3>
            <p className="text-xs text-text-secondary">
              Only active and completed engagements assigned to your tutor account appear here
            </p>
          </div>
        </div>

        {assignedBookings.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="No Assigned Students Yet"
            description="Once a parent booking is active or completed, you can record diagnostic baseline and periodic progress reports here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assignedBookings.map(({ booking, studentName, existingReportsCount }) => {
              const subjectName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? 'Subject';
              const currCode = taxonomy.curriculumMap.get(booking.curriculumId)?.code ?? '';

              return (
                <Card key={booking.id} className="flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-base text-text-primary">
                          {studentName}
                        </p>
                        <p className="text-xs text-text-secondary">
                          {subjectName}
                          {currCode ? ` (${currCode})` : ''}
                        </p>
                      </div>
                      <Badge variant={booking.status === 'ACTIVE' ? 'verified' : 'neutral'}>
                        {booking.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                      <span>{booking.completedLessonsCount} completed lessons</span>
                      <span>•</span>
                      {existingReportsCount === 0 ? (
                        <Badge variant="pending" icon={<Sparkles className="h-3 w-3" />}>
                          Needs Baseline
                        </Badge>
                      ) : (
                        <Badge variant="brand">
                          {existingReportsCount}{' '}
                          {existingReportsCount === 1 ? 'report' : 'reports'} logged
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border-subtle flex items-center justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
                      onClick={() => openNewReportModal(booking.id)}
                    >
                      Write Report
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Filter Bar + Submitted Reports List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-text-primary">
              Submitted Progress Reports ({filteredReports.length})
            </h3>
            <p className="text-xs text-text-secondary">
              Automatically visible in the supervising parent&apos;s analytics and student milestones
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="w-full sm:w-52">
              <Input
                aria-label="Search reports"
                placeholder="Search topic or student..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                rightElement={<Search className="h-4 w-4 text-slate-400" />}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filter by student booking"
                value={bookingFilter}
                onChange={(e) => setBookingFilter(e.target.value)}
              >
                <option value="">All Assigned Students</option>
                {assignedBookings.map(({ booking, studentName }) => {
                  const subjName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? 'Subject';
                  return (
                    <option key={booking.id} value={booking.id}>
                      {studentName} — {subjName}
                    </option>
                  );
                })}
              </Select>
            </div>
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No Matching Progress Reports"
            description={
              reports.length === 0
                ? 'Submit your first structured report to establish a student baseline.'
                : 'Try clearing your student or topic filter to see all submitted reports.'
            }
            action={
              assignedBookings.length > 0 && reports.length === 0 ? (
                <Button size="sm" onClick={() => openNewReportModal()}>
                  Write First Report
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            {filteredReports.map((item) => {
              const { report } = item;
              const subjectName = taxonomy.subjectMap.get(item.subjectId)?.name ?? 'Subject';
              const currCode = taxonomy.curriculumMap.get(item.curriculumId)?.code ?? '';

              return (
                <Card key={report.id}>
                  <CardHeader className="flex-col sm:flex-row sm:items-start">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="student">{item.studentName}</Badge>
                        <Badge variant="brand">
                          {subjectName}
                          {currCode ? ` (${currCode})` : ''}
                        </Badge>
                        {report.isBaseline && <Badge variant="pending">Baseline</Badge>}
                        <span className="text-xs text-text-secondary">
                          {report.periodStart} → {report.periodEnd}
                        </span>
                      </div>
                      <CardTitle className="text-base sm:text-lg pt-0.5">
                        {report.topicsCovered}
                      </CardTitle>
                      <CardDescription>
                        Baseline-adjusted progress delta feeds directly into your platform performance
                        standing.
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <Badge variant="verified">Mastery {report.masteryScore} / 5</Badge>
                      {typeof report.assessmentPercent === 'number' && (
                        <Badge variant="info">Assessment {report.assessmentPercent}%</Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                          Areas of Improvement
                        </p>
                        <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                          {report.areasOfImprovement}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                          Attention Areas
                        </p>
                        <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                          {report.attentionAreas}
                        </p>
                      </div>
                      <div className="rounded-xl border border-brand-700/15 bg-brand-50/50 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
                          Recommendations
                        </p>
                        <p className="text-xs sm:text-sm text-text-primary mt-1 leading-relaxed">
                          {report.recommendations}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-text-primary">
                          Classroom Engagement Indicators (Non-Clinical)
                        </p>
                        <span className="text-[11px] text-text-secondary">
                          Educational observations only (FR-032)
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="rounded-lg bg-surface-card border border-border-subtle px-3 py-2 flex items-center justify-between">
                          <span className="text-text-secondary">Participation</span>
                          <span className="font-bold text-text-primary">
                            {report.behavioralNotes.participation}/5
                          </span>
                        </div>
                        <div className="rounded-lg bg-surface-card border border-border-subtle px-3 py-2 flex items-center justify-between">
                          <span className="text-text-secondary">Motivation</span>
                          <span className="font-bold text-text-primary">
                            {report.behavioralNotes.motivation}/5
                          </span>
                        </div>
                        <div className="rounded-lg bg-surface-card border border-border-subtle px-3 py-2 flex items-center justify-between">
                          <span className="text-text-secondary">Confidence</span>
                          <span className="font-bold text-text-primary">
                            {report.behavioralNotes.confidence}/5
                          </span>
                        </div>
                        <div className="rounded-lg bg-surface-card border border-border-subtle px-3 py-2 flex items-center justify-between">
                          <span className="text-text-secondary">Engagement</span>
                          <span className="font-bold text-text-primary">
                            {report.behavioralNotes.engagement}/5
                          </span>
                        </div>
                      </div>
                      {report.behavioralNotes.comment && (
                        <p className="text-xs text-text-secondary">
                          <strong className="text-text-primary">Note:</strong>{' '}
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

      {/* Submit Report Modal */}
      {user && (
        <SubmitProgressReportModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          tutorUserId={user.id}
          assignedBookings={assignedBookings}
          subjectMap={taxonomy.subjectMap}
          defaultBookingId={defaultBookingId}
          onSuccess={(created) => {
            bumpDataVersion();
            setBanner({
              variant: 'success',
              text: `${created.isBaseline ? 'Baseline' : 'Follow-up'} progress report published! Parent analytics and your Bayesian ranking score have been updated.`,
            });
          }}
        />
      )}
    </div>
  );
}
