import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Ban, CheckCircle2, UserX } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Toggle } from '@/components/ui/Toggle';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime, formatEatTimeRange, getHoursUntilStart } from '@/lib/dateUtils';
import { bookingService } from '@/services';
import type { ResolvedLessonItem } from '@/services/interfaces/bookingService';

export interface CompleteLessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  lessonItem: ResolvedLessonItem | null;
  onUpdated: () => void;
}

type ModalMode = 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

const PUNCTUALITY_OPTIONS: SelectOption[] = [
  { value: '0', label: 'On Time — 0 mins' },
  { value: '5', label: '5 mins late' },
  { value: '10', label: '10 mins late' },
  { value: '15', label: '15 mins late' },
  { value: '20', label: '20+ mins late' },
];

export function CompleteLessonModal({
  isOpen,
  onClose,
  lessonItem,
  onUpdated,
}: CompleteLessonModalProps) {
  const { user, bumpDataVersion } = useAuth();
  const [mode, setMode] = useState<ModalMode>('COMPLETED');
  const [studentPresent, setStudentPresent] = useState(true);
  const [punctualityMins, setPunctualityMins] = useState('0');
  const [lessonNotes, setLessonNotes] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [noShowNote, setNoShowNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode('COMPLETED');
      setStudentPresent(true);
      setPunctualityMins('0');
      setLessonNotes('');
      setCancelReason('');
      setNoShowNote('');
      setSubmitting(false);
      setError(null);
    }
  }, [isOpen, lessonItem?.lesson.id]);

  if (!lessonItem) {
    return null;
  }

  const hoursUntilStart = getHoursUntilStart(lessonItem.lesson.scheduledStart);
  const isLateCancelWindow = hoursUntilStart < 24;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !lessonItem) return;
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'COMPLETED') {
        await bookingService.completeLesson(lessonItem.lesson.id, user.id, {
          studentPresent,
          tutorPunctualityMins: Number(punctualityMins) || 0,
          lessonNotes: lessonNotes.trim() || undefined,
        });
      } else if (mode === 'CANCELLED') {
        await bookingService.cancelLesson(lessonItem.lesson.id, user.id, 'TUTOR', {
          reason: cancelReason,
        });
      } else {
        await bookingService.markLessonNoShow(lessonItem.lesson.id, user.id, noShowNote);
      }

      bumpDataVersion();
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update lesson status.');
    } finally {
      setSubmitting(false);
    }
  }

  const tabs: Array<{ key: ModalMode; label: string; icon: typeof CheckCircle2 }> = [
    { key: 'COMPLETED', label: 'Mark Completed', icon: CheckCircle2 },
    { key: 'CANCELLED', label: 'Cancel Session', icon: Ban },
    { key: 'NO_SHOW', label: 'Student No-Show', icon: UserX },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="md"
      title={`Log Session Outcome — ${lessonItem.studentName}`}
      description={`${formatEatDateTime(lessonItem.lesson.scheduledStart)} (${formatEatTimeRange(lessonItem.lesson.scheduledStart, lessonItem.lesson.scheduledEnd)})`}
      footer={
        <>
          <Button variant="outline" disabled={submitting} onClick={onClose}>
            Close
          </Button>
          <Button
            type="submit"
            form="complete-lesson-form"
            variant={mode === 'COMPLETED' ? 'primary' : 'danger'}
            isLoading={submitting}
          >
            {mode === 'COMPLETED'
              ? 'Save Completion & Attendance'
              : mode === 'CANCELLED'
                ? 'Confirm Cancellation'
                : 'Record Student No-Show'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* 3 Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-surface-canvas p-1 border border-border-subtle">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setMode(tab.key);
                  setError(null);
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-card text-brand-900 shadow-xs border border-border-subtle'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <Alert variant="danger" title="Action Could Not Be Saved">
            {error}
          </Alert>
        )}

        <form id="complete-lesson-form" onSubmit={handleSubmit} className="space-y-4">
          {mode === 'COMPLETED' && (
            <>
              <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5">
                <Toggle
                  checked={studentPresent}
                  onChange={setStudentPresent}
                  label="Student Present"
                  description="Confirm whether the student attended this tutoring session."
                />
              </div>

              <Select
                label="Tutor Punctuality"
                value={punctualityMins}
                onChange={(e) => setPunctualityMins(e.target.value)}
                options={PUNCTUALITY_OPTIONS}
                required
              />

              <Textarea
                label="Brief Lesson Notes (Optional)"
                placeholder="Topics covered, homework assigned, or quick summary visible to parent & student..."
                value={lessonNotes}
                onChange={(e) => setLessonNotes(e.target.value)}
                rows={3}
                maxLength={500}
                showCount
              />
            </>
          )}

          {mode === 'CANCELLED' && (
            <>
              {isLateCancelWindow ? (
                <Alert
                  variant="danger"
                  title="Late Cancellation Warning (< 24 Hours)"
                  icon={<AlertTriangle className="h-5 w-5" />}
                >
                  Less than 24 hours before start: this will be flagged as a{' '}
                  <strong>Late Cancellation</strong> on attendance and reliability audit logs.
                </Alert>
              ) : (
                <Alert variant="info">
                  More than 24 hours remain before start — cancelling now will be recorded as a
                  standard notice cancellation.
                </Alert>
              )}

              <Textarea
                label="Cancellation Reason"
                placeholder="Provide a clear reason visible to the parent and Platform Admins (min 5 characters)..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={3}
                required
              />
            </>
          )}

          {mode === 'NO_SHOW' && (
            <>
              <Alert variant="warning" title="Student No-Show Record">
                Marking a session as No-Show logs <code>studentPresent: false</code> and notifies
                the supervising parent immediately.
              </Alert>

              <Textarea
                label="No-Show Note"
                placeholder="Record wait duration and outreach attempt (min 5 characters)..."
                value={noShowNote}
                onChange={(e) => setNoShowNote(e.target.value)}
                rows={3}
                required
              />
            </>
          )}
        </form>
      </div>
    </Modal>
  );
}
