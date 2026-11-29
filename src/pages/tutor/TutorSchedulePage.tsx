import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  ExternalLink,
  MapPin,
  ShieldAlert,
  Video,
} from 'lucide-react';
import { SafetyReportModal } from '@/components/shared/SafetyReportModal';
import { CompleteLessonModal } from '@/components/tutor/CompleteLessonModal';
import { ScheduleLessonModal } from '@/components/tutor/ScheduleLessonModal';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatTimeRange } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService } from '@/services';
import type { ResolvedBookingItem, ResolvedLessonItem } from '@/services/interfaces/bookingService';

type ScheduleFilterTab = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED_NO_SHOW';

export function TutorSchedulePage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });
  const [activeTab, setActiveTab] = useState<ScheduleFilterTab>('SCHEDULED');
  const [banner, setBanner] = useState<{ variant: 'success' | 'warning' | 'danger'; text: string } | null>(
    null,
  );

  // Modals
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<ResolvedLessonItem | null>(null);
  const [editLinkTarget, setEditLinkTarget] = useState<ResolvedLessonItem | null>(null);
  const [meetingUrlDraft, setMeetingUrlDraft] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [savingLink, setSavingLink] = useState(false);

  const [safetyContext, setSafetyContext] = useState<{
    bookingId: string;
    lessonId?: string;
    contextLabel: string;
  } | null>(null);

  const loadSchedule = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [bookingList, taxMaps] = await Promise.all([
        bookingService.getBookingsForTutor(user.id),
        loadTaxonomyMaps(),
      ]);
      setBookings(bookingList);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule, dataVersion]);

  const eligibleBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.booking.status === 'ACCEPTED' || b.booking.status === 'ACTIVE',
      ),
    [bookings],
  );

  const allLessonItems = useMemo<ResolvedLessonItem[]>(() => {
    const items: ResolvedLessonItem[] = [];
    for (const b of bookings) {
      for (const l of b.lessons) {
        items.push({
          lesson: l.lesson,
          attendance: l.attendance,
          booking: b.booking,
          studentName: b.student.fullName,
          parentName: b.parentName,
          tutorName: b.tutor.fullName,
        });
      }
    }
    return items;
  }, [bookings]);

  const counts = useMemo(() => {
    const scheduled = allLessonItems.filter((i) => i.lesson.status === 'SCHEDULED').length;
    const completed = allLessonItems.filter((i) => i.lesson.status === 'COMPLETED').length;
    const cancelledNoShow = allLessonItems.filter(
      (i) => i.lesson.status === 'CANCELLED' || i.lesson.status === 'NO_SHOW',
    ).length;
    return {
      SCHEDULED: scheduled,
      COMPLETED: completed,
      CANCELLED_NO_SHOW: cancelledNoShow,
    };
  }, [allLessonItems]);

  const visibleLessons = useMemo(() => {
    if (activeTab === 'SCHEDULED') {
      return allLessonItems
        .filter((i) => i.lesson.status === 'SCHEDULED')
        .sort((a, b) => a.lesson.scheduledStart.localeCompare(b.lesson.scheduledStart));
    }
    if (activeTab === 'COMPLETED') {
      return allLessonItems
        .filter((i) => i.lesson.status === 'COMPLETED')
        .sort((a, b) => b.lesson.scheduledStart.localeCompare(a.lesson.scheduledStart));
    }
    return allLessonItems
      .filter((i) => i.lesson.status === 'CANCELLED' || i.lesson.status === 'NO_SHOW')
      .sort((a, b) => b.lesson.scheduledStart.localeCompare(a.lesson.scheduledStart));
  }, [allLessonItems, activeTab]);

  function openEditLinkModal(item: ResolvedLessonItem) {
    setEditLinkTarget(item);
    setMeetingUrlDraft(item.lesson.meetingUrl ?? '');
    setLinkError(null);
  }

  async function handleSaveMeetingLink(e: FormEvent) {
    e.preventDefault();
    if (!user || !editLinkTarget) return;
    setLinkError(null);
    setSavingLink(true);
    try {
      await bookingService.updateLessonMeetingLink(
        editLinkTarget.lesson.id,
        user.id,
        meetingUrlDraft,
      );
      setEditLinkTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Online meeting link updated for parent and student.',
      });
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to save meeting URL.');
    } finally {
      setSavingLink(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: ScheduleFilterTab; label: string; count: number }> = [
    { key: 'SCHEDULED', label: 'Upcoming Scheduled', count: counts.SCHEDULED },
    { key: 'COMPLETED', label: 'Completed & Attendance', count: counts.COMPLETED },
    { key: 'CANCELLED_NO_SHOW', label: 'Cancelled & No-Show', count: counts.CANCELLED_NO_SHOW },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
            Lesson Schedule &amp; Attendance
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            Schedule single or weekly recurring lessons (overlap-protected), attach Zoom/Meet
            links, and record attendance and punctuality.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <Button
            leftIcon={<CalendarPlus className="h-4 w-4" />}
            disabled={eligibleBookings.length === 0}
            title={
              eligibleBookings.length === 0
                ? 'Accept a booking request first before scheduling lessons'
                : 'Schedule a new single or weekly lesson'
            }
            onClick={() => setScheduleOpen(true)}
          >
            Schedule New Lesson
          </Button>
          {eligibleBookings.length === 0 && (
            <span className="text-[11px] text-text-secondary">
              Accept a request on{' '}
              <Link to="/tutor/requests" className="text-brand-700 underline">
                Booking Requests
              </Link>{' '}
              first.
            </span>
          )}
        </div>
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

      {/* Lessons List */}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visibleLessons.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No sessions in this view"
          description={
            activeTab === 'SCHEDULED'
              ? 'Use "Schedule New Lesson" to add upcoming physical or online sessions for your accepted bookings.'
              : 'Completed, cancelled, or no-show sessions will appear here once recorded.'
          }
          action={
            activeTab === 'SCHEDULED' && eligibleBookings.length > 0 ? (
              <Button leftIcon={<CalendarPlus className="h-4 w-4" />} onClick={() => setScheduleOpen(true)}>
                Schedule New Lesson
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleLessons.map((item) => {
            const { lesson, attendance, booking, studentName } = item;
            const subjectName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;
            const gradeName = taxonomy.gradeMap.get(booking.gradeId)?.name ?? booking.gradeId;

            return (
              <Card key={lesson.id}>
                <CardContent className="space-y-3.5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-bold text-text-primary">
                          {formatEatDate(lesson.scheduledStart)} •{' '}
                          {formatEatTimeRange(lesson.scheduledStart, lesson.scheduledEnd)}
                        </span>
                        <Badge
                          variant={
                            lesson.status === 'SCHEDULED'
                              ? 'info'
                              : lesson.status === 'COMPLETED'
                                ? 'verified'
                                : lesson.status === 'CANCELLED'
                                  ? 'neutral'
                                  : 'danger'
                          }
                        >
                          {lesson.status}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                        <span className="font-semibold text-text-primary">{studentName}</span>
                        <Badge variant="brand" icon={<BookOpen className="h-3 w-3" />}>
                          {subjectName}
                        </Badge>
                        <Badge variant="neutral">{gradeName}</Badge>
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
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {lesson.status === 'SCHEDULED' && (
                        <>
                          <Button
                            size="sm"
                            leftIcon={<ClipboardCheck className="h-4 w-4" />}
                            onClick={() => setCompleteTarget(item)}
                          >
                            Log Completion / Attendance
                          </Button>
                          {booking.deliveryMode === 'ONLINE' && (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                              onClick={() => openEditLinkModal(item)}
                            >
                              {lesson.meetingUrl ? 'Edit Meeting Link' : 'Add Meeting Link'}
                            </Button>
                          )}
                        </>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-status-danger hover:bg-red-50"
                        leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setSafetyContext({
                            bookingId: booking.id,
                            lessonId: lesson.id,
                            contextLabel: `Lesson: ${studentName} • ${subjectName} (${formatEatDate(
                              lesson.scheduledStart,
                            )})`,
                          })
                        }
                      >
                        Report Safety Issue
                      </Button>
                    </div>
                  </div>

                  {/* Location / Online Link Details */}
                  {booking.deliveryMode === 'PHYSICAL' ? (
                    booking.locationDetails && (
                      <div className="rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-2.5 text-xs text-text-secondary flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                        <span>{booking.locationDetails}</span>
                      </div>
                    )
                  ) : (
                    <div className="rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Video className="h-3.5 w-3.5 text-status-info shrink-0" />
                        {lesson.meetingUrl ? (
                          <a
                            href={lesson.meetingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-brand-700 hover:underline inline-flex items-center gap-1 break-all"
                          >
                            <span>{lesson.meetingUrl}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-text-secondary">
                            No online classroom URL attached yet (PO-05).
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Completed Attendance Strip */}
                  {lesson.status === 'COMPLETED' && attendance && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={attendance.studentPresent ? 'verified' : 'danger'}>
                          {attendance.studentPresent ? 'Student Present' : 'Student Absent'}
                        </Badge>
                        <Badge
                          variant={attendance.tutorPunctualityMins === 0 ? 'verified' : 'pending'}
                        >
                          {attendance.tutorPunctualityMins === 0
                            ? 'Punctuality: On Time'
                            : `Punctuality: +${attendance.tutorPunctualityMins} mins late`}
                        </Badge>
                        {lesson.parentConfirmedAt ? (
                          <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                            Parent Confirmed
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Awaiting Parent Confirmation</Badge>
                        )}
                      </div>
                      {lesson.lessonNotes && (
                        <p className="text-text-secondary">
                          <strong className="text-text-primary">Lesson Notes:</strong>{' '}
                          {lesson.lessonNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Cancelled / No-Show Strip */}
                  {(lesson.status === 'CANCELLED' || lesson.status === 'NO_SHOW') && attendance && (
                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3 flex flex-wrap items-center gap-2 text-xs">
                      {attendance.isLateCancellation && (
                        <Badge variant="danger">Late Cancellation (&lt; 24h)</Badge>
                      )}
                      {attendance.cancelledByRole && (
                        <Badge variant="neutral">Cancelled by {attendance.cancelledByRole}</Badge>
                      )}
                      <span className="text-text-secondary">
                        <strong className="text-text-primary">Reason:</strong>{' '}
                        {attendance.cancellationReason}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Schedule Lesson Modal */}
      <ScheduleLessonModal
        isOpen={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        eligibleBookings={eligibleBookings}
        onScheduled={() =>
          setBanner({
            variant: 'success',
            text: 'Lesson(s) scheduled cleanly and added to your calendar.',
          })
        }
      />

      {/* Complete / Cancel / No-Show Modal */}
      <CompleteLessonModal
        isOpen={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        lessonItem={completeTarget}
        onUpdated={() =>
          setBanner({
            variant: 'success',
            text: 'Session outcome and attendance record saved.',
          })
        }
      />

      {/* Edit Online Meeting URL Modal (PO-05) */}
      <Modal
        isOpen={Boolean(editLinkTarget)}
        onClose={() => {
          if (!savingLink) setEditLinkTarget(null);
        }}
        size="sm"
        title="Online Classroom Meeting Link (PO-05)"
        description="Paste a Zoom, Google Meet, or Jitsi meeting URL starting with https:// or http://."
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingLink}
              onClick={() => setEditLinkTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="edit-meeting-url-form" isLoading={savingLink}>
              Save Meeting Link
            </Button>
          </>
        }
      >
        <form id="edit-meeting-url-form" onSubmit={handleSaveMeetingLink} className="space-y-4">
          {linkError && <Alert variant="danger">{linkError}</Alert>}
          <Input
            label="Meeting URL"
            type="url"
            value={meetingUrlDraft}
            onChange={(e) => setMeetingUrlDraft(e.target.value)}
            placeholder="https://meet.google.com/brp-session"
            leftAddon={<Video className="h-4 w-4 text-status-info" />}
            required
          />
        </form>
      </Modal>

      {/* Safety Report Modal */}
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
