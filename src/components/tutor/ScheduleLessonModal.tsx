import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Video } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { useAuth } from '@/context/AuthContext';
import { getTomorrowEatDateString, toEatIsoFromInputs } from '@/lib/dateUtils';
import { bookingService, curriculumService } from '@/services';
import type { ResolvedBookingItem } from '@/services/interfaces/bookingService';
import type { Subject } from '@/types/domain';

export interface ScheduleLessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  eligibleBookings: ResolvedBookingItem[];
  defaultBookingId?: string;
  onScheduled: () => void;
}

const RECURRENCE_OPTIONS: SelectOption[] = [
  { value: '1', label: 'Single Lesson' },
  { value: '2', label: 'Weekly × 2 weeks' },
  { value: '3', label: 'Weekly × 3 weeks' },
  { value: '4', label: 'Weekly × 4 weeks' },
];

export function ScheduleLessonModal({
  isOpen,
  onClose,
  eligibleBookings,
  defaultBookingId,
  onScheduled,
}: ScheduleLessonModalProps) {
  const { user, bumpDataVersion } = useAuth();
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());

  const [bookingId, setBookingId] = useState('');
  const [dateStr, setDateStr] = useState(getTomorrowEatDateString());
  const [startTime, setStartTime] = useState('16:30');
  const [endTime, setEndTime] = useState('18:00');
  const [repeatWeeks, setRepeatWeeks] = useState('1');
  const [meetingUrl, setMeetingUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    async function loadSubjects() {
      const curricula = await curriculumService.getCurricula(false);
      const sMap = new Map<string, Subject>();
      await Promise.all(
        curricula.map(async (curr) => {
          const subjects = await curriculumService.getSubjectsByCurriculum(curr.id, false);
          subjects.forEach((s) => sMap.set(s.id, s));
        }),
      );
      if (active) setSubjectMap(sMap);
    }

    loadSubjects();
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const validDefault =
      defaultBookingId && eligibleBookings.some((b) => b.booking.id === defaultBookingId)
        ? defaultBookingId
        : eligibleBookings[0]?.booking.id ?? '';
    setBookingId(validDefault);
    setDateStr(getTomorrowEatDateString());
    setStartTime('16:30');
    setEndTime('18:00');
    setRepeatWeeks('1');
    setMeetingUrl('');
    setError(null);
    setSubmitting(false);
  }, [isOpen, defaultBookingId, eligibleBookings]);

  const selectedBooking = useMemo(
    () => eligibleBookings.find((item) => item.booking.id === bookingId) ?? null,
    [eligibleBookings, bookingId],
  );

  const bookingOptions: SelectOption[] = useMemo(
    () =>
      eligibleBookings.map((item) => {
        const subjectName = subjectMap.get(item.booking.subjectId)?.name ?? item.booking.subjectId;
        const mode = item.booking.deliveryMode === 'ONLINE' ? 'Online' : 'In-Person';
        return {
          value: item.booking.id,
          label: `${item.student.fullName} • ${subjectName} (${mode} — ${item.booking.status})`,
        };
      }),
    [eligibleBookings, subjectMap],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !selectedBooking) return;

    setError(null);
    if (!dateStr || !startTime || !endTime) {
      setError('Please select date, start time, and end time.');
      return;
    }

    const scheduledStart = toEatIsoFromInputs(dateStr, startTime);
    const scheduledEnd = toEatIsoFromInputs(dateStr, endTime);

    setSubmitting(true);
    try {
      await bookingService.scheduleLessons(user.id, {
        bookingId: selectedBooking.booking.id,
        scheduledStart,
        scheduledEnd,
        repeatWeeks: Number(repeatWeeks) || 1,
        meetingUrl:
          selectedBooking.booking.deliveryMode === 'ONLINE' && meetingUrl.trim()
            ? meetingUrl.trim()
            : undefined,
      });
      bumpDataVersion();
      onScheduled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule lesson.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="md"
      title="Schedule Tutoring Lesson"
      description="Times use East Africa Time (EAT, UTC+3). Overlapping sessions across your bookings are automatically blocked."
      footer={
        <>
          <Button variant="outline" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          {eligibleBookings.length > 0 && (
            <Button
              type="submit"
              form="schedule-lesson-form"
              isLoading={submitting}
              leftIcon={<CalendarPlus className="h-4 w-4" />}
            >
              Confirm Schedule
            </Button>
          )}
        </>
      }
    >
      {eligibleBookings.length === 0 ? (
        <Alert variant="warning" title="No Accepted or Active Bookings">
          Accept an incoming parent request on your Booking Requests page before scheduling lessons.
        </Alert>
      ) : (
        <form id="schedule-lesson-form" onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="danger" title="Scheduling Blocked">
              {error}
            </Alert>
          )}

          <Select
            label="Engagement / Booking"
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            options={bookingOptions}
            required
          />

          {selectedBooking?.booking.status === 'ACCEPTED' && (
            <Alert variant="info">
              Scheduling the first lesson will automatically transition this booking from{' '}
              <strong>ACCEPTED</strong> to <strong>ACTIVE</strong>.
            </Alert>
          )}

          {selectedBooking?.booking.preferredScheduleNote && (
            <div className="rounded-lg border border-border-subtle bg-surface-canvas px-3 py-2 text-xs text-text-secondary">
              <strong className="text-text-primary">Parent&apos;s preferred slot:</strong>{' '}
              {selectedBooking.booking.preferredScheduleNote}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Lesson Date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
            />
            <Input
              label="Start Time (EAT)"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="End Time (EAT)"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>

          <Select
            label="Recurrence"
            value={repeatWeeks}
            onChange={(e) => setRepeatWeeks(e.target.value)}
            options={RECURRENCE_OPTIONS}
            helperText="Weekly recurrence repeats on the same day and EAT time window."
          />

          {selectedBooking?.booking.deliveryMode === 'ONLINE' && (
            <Input
              label="Online Meeting URL (PO-05)"
              type="url"
              value={meetingUrl}
              onChange={(e) => setMeetingUrl(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij"
              leftAddon={<Video className="h-4 w-4 text-status-info" />}
              helperText="Optional now — paste a Zoom, Google Meet, or Jitsi link (must start with https:// or http://)."
            />
          )}
        </form>
      )}
    </Modal>
  );
}
