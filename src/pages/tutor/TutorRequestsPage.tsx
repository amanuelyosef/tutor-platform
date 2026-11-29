import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';
import { BookingStatusStepper } from '@/components/shared/BookingStatusStepper';
import { SafetyReportModal } from '@/components/shared/SafetyReportModal';
import { ScheduleLessonModal } from '@/components/tutor/ScheduleLessonModal';
import { Alert } from '@/components/ui/Alert';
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
import { formatEatDate } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, tutorService } from '@/services';
import type { ResolvedBookingItem } from '@/services/interfaces/bookingService';
import type { TutorVerificationStatus } from '@/types/domain';

type RequestFilterTab = 'REQUESTED' | 'ACCEPTED_ACTIVE' | 'CLOSED';

export function TutorRequestsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<TutorVerificationStatus>('VERIFIED');
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });
  const [activeTab, setActiveTab] = useState<RequestFilterTab>('REQUESTED');

  const [banner, setBanner] = useState<{ variant: 'success' | 'warning' | 'danger'; text: string } | null>(
    null,
  );
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  // Decline modal state
  const [declineTarget, setDeclineTarget] = useState<ResolvedBookingItem | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);

  // Schedule modal state
  const [scheduleDefaultBookingId, setScheduleDefaultBookingId] = useState<string | undefined>();
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  // Safety report modal state
  const [safetyContext, setSafetyContext] = useState<{
    bookingId: string;
    contextLabel: string;
  } | null>(null);

  const loadRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [list, bundle, taxMaps] = await Promise.all([
        bookingService.getBookingsForTutor(user.id),
        tutorService.getTutorBundleByUserId(user.id),
        loadTaxonomyMaps(),
      ]);
      setBookings(list);
      if (bundle) {
        setVerificationStatus(bundle.tutor.verificationStatus);
      }
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests, dataVersion]);

  const counts = useMemo(() => {
    const requested = bookings.filter((b) => b.booking.status === 'REQUESTED').length;
    const acceptedActive = bookings.filter(
      (b) => b.booking.status === 'ACCEPTED' || b.booking.status === 'ACTIVE',
    ).length;
    const closed = bookings.filter(
      (b) =>
        b.booking.status === 'REJECTED' ||
        b.booking.status === 'CANCELLED' ||
        b.booking.status === 'COMPLETED',
    ).length;
    return {
      REQUESTED: requested,
      ACCEPTED_ACTIVE: acceptedActive,
      CLOSED: closed,
    };
  }, [bookings]);

  const eligibleScheduleBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.booking.status === 'ACCEPTED' || b.booking.status === 'ACTIVE',
      ),
    [bookings],
  );

  const visibleBookings = useMemo(() => {
    if (activeTab === 'REQUESTED') {
      return bookings.filter((b) => b.booking.status === 'REQUESTED');
    }
    if (activeTab === 'ACCEPTED_ACTIVE') {
      return bookings.filter(
        (b) => b.booking.status === 'ACCEPTED' || b.booking.status === 'ACTIVE',
      );
    }
    return bookings.filter(
      (b) =>
        b.booking.status === 'REJECTED' ||
        b.booking.status === 'CANCELLED' ||
        b.booking.status === 'COMPLETED',
    );
  }, [bookings, activeTab]);

  async function handleAccept(item: ResolvedBookingItem) {
    if (!user) return;
    setAcceptingId(item.booking.id);
    setBanner(null);
    try {
      await bookingService.acceptBooking(item.booking.id, user.id);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Accepted tutoring request for ${item.student.fullName}. Parent contact details are unlocked and you can now schedule lessons.`,
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to accept booking request.',
      });
    } finally {
      setAcceptingId(null);
    }
  }

  function openDeclineModal(item: ResolvedBookingItem) {
    setDeclineTarget(item);
    setDeclineReason('');
    setDeclineError(null);
  }

  async function handleConfirmDecline(e: FormEvent) {
    e.preventDefault();
    if (!user || !declineTarget) return;
    setDeclineError(null);
    setDeclining(true);
    try {
      await bookingService.rejectBooking(declineTarget.booking.id, user.id, declineReason);
      setDeclineTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'warning',
        text: 'Request declined and parent notified.',
      });
    } catch (err) {
      setDeclineError(err instanceof Error ? err.message : 'Unable to decline request.');
    } finally {
      setDeclining(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: RequestFilterTab; label: string; count: number }> = [
    { key: 'REQUESTED', label: 'Pending Requests', count: counts.REQUESTED },
    { key: 'ACCEPTED_ACTIVE', label: 'Accepted & Active', count: counts.ACCEPTED_ACTIVE },
    { key: 'CLOSED', label: 'Declined & Cancelled', count: counts.CLOSED },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
            Booking Requests
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            Review incoming parent requests with RBAC-scoped student learning profiles, accept or
            decline with a clear reason, and schedule sessions.
          </p>
        </div>

        <Link to="/tutor/schedule" className="shrink-0">
          <Button variant="outline" leftIcon={<CalendarDays className="h-4 w-4" />}>
            Go to My Schedule
          </Button>
        </Link>
      </div>

      {/* Pending KYC Warning */}
      {verificationStatus === 'PENDING' && (
        <Alert
          variant="warning"
          title="Verification Pending"
          action={
            <Link to="/tutor/profile">
              <Button size="sm" variant="outline">
                Review Credentials
              </Button>
            </Link>
          }
        >
          Your profile is currently awaiting Administrator verification. You will begin receiving
          parent booking requests as soon as Admin approves your profile.
        </Alert>
      )}

      {verificationStatus === 'REJECTED' && (
        <Alert variant="danger" title="Profile Requires Resubmission">
          Your tutor credentials were flagged for updates. Update your documents under Profile &amp;
          Credentials to reappear in parent discovery.
        </Alert>
      )}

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

      {/* Request Cards */}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visibleBookings.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={
            activeTab === 'REQUESTED'
              ? 'No pending booking requests'
              : 'No bookings in this category'
          }
          description={
            activeTab === 'REQUESTED'
              ? 'New parent requests matching your verified subjects and availability will appear here.'
              : 'Engagements matching this filter tab will appear here.'
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleBookings.map((item) => {
            const { booking, parentName, parentSubCity, student } = item;
            const subjectName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;
            const currName =
              taxonomy.curriculumMap.get(student.curriculumId)?.name ?? student.curriculumId;
            const gradeName = taxonomy.gradeMap.get(student.gradeId)?.name ?? student.gradeId;

            return (
              <Card
                key={booking.id}
                className={cn(
                  booking.status === 'REQUESTED' && 'border-amber-300 bg-amber-50/15',
                )}
              >
                <CardContent className="space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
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
                            Trial Request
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

                      <BookingStatusStepper status={booking.status} compact />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end shrink-0">
                      <span className="font-display text-base font-bold text-brand-900">
                        {booking.agreedRateEtb} {BRAND_CONFIG.currencyCode}/hr
                      </span>
                      <span className="text-xs text-text-secondary">
                        Requested {formatEatDate(booking.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* RBAC-Scoped Student Profile Snapshot */}
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-2 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-brand-700" />
                        Parent: <strong className="text-text-primary">{parentName}</strong> ({parentSubCity})
                      </span>
                      {student.schoolName && (
                        <span>
                          School: <strong className="text-text-primary">{student.schoolName}</strong>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-text-secondary leading-relaxed">
                      <strong className="text-text-primary">Student Learning Needs:</strong>{' '}
                      {student.learningNeeds}
                    </p>

                    {booking.preferredScheduleNote && (
                      <p className="text-xs text-brand-900 font-medium flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                        Preferred Schedule: {booking.preferredScheduleNote}
                      </p>
                    )}

                    {booking.deliveryMode === 'PHYSICAL' && booking.locationDetails && (
                      <p className="text-xs text-text-secondary flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                        Location: {booking.locationDetails}
                      </p>
                    )}
                  </div>

                  {booking.rejectionReason && (
                    <Alert variant="danger" title="Declined Reason">
                      {booking.rejectionReason}
                    </Alert>
                  )}

                  {booking.cancellationReason && (
                    <Alert variant="warning" title={`Cancelled (${booking.cancelledByRole ?? 'USER'})`}>
                      {booking.cancellationReason}
                    </Alert>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {booking.status === 'REQUESTED' && (
                        <>
                          <Button
                            size="sm"
                            className="bg-status-verified hover:bg-emerald-700 text-white"
                            isLoading={acceptingId === booking.id}
                            leftIcon={<CheckCircle2 className="h-4 w-4" />}
                            onClick={() => handleAccept(item)}
                          >
                            Accept Request
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-red-200 text-status-danger hover:bg-red-50"
                            leftIcon={<XCircle className="h-4 w-4" />}
                            onClick={() => openDeclineModal(item)}
                          >
                            Decline
                          </Button>
                        </>
                      )}

                      {(booking.status === 'ACCEPTED' || booking.status === 'ACTIVE') && (
                        <>
                          <Button
                            size="sm"
                            leftIcon={<CalendarPlus className="h-4 w-4" />}
                            onClick={() => {
                              setScheduleDefaultBookingId(booking.id);
                              setScheduleModalOpen(true);
                            }}
                          >
                            Schedule Lesson
                          </Button>
                          <Link to="/tutor/schedule">
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<CalendarDays className="h-4 w-4" />}
                            >
                              View Schedule ({item.lessons.length})
                            </Button>
                          </Link>
                        </>
                      )}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-200 text-status-danger hover:bg-red-50"
                      leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                      onClick={() =>
                        setSafetyContext({
                          bookingId: booking.id,
                          contextLabel: `Booking: ${student.fullName} • ${subjectName} (Parent: ${parentName})`,
                        })
                      }
                    >
                      Report Conduct / Safety Issue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Decline Request Modal */}
      <Modal
        isOpen={Boolean(declineTarget)}
        onClose={() => {
          if (!declining) setDeclineTarget(null);
        }}
        size="sm"
        title="Decline Booking Request"
        description={
          declineTarget
            ? `Provide a polite explanation for ${declineTarget.parentName} (required)`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={declining}
              onClick={() => setDeclineTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="decline-booking-form"
              variant="danger"
              isLoading={declining}
            >
              Confirm Decline
            </Button>
          </>
        }
      >
        <form id="decline-booking-form" onSubmit={handleConfirmDecline} className="space-y-4">
          {declineError && <Alert variant="danger">{declineError}</Alert>}
          <Textarea
            label="Reason for Declining"
            placeholder="e.g., Currently fully booked during Saturday mornings..."
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            rows={3}
            required
          />
        </form>
      </Modal>

      {/* Schedule Lesson Modal */}
      <ScheduleLessonModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        eligibleBookings={eligibleScheduleBookings}
        defaultBookingId={scheduleDefaultBookingId}
        onScheduled={() =>
          setBanner({
            variant: 'success',
            text: 'Lesson scheduled and parent notified.',
          })
        }
      />

      {/* Safety Report Modal */}
      {safetyContext && (
        <SafetyReportModal
          isOpen={Boolean(safetyContext)}
          onClose={() => setSafetyContext(null)}
          bookingId={safetyContext.bookingId}
          contextLabel={safetyContext.contextLabel}
          onSubmitted={() =>
            setBanner({
              variant: 'success',
              text: 'Conduct / safety report submitted to Platform Administrators.',
            })
          }
        />
      )}
    </div>
  );
}
