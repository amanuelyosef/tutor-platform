import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { BookingStatusStepper } from '@/components/shared/BookingStatusStepper';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatDateTime, formatEatTimeRange } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, safetyService } from '@/services';
import type { ResolvedBookingItem, ResolvedLessonItem } from '@/services/interfaces/bookingService';
import type { ResolvedSafetyReport } from '@/services/interfaces/safetyService';
import type { BookingStatus, SafetyReportStatus } from '@/types/domain';

type AdminTab = 'BOOKINGS' | 'ATTENDANCE' | 'SAFETY';

const STATUS_FILTER_OPTIONS: SelectOption[] = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const SAFETY_STATUS_OPTIONS: SelectOption[] = [
  { value: 'UNDER_REVIEW', label: 'UNDER_REVIEW — Investigating' },
  { value: 'RESOLVED', label: 'RESOLVED — Audit Complete' },
];

export function AdminBookingsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [attendanceAudit, setAttendanceAudit] = useState<ResolvedLessonItem[]>([]);
  const [safetyReports, setSafetyReports] = useState<ResolvedSafetyReport[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  const [activeTab, setActiveTab] = useState<AdminTab>('BOOKINGS');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'ALL'>('ALL');
  const [banner, setBanner] = useState<{ variant: 'success' | 'warning' | 'danger'; text: string } | null>(
    null,
  );

  // Admin Dispute Modal state
  const [disputeTarget, setDisputeTarget] = useState<ResolvedBookingItem | null>(null);
  const [disputeAction, setDisputeAction] = useState<'CANCEL' | 'COMPLETE'>('CANCEL');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [savingDispute, setSavingDispute] = useState(false);

  // Safety Report Resolution Modal state
  const [reviewReportTarget, setReviewReportTarget] = useState<ResolvedSafetyReport | null>(null);
  const [nextReportStatus, setNextReportStatus] = useState<SafetyReportStatus>('RESOLVED');
  const [resolutionNote, setResolutionNote] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [savingReport, setSavingReport] = useState(false);

  const loadGovernanceData = useCallback(async () => {
    setLoading(true);
    try {
      const [allBookings, auditRows, reports, taxMaps] = await Promise.all([
        bookingService.getAllBookingsForAdmin('ALL'),
        bookingService.getAttendanceAuditForAdmin(),
        safetyService.getAllReportsForAdmin(),
        loadTaxonomyMaps(),
      ]);
      setBookings(allBookings);
      setAttendanceAudit(auditRows);
      setSafetyReports(reports);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGovernanceData();
  }, [loadGovernanceData, dataVersion]);

  const kpis = useMemo(() => {
    const activeEngagements = bookings.filter(
      (b) => b.booking.status === 'ACTIVE' || b.booking.status === 'ACCEPTED',
    ).length;
    const pendingRequests = bookings.filter((b) => b.booking.status === 'REQUESTED').length;
    const lateCancellations = attendanceAudit.filter(
      (a) => a.attendance?.isLateCancellation === true,
    ).length;
    const openReports = safetyReports.filter((r) => r.report.status !== 'RESOLVED').length;
    return { activeEngagements, pendingRequests, lateCancellations, openReports };
  }, [bookings, attendanceAudit, safetyReports]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'ALL') return bookings;
    return bookings.filter((b) => b.booking.status === statusFilter);
  }, [bookings, statusFilter]);

  function openDisputeModal(item: ResolvedBookingItem) {
    setDisputeTarget(item);
    setDisputeAction('CANCEL');
    setDisputeReason('');
    setDisputeError(null);
  }

  async function handleSubmitDispute(e: FormEvent) {
    e.preventDefault();
    if (!user || !disputeTarget) return;
    setDisputeError(null);
    setSavingDispute(true);
    try {
      if (disputeAction === 'COMPLETE') {
        await bookingService.completeEngagement(disputeTarget.booking.id, user.id, 'ADMIN');
        setBanner({
          variant: 'success',
          text: `Engagement ${disputeTarget.booking.id} marked COMPLETED by Admin.`,
        });
      } else {
        await bookingService.cancelBooking(
          disputeTarget.booking.id,
          user.id,
          'ADMIN',
          disputeReason,
        );
        setBanner({
          variant: 'warning',
          text: `Booking ${disputeTarget.booking.id} cancelled by Admin with audit reason.`,
        });
      }
      setDisputeTarget(null);
      bumpDataVersion();
    } catch (err) {
      setDisputeError(err instanceof Error ? err.message : 'Unable to update booking.');
    } finally {
      setSavingDispute(false);
    }
  }

  function openSafetyReviewModal(item: ResolvedSafetyReport) {
    setReviewReportTarget(item);
    setNextReportStatus(item.report.status === 'OPEN' ? 'UNDER_REVIEW' : 'RESOLVED');
    setResolutionNote(item.report.adminResolutionNote ?? '');
    setReportError(null);
  }

  async function handleSubmitSafetyReview(e: FormEvent) {
    e.preventDefault();
    if (!user || !reviewReportTarget) return;
    setReportError(null);
    setSavingReport(true);
    try {
      await safetyService.updateReportStatus(
        reviewReportTarget.report.id,
        user.id,
        nextReportStatus,
        resolutionNote,
      );
      setReviewReportTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Safety report updated to ${nextReportStatus.replace(/_/g, ' ')}.`,
      });
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to update safety report.');
    } finally {
      setSavingReport(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: AdminTab; label: string; count: number; alert?: boolean }> = [
    { key: 'BOOKINGS', label: 'All Bookings', count: bookings.length },
    { key: 'ATTENDANCE', label: 'Attendance & Reliability Audit', count: attendanceAudit.length },
    {
      key: 'SAFETY',
      label: 'Priority Safety & Conduct Queue',
      count: safetyReports.length,
      alert: kpis.openReports > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Active Engagements
            </p>
            <CalendarCheck className="h-4 w-4 text-status-verified" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {kpis.activeEngagements}
          </p>
          <p className="text-xs text-text-secondary mt-1">Accepted &amp; Active tutoring</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Pending Requests
            </p>
            <Clock className="h-4 w-4 text-accent-600" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {kpis.pendingRequests}
          </p>
          <p className="text-xs text-text-secondary mt-1">Awaiting tutor response</p>
        </Card>

        <Card className={cn(kpis.lateCancellations > 0 && 'border-amber-200 bg-accent-100/30')}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Late Cancellations (&lt; 24h)
            </p>
            <AlertTriangle className="h-4 w-4 text-accent-600" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {kpis.lateCancellations}
          </p>
          <p className="text-xs text-text-secondary mt-1">Flagged in attendance audit</p>
        </Card>

        <Card
          onClick={() => setActiveTab('SAFETY')}
          className={cn(
            'cursor-pointer transition-colors',
            kpis.openReports > 0
              ? 'border-red-300 bg-red-50/80 hover:border-red-400'
              : 'hover:border-brand-700/40',
          )}
        >
          <div className="flex items-center justify-between">
            <p
              className={cn(
                'text-xs font-semibold uppercase tracking-wider',
                kpis.openReports > 0 ? 'text-status-danger' : 'text-text-secondary',
              )}
            >
              Open Safety Reports
            </p>
            <ShieldAlert
              className={cn(
                'h-4 w-4',
                kpis.openReports > 0 ? 'text-status-danger' : 'text-status-verified',
              )}
            />
          </div>
          <p
            className={cn(
              'font-display text-3xl font-extrabold mt-2',
              kpis.openReports > 0 ? 'text-status-danger' : 'text-text-primary',
            )}
          >
            {kpis.openReports}
          </p>
          <p className="text-xs text-text-secondary mt-1">
            {kpis.openReports > 0
              ? 'Priority safeguarding review needed'
              : 'All conduct reports resolved'}
          </p>
        </Card>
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
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
                selected
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : tab.alert
                    ? 'bg-red-50 border-red-200 text-red-900 hover:bg-red-100/70'
                    : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-bold',
                  selected
                    ? 'bg-white/20 text-white'
                    : tab.alert
                      ? 'bg-status-danger text-white'
                      : 'bg-slate-100 text-text-primary',
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          {/* TAB 1: All Bookings */}
          {activeTab === 'BOOKINGS' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-text-secondary">
                  Monitor platform-wide tutoring bookings, completed session counts, and resolve
                  engagement disputes.
                </p>
                <div className="w-full sm:w-56">
                  <Select
                    aria-label="Filter bookings by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as BookingStatus | 'ALL')}
                    options={STATUS_FILTER_OPTIONS}
                  />
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <EmptyState
                  icon={Scale}
                  title="No bookings match this filter"
                  description="Select another status filter to inspect tutoring engagements."
                />
              ) : (
                <div className="space-y-4">
                  {filteredBookings.map((item) => {
                    const { booking, parentName, student, tutor } = item;
                    const subjectName =
                      taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;
                    const isNonTerminal =
                      booking.status === 'REQUESTED' ||
                      booking.status === 'ACCEPTED' ||
                      booking.status === 'ACTIVE';

                    return (
                      <Card key={booking.id}>
                        <CardContent className="space-y-3.5">
                          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-base font-bold text-text-primary">
                                  {student.fullName}
                                </span>
                                <Badge variant="brand" icon={<BookOpen className="h-3 w-3" />}>
                                  {subjectName}
                                </Badge>
                                <Badge
                                  variant={booking.deliveryMode === 'ONLINE' ? 'info' : 'verified'}
                                  icon={
                                    booking.deliveryMode === 'ONLINE' ? (
                                      <Video className="h-3 w-3" />
                                    ) : (
                                      <MapPin className="h-3 w-3" />
                                    )
                                  }
                                >
                                  {booking.deliveryMode === 'PHYSICAL' ? 'Physical' : 'Online'}
                                </Badge>
                                {booking.isTrial && <Badge variant="pending">Trial</Badge>}
                                <Badge variant="neutral">
                                  {booking.completedLessonsCount} Completed Lessons
                                </Badge>
                              </div>

                              <p className="text-xs text-text-secondary">
                                Parent: <strong className="text-text-primary">{parentName}</strong>{' '}
                                • Tutor:{' '}
                                <strong className="text-text-primary">{tutor.fullName}</strong> •{' '}
                                {booking.agreedRateEtb} {BRAND_CONFIG.currencyCode}/hr
                              </p>

                              <BookingStatusStepper status={booking.status} compact />
                            </div>

                            {isNonTerminal && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="shrink-0"
                                leftIcon={<Scale className="h-3.5 w-3.5" />}
                                onClick={() => openDisputeModal(item)}
                              >
                                Resolve / Cancel Dispute
                              </Button>
                            )}
                          </div>

                          {(booking.rejectionReason || booking.cancellationReason) && (
                            <div className="rounded-lg border border-border-subtle bg-surface-canvas px-3 py-2 text-xs text-text-secondary">
                              <strong className="text-text-primary">Audit Note:</strong>{' '}
                              {booking.rejectionReason ?? booking.cancellationReason}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Attendance & Reliability Audit */}
          {activeTab === 'ATTENDANCE' && (
            <div className="space-y-4">
              {attendanceAudit.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No completed or cancelled lessons yet"
                  description="Attendance, tutor punctuality, and late cancellation (< 24h) audit logs appear here."
                />
              ) : (
                <div className="space-y-3">
                  {attendanceAudit.map((item) => {
                    const { lesson, attendance, booking, studentName, parentName, tutorName } = item;
                    const subjectName =
                      taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;

                    return (
                      <Card
                        key={lesson.id}
                        className={cn(
                          attendance?.isLateCancellation && 'border-red-300 bg-red-50/30',
                        )}
                      >
                        <CardContent className="space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  lesson.status === 'COMPLETED'
                                    ? 'verified'
                                    : lesson.status === 'CANCELLED'
                                      ? 'neutral'
                                      : 'danger'
                                }
                              >
                                {lesson.status}
                              </Badge>
                              {attendance?.isLateCancellation && (
                                <Badge variant="danger">Late (&lt; 24h)</Badge>
                              )}
                              <span className="font-semibold text-sm text-text-primary">
                                {subjectName} — {studentName}
                              </span>
                            </div>
                            <span className="text-xs text-text-secondary">
                              {formatEatDate(lesson.scheduledStart)} •{' '}
                              {formatEatTimeRange(lesson.scheduledStart, lesson.scheduledEnd)}
                            </span>
                          </div>

                          <p className="text-xs text-text-secondary">
                            Tutor: <strong className="text-text-primary">{tutorName}</strong> •
                            Parent: <strong className="text-text-primary">{parentName}</strong>
                          </p>

                          {attendance && (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {lesson.status === 'COMPLETED' && (
                                <>
                                  <Badge variant={attendance.studentPresent ? 'verified' : 'danger'}>
                                    {attendance.studentPresent
                                      ? 'Student Present'
                                      : 'Student Absent'}
                                  </Badge>
                                  <Badge
                                    variant={
                                      attendance.tutorPunctualityMins === 0 ? 'verified' : 'pending'
                                    }
                                  >
                                    {attendance.tutorPunctualityMins === 0
                                      ? 'On Time (0 mins)'
                                      : `+${attendance.tutorPunctualityMins} mins late`}
                                  </Badge>
                                  {lesson.parentConfirmedAt && (
                                    <Badge
                                      variant="verified"
                                      icon={<CheckCircle2 className="h-3 w-3" />}
                                    >
                                      Parent Confirmed
                                    </Badge>
                                  )}
                                </>
                              )}
                              {(lesson.status === 'CANCELLED' || lesson.status === 'NO_SHOW') && (
                                <span className="text-text-secondary">
                                  {attendance.cancelledByRole
                                    ? `Actor: ${attendance.cancelledByRole} • `
                                    : ''}
                                  Reason: {attendance.cancellationReason}
                                </span>
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Priority Safety & Conduct Queue */}
          {activeTab === 'SAFETY' && (
            <div className="space-y-4">
              {safetyReports.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No safety or conduct reports filed"
                  description="Reports submitted by Parents, Tutors, or Students appear immediately here for priority Admin investigation."
                />
              ) : (
                <div className="space-y-4">
                  {safetyReports.map((item) => {
                    const { report, reporterName, studentName, tutorName, parentName } = item;
                    return (
                      <Card
                        key={report.id}
                        className={cn(
                          report.status === 'OPEN' && 'border-red-300 bg-red-50/35',
                          report.status === 'UNDER_REVIEW' && 'border-amber-300 bg-amber-50/30',
                        )}
                      >
                        <CardContent className="space-y-3.5">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-2 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                  variant={report.severity === 'HIGH' ? 'danger' : 'pending'}
                                  icon={<ShieldAlert className="h-3 w-3" />}
                                >
                                  {report.severity}
                                </Badge>
                                <Badge variant="neutral">
                                  {report.category.replace(/_/g, ' ')}
                                </Badge>
                                <Badge
                                  variant={
                                    report.status === 'RESOLVED'
                                      ? 'verified'
                                      : report.status === 'UNDER_REVIEW'
                                        ? 'pending'
                                        : 'danger'
                                  }
                                >
                                  {report.status}
                                </Badge>
                              </div>

                              <p className="text-xs text-text-secondary">
                                Reported by{' '}
                                <strong className="text-text-primary">{reporterName}</strong> (
                                {report.reportedByRole}) on {formatEatDateTime(report.createdAt)}
                              </p>
                              <p className="text-xs text-text-secondary">
                                Engagement Context: Student{' '}
                                <strong className="text-text-primary">{studentName}</strong> •
                                Parent <strong className="text-text-primary">{parentName}</strong> •
                                Tutor <strong className="text-text-primary">{tutorName}</strong>
                              </p>
                            </div>

                            <Button
                              size="sm"
                              variant={report.status === 'RESOLVED' ? 'outline' : 'primary'}
                              onClick={() => openSafetyReviewModal(item)}
                              className="shrink-0"
                            >
                              {report.status === 'RESOLVED' ? 'Update Note' : 'Review & Update'}
                            </Button>
                          </div>

                          <div className="rounded-xl border border-border-subtle bg-surface-card p-3.5 text-sm text-text-primary leading-relaxed">
                            {report.description}
                          </div>

                          {report.adminResolutionNote && (
                            <Alert variant="success" title="Admin Resolution Note">
                              {report.adminResolutionNote}
                              {report.resolvedAt && (
                                <span className="block text-xs mt-1 opacity-80">
                                  Resolved {formatEatDateTime(report.resolvedAt)}
                                </span>
                              )}
                            </Alert>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Admin Dispute Resolution Modal */}
      <Modal
        isOpen={Boolean(disputeTarget)}
        onClose={() => {
          if (!savingDispute) setDisputeTarget(null);
        }}
        size="md"
        title="Resolve / Cancel Engagement Dispute"
        description={
          disputeTarget
            ? `${disputeTarget.student.fullName} • ${disputeTarget.tutor.fullName}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingDispute}
              onClick={() => setDisputeTarget(null)}
            >
              Close
            </Button>
            <Button
              type="submit"
              form="admin-dispute-form"
              variant={disputeAction === 'CANCEL' ? 'danger' : 'primary'}
              isLoading={savingDispute}
            >
              {disputeAction === 'CANCEL' ? 'Cancel Booking' : 'Mark Completed'}
            </Button>
          </>
        }
      >
        <form id="admin-dispute-form" onSubmit={handleSubmitDispute} className="space-y-4">
          {disputeError && <Alert variant="danger">{disputeError}</Alert>}

          {disputeTarget?.booking.status === 'ACTIVE' && (
            <Select
              label="Admin Action"
              value={disputeAction}
              onChange={(e) => setDisputeAction(e.target.value as 'CANCEL' | 'COMPLETE')}
              options={[
                { value: 'CANCEL', label: 'Cancel Booking & Open Lessons' },
                { value: 'COMPLETE', label: 'Mark Engagement Completed' },
              ]}
            />
          )}

          {disputeAction === 'CANCEL' && (
            <Textarea
              label="Admin Audit Reason"
              placeholder="Document why Administration is cancelling this booking (min 5 characters)..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              rows={3}
              required
            />
          )}
        </form>
      </Modal>

      {/* Safety Report Review & Update Modal */}
      <Modal
        isOpen={Boolean(reviewReportTarget)}
        onClose={() => {
          if (!savingReport) setReviewReportTarget(null);
        }}
        size="md"
        title="Review & Update Safety Report"
        description={
          reviewReportTarget
            ? `${reviewReportTarget.report.category.replace(/_/g, ' ')} • ${reviewReportTarget.report.severity}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingReport}
              onClick={() => setReviewReportTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="admin-safety-review-form" isLoading={savingReport}>
              Save Safety Decision
            </Button>
          </>
        }
      >
        <form id="admin-safety-review-form" onSubmit={handleSubmitSafetyReview} className="space-y-4">
          {reportError && <Alert variant="danger">{reportError}</Alert>}

          {reviewReportTarget && (
            <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3 text-xs text-text-secondary leading-relaxed">
              <strong className="text-text-primary">Submitted Report:</strong>{' '}
              {reviewReportTarget.report.description}
            </div>
          )}

          <Select
            label="Update Report Status"
            value={nextReportStatus}
            onChange={(e) => setNextReportStatus(e.target.value as SafetyReportStatus)}
            options={SAFETY_STATUS_OPTIONS}
            required
          />

          <Textarea
            label="Admin Resolution / Audit Note"
            placeholder="Record findings, actions taken, or outreach notes (required to resolve)..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            rows={4}
            required={nextReportStatus === 'RESOLVED'}
          />
        </form>
      </Modal>
    </div>
  );
}
