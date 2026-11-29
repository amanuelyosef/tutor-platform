import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  Video,
} from 'lucide-react';
import { BookingStatusStepper } from '@/components/shared/BookingStatusStepper';
import { SafetyReportModal } from '@/components/shared/SafetyReportModal';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatTimeRange, getHoursUntilStart } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, configService } from '@/services';
import type { ResolvedBookingItem } from '@/services/interfaces/bookingService';
import type { Lesson } from '@/types/domain';

type BookingFilterTab = 'ALL' | 'ACTIVE_ACCEPTED' | 'REQUESTED' | 'COMPLETED_CANCELLED';

export function ParentBookingsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });
  const [minLessonsForReview, setMinLessonsForReview] = useState(2);
  const [activeTab, setActiveTab] = useState<BookingFilterTab>('ALL');
  const [expandedBookings, setExpandedBookings] = useState<Record<string, boolean>>({});

  const [banner, setBanner] = useState<{ variant: 'success' | 'warning' | 'danger'; text: string } | null>(
    null,
  );
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  // Cancel booking (Withdraw request) modal state
  const [cancelBookingTarget, setCancelBookingTarget] = useState<ResolvedBookingItem | null>(null);
  const [cancelBookingReason, setCancelBookingReason] = useState('');
  const [cancelBookingError, setCancelBookingError] = useState<string | null>(null);
  const [cancellingBooking, setCancellingBooking] = useState(false);

  // Cancel lesson modal state
  const [cancelLessonTarget, setCancelLessonTarget] = useState<{
    bookingItem: ResolvedBookingItem;
    lesson: Lesson;
  } | null>(null);
  const [cancelLessonReason, setCancelLessonReason] = useState('');
  const [cancelLessonError, setCancelLessonError] = useState<string | null>(null);
  const [cancellingLesson, setCancellingLesson] = useState(false);

  // Safety report modal state
  const [safetyContext, setSafetyContext] = useState<{
    bookingId: string;
    lessonId?: string;
    contextLabel: string;
  } | null>(null);

  const loadBookings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [list, taxMaps, sysConfig] = await Promise.all([
        bookingService.getBookingsForParent(user.id),
        loadTaxonomyMaps(),
        configService.getSystemConfig(),
      ]);
      setBookings(list);
      setTaxonomy(taxMaps);
      setMinLessonsForReview(sysConfig.minLessonsForReview);

      setExpandedBookings((prev) => {
        const next = { ...prev };
        for (const item of list) {
          if (next[item.booking.id] === undefined) {
            next[item.booking.id] = item.booking.status === 'ACTIVE' || item.booking.status === 'ACCEPTED';
          }
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, dataVersion]);

  const counts = useMemo(() => {
    const activeAccepted = bookings.filter(
      (b) => b.booking.status === 'ACTIVE' || b.booking.status === 'ACCEPTED',
    ).length;
    const requested = bookings.filter((b) => b.booking.status === 'REQUESTED').length;
    const closed = bookings.filter(
      (b) =>
        b.booking.status === 'COMPLETED' ||
        b.booking.status === 'CANCELLED' ||
        b.booking.status === 'REJECTED',
    ).length;
    return {
      ALL: bookings.length,
      ACTIVE_ACCEPTED: activeAccepted,
      REQUESTED: requested,
      COMPLETED_CANCELLED: closed,
    };
  }, [bookings]);

  const visibleBookings = useMemo(() => {
    if (activeTab === 'ALL') return bookings;
    if (activeTab === 'ACTIVE_ACCEPTED') {
      return bookings.filter(
        (b) => b.booking.status === 'ACTIVE' || b.booking.status === 'ACCEPTED',
      );
    }
    if (activeTab === 'REQUESTED') {
      return bookings.filter((b) => b.booking.status === 'REQUESTED');
    }
    return bookings.filter(
      (b) =>
        b.booking.status === 'COMPLETED' ||
        b.booking.status === 'CANCELLED' ||
        b.booking.status === 'REJECTED',
    );
  }, [bookings, activeTab]);

  async function handleConfirmLesson(lessonId: string) {
    if (!user) return;
    setBusyLessonId(lessonId);
    setBanner(null);
    try {
      await bookingService.confirmLessonByParent(lessonId, user.id);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Lesson attendance confirmed. Thank you for keeping your child’s record verified.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to confirm lesson.',
      });
    } finally {
      setBusyLessonId(null);
    }
  }

  async function handleCompleteEngagement(bookingId: string) {
    if (!user) return;
    setBusyBookingId(bookingId);
    setBanner(null);
    try {
      await bookingService.completeEngagement(bookingId, user.id, 'PARENT');
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Tutoring engagement marked as COMPLETED.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to complete engagement.',
      });
    } finally {
      setBusyBookingId(null);
    }
  }

  function openWithdrawModal(item: ResolvedBookingItem) {
    setCancelBookingTarget(item);
    setCancelBookingReason(
      item.booking.status === 'REQUESTED' ? 'Schedule preferences changed before tutor response.' : '',
    );
    setCancelBookingError(null);
  }

  async function handleConfirmWithdraw(e: FormEvent) {
    e.preventDefault();
    if (!user || !cancelBookingTarget) return;
    setCancelBookingError(null);
    setCancellingBooking(true);
    try {
      await bookingService.cancelBooking(
        cancelBookingTarget.booking.id,
        user.id,
        'PARENT',
        cancelBookingReason,
      );
      setCancelBookingTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'warning',
        text: 'Booking request withdrawn and recorded.',
      });
    } catch (err) {
      setCancelBookingError(err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setCancellingBooking(false);
    }
  }

  function openCancelLessonModal(bookingItem: ResolvedBookingItem, lesson: Lesson) {
    setCancelLessonTarget({ bookingItem, lesson });
    setCancelLessonReason('');
    setCancelLessonError(null);
  }

  async function handleConfirmCancelLesson(e: FormEvent) {
    e.preventDefault();
    if (!user || !cancelLessonTarget) return;
    setCancelLessonError(null);
    setCancellingLesson(true);
    try {
      const { attendance } = await bookingService.cancelLesson(
        cancelLessonTarget.lesson.id,
        user.id,
        'PARENT',
        { reason: cancelLessonReason },
      );
      setCancelLessonTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'warning',
        text: attendance.isLateCancellation
          ? 'Lesson cancelled and flagged as a Late Cancellation (< 24 hours notice).'
          : 'Scheduled lesson cancelled cleanly.',
      });
    } catch (err) {
      setCancelLessonError(err instanceof Error ? err.message : 'Unable to cancel lesson.');
    } finally {
      setCancellingLesson(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: BookingFilterTab; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: counts.ALL },
    { key: 'ACTIVE_ACCEPTED', label: 'Active & Accepted', count: counts.ACTIVE_ACCEPTED },
    { key: 'REQUESTED', label: 'Pending Requests', count: counts.REQUESTED },
    { key: 'COMPLETED_CANCELLED', label: 'Completed & Cancelled', count: counts.COMPLETED_CANCELLED },
  ];

  const lessonCancelHours = cancelLessonTarget
    ? getHoursUntilStart(cancelLessonTarget.lesson.scheduledStart)
    : 48;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
            Bookings &amp; Lessons
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            Track tutor requests, contact unlocks upon acceptance, upcoming physical or online
            sessions, and parent attendance confirmations.
          </p>
        </div>

        <Link to="/parent/discover" className="shrink-0">
          <Button leftIcon={<Search className="h-4 w-4" />}>Find Verified Tutors</Button>
        </Link>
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

      {/* Filter Tabs */}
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
                  : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-bold',
                  selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visibleBookings.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No tutoring bookings in this view"
          description="Browse Admin-verified tutors for your child's curriculum and submit a booking request."
          action={
            <Link to="/parent/discover">
              <Button leftIcon={<Search className="h-4 w-4" />}>Explore Verified Tutors</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {visibleBookings.map((item) => {
            const { booking, student, tutor, lessons } = item;
            const subjectName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;
            const currName =
              taxonomy.curriculumMap.get(booking.curriculumId)?.name ?? booking.curriculumId;
            const gradeName = taxonomy.gradeMap.get(booking.gradeId)?.name ?? booking.gradeId;

            const upcomingLessons = lessons.filter((l) => l.lesson.status === 'SCHEDULED');
            const pastLessons = lessons
              .filter((l) => l.lesson.status !== 'SCHEDULED')
              .slice()
              .reverse();
            const isExpanded = Boolean(expandedBookings[booking.id]);

            const reportContext = `Booking: ${student.fullName} • ${subjectName} with ${tutor.fullName}`;

            return (
              <Card key={booking.id} className="overflow-hidden">
                <CardContent className="space-y-4">
                  {/* Top Row */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base sm:text-lg font-bold text-text-primary">
                          {student.fullName}
                        </h3>
                        <Badge variant="brand" icon={<BookOpen className="h-3 w-3" />}>
                          {subjectName}
                        </Badge>
                        <Badge variant="neutral">
                          {currName} • {gradeName}
                        </Badge>
                        {booking.isTrial && (
                          <Badge variant="pending" icon={<Sparkles className="h-3 w-3" />}>
                            Trial
                          </Badge>
                        )}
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
                          {booking.deliveryMode === 'PHYSICAL' ? 'In-Person' : 'Online'}
                        </Badge>
                      </div>

                      <BookingStatusStepper status={booking.status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end shrink-0">
                      <div className="rounded-xl bg-surface-canvas border border-border-subtle px-3 py-1.5 text-right">
                        <p className="text-[11px] text-text-secondary">Agreed Rate (PO-04)</p>
                        <p className="font-display text-sm font-bold text-brand-900">
                          {booking.agreedRateEtb} {BRAND_CONFIG.currencyCode}/hr
                        </p>
                      </div>
                      <Badge
                        variant={
                          booking.completedLessonsCount >= minLessonsForReview
                            ? 'verified'
                            : 'neutral'
                        }
                      >
                        {booking.completedLessonsCount} lesson
                        {booking.completedLessonsCount === 1 ? '' : 's'} completed
                      </Badge>
                    </div>
                  </div>

                  {/* Tutor Card & Automatic PII Unlock Status */}
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={tutor.fullName} src={tutor.photoUrl} role="TUTOR" size="md" />
                      <div className="min-w-0">
                        <Link
                          to={`/parent/tutors/${tutor.id}`}
                          className="font-semibold text-sm text-brand-700 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{tutor.fullName}</span>
                        </Link>
                        {booking.deliveryMode === 'PHYSICAL' && booking.locationDetails && (
                          <p className="text-xs text-text-secondary mt-0.5 break-words">
                            <MapPin className="inline h-3 w-3 mr-1 text-brand-700" />
                            {booking.locationDetails}
                          </p>
                        )}
                        {booking.preferredScheduleNote && (
                          <p className="text-xs text-text-secondary mt-0.5 break-words">
                            <Clock className="inline h-3 w-3 mr-1 text-brand-700" />
                            Preferred: {booking.preferredScheduleNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {tutor.unlockedContact ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-950 space-y-1">
                        <p className="font-semibold flex items-center gap-1.5 text-emerald-900">
                          <Unlock className="h-3.5 w-3.5 text-status-verified shrink-0" />
                          Contact Unlocked
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Phone className="h-3 w-3 text-status-verified" />
                            {tutor.unlockedContact.phone}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium break-all">
                            <Mail className="h-3 w-3 text-status-verified" />
                            {tutor.unlockedContact.email}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-text-secondary">
                        <Lock className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                        Contact Protected until Accepted
                      </div>
                    )}
                  </div>

                  {/* Rejection / Cancellation Feedback */}
                  {booking.rejectionReason && (
                    <Alert variant="danger" title="Tutor Declined Request">
                      {booking.rejectionReason}
                    </Alert>
                  )}
                  {booking.cancellationReason && (
                    <Alert variant="warning" title={`Booking Cancelled (${booking.cancelledByRole ?? 'USER'})`}>
                      {booking.cancellationReason}
                    </Alert>
                  )}

                  {/* Booking Actions Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {booking.status === 'REQUESTED' && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Ban className="h-3.5 w-3.5" />}
                          onClick={() => openWithdrawModal(item)}
                        >
                          Withdraw Request
                        </Button>
                      )}

                      {booking.status === 'ACTIVE' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          isLoading={busyBookingId === booking.id}
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => handleCompleteEngagement(booking.id)}
                        >
                          Mark Engagement Completed
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-status-danger hover:bg-red-50"
                        leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setSafetyContext({
                            bookingId: booking.id,
                            contextLabel: reportContext,
                          })
                        }
                      >
                        Report Conduct / Safety Issue
                      </Button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBookings((prev) => ({
                          ...prev,
                          [booking.id]: !isExpanded,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900 cursor-pointer"
                    >
                      <span>
                        Lessons &amp; Attendance ({lessons.length})
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {/* Lessons & Attendance Accordion */}
                  {isExpanded && (
                    <div className="border-t border-border-subtle pt-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-text-secondary">
                          Completed sessions count toward Phase 4 verified reviews (
                          {booking.completedLessonsCount}/{minLessonsForReview} minimum threshold).
                        </p>
                      </div>

                      {lessons.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-canvas p-4 text-xs text-text-secondary">
                          {booking.status === 'REQUESTED'
                            ? 'Lessons can be scheduled once the tutor accepts your request.'
                            : 'No lessons have been scheduled for this booking yet.'}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Upcoming Scheduled */}
                          {upcomingLessons.map(({ lesson }) => (
                            <div
                              key={lesson.id}
                              className="rounded-xl border border-brand-700/20 bg-brand-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="info">Upcoming Scheduled</Badge>
                                  <span className="text-xs sm:text-sm font-semibold text-text-primary">
                                    {formatEatDate(lesson.scheduledStart)} •{' '}
                                    {formatEatTimeRange(lesson.scheduledStart, lesson.scheduledEnd)}
                                  </span>
                                </div>

                                {booking.deliveryMode === 'PHYSICAL' ? (
                                  <p className="text-xs text-text-secondary">
                                    <MapPin className="inline h-3 w-3 mr-1 text-brand-700" />
                                    {booking.locationDetails}
                                  </p>
                                ) : lesson.meetingUrl ? (
                                  <p className="text-xs text-brand-700 truncate">
                                    <Video className="inline h-3 w-3 mr-1" />
                                    {lesson.meetingUrl}
                                  </p>
                                ) : (
                                  <p className="text-xs text-text-secondary">
                                    Online meeting link pending from tutor.
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {booking.deliveryMode === 'ONLINE' && lesson.meetingUrl && (
                                  <a
                                    href={lesson.meetingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white hover:bg-brand-600 transition-colors"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Join Online Lesson
                                  </a>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openCancelLessonModal(item, lesson)}
                                >
                                  Cancel Lesson
                                </Button>
                              </div>
                            </div>
                          ))}

                          {/* Past Sessions */}
                          {pastLessons.map(({ lesson, attendance }) => (
                            <div
                              key={lesson.id}
                              className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1.5">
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
                                  <span className="text-xs sm:text-sm font-semibold text-text-primary">
                                    {formatEatDate(lesson.scheduledStart)} •{' '}
                                    {formatEatTimeRange(lesson.scheduledStart, lesson.scheduledEnd)}
                                  </span>
                                </div>

                                {lesson.status === 'COMPLETED' && attendance && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant={attendance.studentPresent ? 'verified' : 'danger'}>
                                      {attendance.studentPresent ? 'Student Present' : 'Student Absent'}
                                    </Badge>
                                    <Badge
                                      variant={
                                        attendance.tutorPunctualityMins === 0 ? 'verified' : 'pending'
                                      }
                                    >
                                      {attendance.tutorPunctualityMins === 0
                                        ? 'On Time'
                                        : `+${attendance.tutorPunctualityMins} min late`}
                                    </Badge>
                                  </div>
                                )}

                                {lesson.lessonNotes && (
                                  <p className="text-xs text-text-secondary leading-relaxed">
                                    <strong className="text-text-primary">Notes:</strong>{' '}
                                    {lesson.lessonNotes}
                                  </p>
                                )}

                                {(lesson.status === 'CANCELLED' || lesson.status === 'NO_SHOW') &&
                                  attendance && (
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                                      {attendance.isLateCancellation && (
                                        <Badge variant="danger">Late Cancellation (&lt; 24h)</Badge>
                                      )}
                                      <span>
                                        {attendance.cancelledByRole
                                          ? `By ${attendance.cancelledByRole}: `
                                          : 'Note: '}
                                        {attendance.cancellationReason}
                                      </span>
                                    </div>
                                  )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {lesson.status === 'COMPLETED' &&
                                  (lesson.parentConfirmedAt ? (
                                    <Badge
                                      variant="verified"
                                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                    >
                                      Confirmed
                                    </Badge>
                                  ) : (
                                    <Button
                                      size="sm"
                                      isLoading={busyLessonId === lesson.id}
                                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                      onClick={() => handleConfirmLesson(lesson.id)}
                                    >
                                      Confirm Lesson
                                    </Button>
                                  ))}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-status-danger hover:bg-red-50"
                                  onClick={() =>
                                    setSafetyContext({
                                      bookingId: booking.id,
                                      lessonId: lesson.id,
                                      contextLabel: `${reportContext} (${formatEatDate(lesson.scheduledStart)})`,
                                    })
                                  }
                                >
                                  Report
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Withdraw / Cancel Booking Modal */}
      <Modal
        isOpen={Boolean(cancelBookingTarget)}
        onClose={() => {
          if (!cancellingBooking) setCancelBookingTarget(null);
        }}
        size="sm"
        title="Withdraw Booking Request"
        description={
          cancelBookingTarget
            ? `${cancelBookingTarget.student.fullName} with ${cancelBookingTarget.tutor.fullName}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={cancellingBooking}
              onClick={() => setCancelBookingTarget(null)}
            >
              Keep Request
            </Button>
            <Button
              type="submit"
              form="withdraw-booking-form"
              variant="danger"
              isLoading={cancellingBooking}
            >
              Withdraw Request
            </Button>
          </>
        }
      >
        <form id="withdraw-booking-form" onSubmit={handleConfirmWithdraw} className="space-y-4">
          {cancelBookingError && <Alert variant="danger">{cancelBookingError}</Alert>}
          <Textarea
            label="Reason for Withdrawing"
            value={cancelBookingReason}
            onChange={(e) => setCancelBookingReason(e.target.value)}
            rows={3}
            placeholder="Briefly state why you are withdrawing this request..."
            required
          />
        </form>
      </Modal>

      {/* Cancel Scheduled Lesson Modal */}
      <Modal
        isOpen={Boolean(cancelLessonTarget)}
        onClose={() => {
          if (!cancellingLesson) setCancelLessonTarget(null);
        }}
        size="sm"
        title="Cancel Scheduled Lesson"
        description={
          cancelLessonTarget
            ? `${formatEatDate(cancelLessonTarget.lesson.scheduledStart)} • ${formatEatTimeRange(
                cancelLessonTarget.lesson.scheduledStart,
                cancelLessonTarget.lesson.scheduledEnd,
              )}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={cancellingLesson}
              onClick={() => setCancelLessonTarget(null)}
            >
              Keep Lesson
            </Button>
            <Button
              type="submit"
              form="parent-cancel-lesson-form"
              variant="danger"
              isLoading={cancellingLesson}
            >
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <form id="parent-cancel-lesson-form" onSubmit={handleConfirmCancelLesson} className="space-y-4">
          {lessonCancelHours < 24 && (
            <Alert
              variant="danger"
              title="Late Cancellation Warning (< 24 Hours)"
              icon={<AlertTriangle className="h-5 w-5" />}
            >
              Less than 24 hours remain before start: this cancellation will be flagged as a{' '}
              <strong>Late Cancellation</strong> in attendance logs.
            </Alert>
          )}
          {cancelLessonError && <Alert variant="danger">{cancelLessonError}</Alert>}
          <Textarea
            label="Cancellation Reason"
            value={cancelLessonReason}
            onChange={(e) => setCancelLessonReason(e.target.value)}
            rows={3}
            placeholder="Share a brief reason with your tutor (min 5 characters)..."
            required
          />
        </form>
      </Modal>

      {/* Global Child-Safety Reporting Modal */}
      {safetyContext && (
        <SafetyReportModal
          isOpen={Boolean(safetyContext)}
          onClose={() => setSafetyContext(null)}
          bookingId={safetyContext.bookingId}
          lessonId={safetyContext.lessonId}
          contextLabel={safetyContext.contextLabel}
          onSubmitted={() =>
            setBanner({
              variant: 'success',
              text: 'Priority conduct/safety report submitted to Platform Administrators.',
            })
          }
        />
      )}
    </div>
  );
}
