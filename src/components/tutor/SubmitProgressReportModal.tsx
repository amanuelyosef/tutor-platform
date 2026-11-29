import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ClipboardCheck, Sparkles } from 'lucide-react';
import { NonClinicalDisclaimerBanner } from '@/components/shared/NonClinicalDisclaimerBanner';
import { StarRatingInput } from '@/components/shared/StarRatingInput';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { progressService } from '@/services';
import type { Booking, ProgressReport, Subject } from '@/types/domain';

export interface AssignedBookingOption {
  booking: Booking;
  studentName: string;
  existingReportsCount: number;
}

export interface SubmitProgressReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  tutorUserId: string;
  assignedBookings: AssignedBookingOption[];
  subjectMap: Map<string, Subject>;
  defaultBookingId?: string;
  onSuccess: (report: ProgressReport) => void;
}

const MASTERY_LEVELS: Array<{ value: number; shortLabel: string }> = [
  { value: 1, shortLabel: '1 • Emerging' },
  { value: 2, shortLabel: '2 • Developing' },
  { value: 3, shortLabel: '3 • Proficient' },
  { value: 4, shortLabel: '4 • Strong' },
  { value: 5, shortLabel: '5 • Mastery' },
];

function getEatDateOffset(daysOffset: number): string {
  const d = new Date(Date.now() + 3 * 3_600_000 + daysOffset * 86_400_000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function SubmitProgressReportModal({
  isOpen,
  onClose,
  tutorUserId,
  assignedBookings,
  subjectMap,
  defaultBookingId,
  onSuccess,
}: SubmitProgressReportModalProps) {
  const [bookingId, setBookingId] = useState('');
  const [periodStart, setPeriodStart] = useState(() => getEatDateOffset(-7));
  const [periodEnd, setPeriodEnd] = useState(() => getEatDateOffset(0));
  const [topicsCovered, setTopicsCovered] = useState('');
  const [masteryScore, setMasteryScore] = useState(4);
  const [assessmentPercent, setAssessmentPercent] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [attentionAreas, setAttentionAreas] = useState('');
  const [recommendations, setRecommendations] = useState('');

  // Classroom Engagement Rubrics (FR-032)
  const [participation, setParticipation] = useState(4);
  const [motivation, setMotivation] = useState(4);
  const [confidence, setConfidence] = useState(4);
  const [engagement, setEngagement] = useState(4);
  const [behavioralComment, setBehavioralComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const preferred =
      defaultBookingId && assignedBookings.some((item) => item.booking.id === defaultBookingId)
        ? defaultBookingId
        : assignedBookings[0]?.booking.id ?? '';
    setBookingId(preferred);
    setPeriodStart(getEatDateOffset(-7));
    setPeriodEnd(getEatDateOffset(0));
    setTopicsCovered('');
    setMasteryScore(4);
    setAssessmentPercent('');
    setAreasOfImprovement('');
    setAttentionAreas('');
    setRecommendations('');
    setParticipation(4);
    setMotivation(4);
    setConfidence(4);
    setEngagement(4);
    setBehavioralComment('');
    setError(null);
  }, [isOpen, defaultBookingId, assignedBookings]);

  const selectedBookingItem = useMemo(
    () => assignedBookings.find((item) => item.booking.id === bookingId) ?? null,
    [assignedBookings, bookingId],
  );

  const isAutoBaseline = (selectedBookingItem?.existingReportsCount ?? 0) === 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!bookingId) {
      setError('Please select an assigned student booking.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const parsedAssessment =
        assessmentPercent.trim() === '' ? undefined : Number(assessmentPercent.trim());
      if (parsedAssessment !== undefined && !Number.isFinite(parsedAssessment)) {
        throw new Error('Assessment score must be a valid number between 0 and 100.');
      }

      const created = await progressService.submitReport(tutorUserId, {
        bookingId,
        periodStart,
        periodEnd,
        topicsCovered,
        masteryScore,
        assessmentPercent: parsedAssessment,
        areasOfImprovement,
        attentionAreas,
        recommendations,
        behavioralNotes: {
          participation,
          motivation,
          confidence,
          engagement,
          comment: behavioralComment,
        },
      });
      onSuccess(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save progress report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Submit Structured Progress Report"
      description="Record topic mastery, assessment metrics, recommendations, and classroom engagement notes (FR-027 – FR-032)."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="progress-report-form"
            isLoading={submitting}
            disabled={assignedBookings.length === 0}
            leftIcon={<ClipboardCheck className="h-4 w-4" />}
          >
            Publish Progress Report
          </Button>
        </>
      }
    >
      <form id="progress-report-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger" title="Check Report Details">
            {error}
          </Alert>
        )}

        {/* Booking Selector + Baseline Indicator */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="report-booking-select" className="text-sm font-medium text-text-primary">
              Assigned Student &amp; Subject <span className="text-status-danger">*</span>
            </label>
            {selectedBookingItem && (
              <Badge
                variant={isAutoBaseline ? 'pending' : 'brand'}
                icon={<Sparkles className="h-3 w-3" />}
              >
                {isAutoBaseline
                  ? 'Baseline Report (1st Report for Booking)'
                  : `Follow-up Report #${selectedBookingItem.existingReportsCount + 1}`}
              </Badge>
            )}
          </div>

          <Select
            id="report-booking-select"
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            required
          >
            {assignedBookings.length === 0 ? (
              <option value="">No active or completed bookings assigned</option>
            ) : (
              assignedBookings.map(({ booking, studentName, existingReportsCount }) => {
                const subjName = subjectMap.get(booking.subjectId)?.name ?? 'Subject';
                return (
                  <option key={booking.id} value={booking.id}>
                    {studentName} — {subjName} ({booking.status} • {existingReportsCount} prior{' '}
                    {existingReportsCount === 1 ? 'report' : 'reports'})
                  </option>
                );
              })
            )}
          </Select>
        </div>

        {/* Reporting Period */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Period Start Date"
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            required
          />
          <Input
            label="Period End Date"
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            required
          />
        </div>

        {/* Topics Covered */}
        <Input
          label="Topics Covered"
          placeholder="e.g., Wave Properties, Refraction & Past Paper 2 Questions"
          value={topicsCovered}
          onChange={(e) => setTopicsCovered(e.target.value)}
          required
        />

        {/* Mastery Score 1-5 Pills + Optional Assessment % */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
          <div className="sm:col-span-8 space-y-1.5">
            <span className="block text-sm font-medium text-text-primary">
              Subject Mastery Score (1–5) <span className="text-status-danger">*</span>
            </span>
            <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-1.5">
              {MASTERY_LEVELS.map((lvl) => {
                const selected = masteryScore === lvl.value;
                return (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => setMasteryScore(lvl.value)}
                    aria-pressed={selected}
                    className={cn(
                      'rounded-lg border px-2 py-2 text-xs font-semibold transition-colors text-center cursor-pointer',
                      selected
                        ? 'border-brand-700 bg-brand-700 text-white shadow-xs'
                        : 'border-border-subtle bg-surface-canvas text-text-primary hover:border-brand-700/40',
                    )}
                  >
                    {lvl.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sm:col-span-4">
            <Input
              label="Assessment % (Optional)"
              type="number"
              min={0}
              max={100}
              placeholder="e.g. 92"
              value={assessmentPercent}
              onChange={(e) => setAssessmentPercent(e.target.value)}
              helperText="0–100 quiz or mock score"
            />
          </div>
        </div>

        {/* Narrative Academic Sections */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Textarea
            label="Strengths & Areas of Improvement"
            rows={2}
            placeholder="Concepts mastered or steadily improving..."
            value={areasOfImprovement}
            onChange={(e) => setAreasOfImprovement(e.target.value)}
          />
          <Textarea
            label="Areas Requiring Attention"
            rows={2}
            placeholder="Specific misconceptions or exam skills to practice..."
            value={attentionAreas}
            onChange={(e) => setAttentionAreas(e.target.value)}
          />
        </div>

        <Textarea
          label="Structured Tutor Recommendations"
          rows={2}
          required
          placeholder="Concrete homework exercises, past papers, or study plan before next lesson..."
          value={recommendations}
          onChange={(e) => setRecommendations(e.target.value)}
        />

        {/* Classroom Engagement Rubrics + Mandatory Non-Clinical Disclaimer */}
        <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-3">
          <div>
            <h4 className="font-display text-sm font-bold text-text-primary">
              Classroom Engagement Rubrics
            </h4>
            <p className="text-xs text-text-secondary mt-0.5">
              Rate observed study habits during tutoring sessions (1 = Low, 5 = Consistently Strong)
            </p>
          </div>

          <NonClinicalDisclaimerBanner compact />

          <div className="space-y-2.5 pt-1">
            <StarRatingInput
              label="Classroom Participation"
              value={participation}
              onChange={setParticipation}
              size="sm"
            />
            <StarRatingInput
              label="Learning Motivation"
              value={motivation}
              onChange={setMotivation}
              size="sm"
            />
            <StarRatingInput
              label="Academic Confidence"
              value={confidence}
              onChange={setConfidence}
              size="sm"
            />
            <StarRatingInput
              label="Session Engagement"
              value={engagement}
              onChange={setEngagement}
              size="sm"
            />
          </div>

          <Textarea
            label="Optional Educational Observation Note"
            rows={2}
            placeholder="Brief non-clinical observation on study focus or classroom participation..."
            value={behavioralComment}
            onChange={(e) => setBehavioralComment(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
