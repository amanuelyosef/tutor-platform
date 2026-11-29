import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { StarRatingInput } from '@/components/shared/StarRatingInput';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { feedbackService } from '@/services';
import type { FeedbackEligibility } from '@/services/interfaces/feedbackService';
import type { ParentFeedback } from '@/types/domain';

export interface VerifiedFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  parentUserId: string;
  eligibility: FeedbackEligibility | null;
  subjectName: string;
  onSuccess: (feedback: ParentFeedback) => void;
}

const DEFAULT_RATINGS: ParentFeedback['ratings'] = {
  effectiveness: 5,
  punctuality: 5,
  communication: 5,
  professionalism: 5,
  engagement: 5,
  improvement: 5,
};

const DIMENSION_META: Array<{
  key: keyof ParentFeedback['ratings'];
  label: string;
  helper: string;
}> = [
  {
    key: 'effectiveness',
    label: 'Teaching Effectiveness',
    helper: 'Clarity of explanations and structured lesson delivery',
  },
  {
    key: 'punctuality',
    label: 'Punctuality',
    helper: 'Arrives on time and respects scheduled lesson windows',
  },
  {
    key: 'communication',
    label: 'Communication',
    helper: 'Responsiveness and clarity of updates shared with parents',
  },
  {
    key: 'professionalism',
    label: 'Professionalism',
    helper: 'Preparedness, conduct, and child safeguarding standards',
  },
  {
    key: 'engagement',
    label: 'Student Engagement',
    helper: 'Ability to motivate and actively involve the learner',
  },
  {
    key: 'improvement',
    label: 'Perceived Student Improvement',
    helper: 'Observable growth in confidence and subject understanding',
  },
];

export function VerifiedFeedbackModal({
  isOpen,
  onClose,
  parentUserId,
  eligibility,
  subjectName,
  onSuccess,
}: VerifiedFeedbackModalProps) {
  const [ratings, setRatings] = useState<ParentFeedback['ratings']>(DEFAULT_RATINGS);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !eligibility) return;
    if (eligibility.existingFeedback) {
      setRatings({ ...eligibility.existingFeedback.ratings });
      setComment(eligibility.existingFeedback.comment);
    } else {
      setRatings({ ...DEFAULT_RATINGS });
      setComment('');
    }
    setError(null);
  }, [isOpen, eligibility]);

  const liveAverage = useMemo(() => {
    const sum =
      ratings.effectiveness +
      ratings.punctuality +
      ratings.communication +
      ratings.professionalism +
      ratings.engagement +
      ratings.improvement;
    return (sum / 6).toFixed(1);
  }, [ratings]);

  if (!eligibility) {
    return null;
  }

  const isEditing = Boolean(eligibility.existingFeedback);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!eligibility) return;

    setError(null);
    setSubmitting(true);
    try {
      const saved = await feedbackService.submitOrUpdateFeedback(parentUserId, {
        bookingId: eligibility.bookingId,
        ratings,
        comment,
      });
      onSuccess(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save verified feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEditing ? 'Edit Your Verified Tutor Review' : 'Submit Verified Tutor Feedback'}
      description={`Evaluate ${eligibility.tutorName} for ${eligibility.studentName}'s ${subjectName} tutoring (FR-034 / FR-036).`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="verified-feedback-form" isLoading={submitting}>
            {isEditing ? 'Update Verified Review' : 'Submit Verified Review'}
          </Button>
        </>
      }
    >
      <form id="verified-feedback-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger" title="Review Submission Error">
            {error}
          </Alert>
        )}

        {/* Tutor + Verified Lessons Strip */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-display font-bold text-sm text-text-primary">
              {eligibility.tutorName} • {subjectName}
            </p>
            <p className="text-xs text-text-secondary mt-0.5">
              Student: {eligibility.studentName} •{' '}
              {isEditing
                ? 'One-review-per-booking policy: editing updates your existing review'
                : 'Your name stays anonymized on the tutor dashboard'}
            </p>
          </div>
          <Badge variant="verified" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
            Verified: {eligibility.completedLessonsCount} completed lessons
          </Badge>
        </div>

        {/* Live Overall Star Preview */}
        <div className="rounded-xl border border-border-subtle bg-surface-canvas px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              6-Dimension Composite Average
            </p>
            <p className="text-xs text-text-secondary mt-0.5">
              Feeds directly into the tutor&apos;s Bayesian performance score
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-accent-100 px-3 py-1.5">
            <Star className="h-4 w-4 fill-accent-500 text-accent-500" aria-hidden="true" />
            <span className="font-display text-lg font-extrabold text-amber-950 tabular-nums">
              {liveAverage}
            </span>
            <span className="text-xs font-medium text-amber-900">/ 5.0</span>
          </div>
        </div>

        {/* 6 Rating Dimensions */}
        <div className="rounded-xl border border-border-subtle bg-surface-card p-4 space-y-3.5 divide-y divide-border-subtle">
          {DIMENSION_META.map((dim, idx) => (
            <div key={dim.key} className={idx > 0 ? 'pt-3' : undefined}>
              <StarRatingInput
                label={dim.label}
                helperText={dim.helper}
                value={ratings[dim.key]}
                onChange={(nextVal) =>
                  setRatings((prev) => ({
                    ...prev,
                    [dim.key]: nextVal,
                  }))
                }
              />
            </div>
          ))}
        </div>

        {/* Written Review */}
        <Textarea
          label="Written Review"
          required
          rows={3}
          maxLength={600}
          showCount
          placeholder="Share specific, constructive observations about teaching clarity, lesson preparation, and student progress (minimum 10 characters)..."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </form>
    </Modal>
  );
}
