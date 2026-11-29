import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useAuth } from '@/context/AuthContext';
import { safetyService } from '@/services';
import type { SafetyReportCategory, SafetyReportSeverity } from '@/types/domain';

export interface SafetyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  lessonId?: string;
  contextLabel: string;
  onSubmitted?: () => void;
}

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: 'INAPPROPRIATE_CONDUCT', label: 'Inappropriate Conduct' },
  { value: 'SAFETY_CONCERN', label: 'Child Safety Concern' },
  { value: 'NO_SHOW_DISPUTE', label: 'No-Show / Punctuality Dispute' },
  { value: 'COMMUNICATION_ISSUE', label: 'Communication Issue' },
  { value: 'OTHER', label: 'Other' },
];

const SEVERITY_OPTIONS: SelectOption[] = [
  { value: 'HIGH', label: 'HIGH — Immediate Safeguarding Priority' },
  { value: 'MEDIUM', label: 'MEDIUM — Conduct / Scheduling Review' },
];

function defaultSeverityForCategory(category: SafetyReportCategory): SafetyReportSeverity {
  return category === 'INAPPROPRIATE_CONDUCT' || category === 'SAFETY_CONCERN'
    ? 'HIGH'
    : 'MEDIUM';
}

export function SafetyReportModal({
  isOpen,
  onClose,
  bookingId,
  lessonId,
  contextLabel,
  onSubmitted,
}: SafetyReportModalProps) {
  const { user, bumpDataVersion } = useAuth();
  const [category, setCategory] = useState<SafetyReportCategory>('SAFETY_CONCERN');
  const [severity, setSeverity] = useState<SafetyReportSeverity>('HIGH');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory('SAFETY_CONCERN');
      setSeverity('HIGH');
      setDescription('');
      setSubmitting(false);
      setSubmittedSuccess(false);
      setError(null);
    }
  }, [isOpen, bookingId, lessonId]);

  function handleCategoryChange(nextCategory: SafetyReportCategory) {
    setCategory(nextCategory);
    setSeverity(defaultSeverityForCategory(nextCategory));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;

    setError(null);
    if (description.trim().length < 15) {
      setError('Please describe what happened in at least 15 characters so Admins can act promptly.');
      return;
    }

    setSubmitting(true);
    try {
      await safetyService.submitReport(user.id, user.role, {
        bookingId,
        lessonId,
        category,
        severity,
        description,
      });
      bumpDataVersion();
      setSubmittedSuccess(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit safety report.');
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
      title="Report Conduct / Safety Issue"
      description="Reports are routed immediately to Platform Administrators for priority review (SRS Sec 4.2)."
      footer={
        submittedSuccess ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="safety-report-form"
              variant="danger"
              isLoading={submitting}
              leftIcon={<ShieldAlert className="h-4 w-4" />}
            >
              Submit Priority Report
            </Button>
          </>
        )
      }
    >
      {submittedSuccess ? (
        <div className="space-y-4 py-2">
          <Alert
            variant="success"
            title="Safety Report Submitted"
            icon={<CheckCircle2 className="h-5 w-5" />}
          >
            Your report has been logged in the Platform Administrator priority safeguarding queue. An
            Admin will review the session records and follow up promptly.
          </Alert>
          <p className="text-xs text-text-secondary">
            Reference context: <strong className="text-text-primary">{contextLabel}</strong>
          </p>
        </div>
      ) : (
        <form id="safety-report-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50/60 px-3.5 py-2.5 text-xs text-red-950">
            <span className="font-semibold">Reporting Context:</span> {contextLabel}
          </div>

          {error && (
            <Alert variant="danger" title="Please review your report">
              {error}
            </Alert>
          )}

          <Select
            label="Issue Category"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value as SafetyReportCategory)}
            options={CATEGORY_OPTIONS}
            required
          />

          <Select
            label="Severity Level"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as SafetyReportSeverity)}
            options={SEVERITY_OPTIONS}
            helperText="Auto-selected based on category; adjust if needed."
            required
          />

          <Textarea
            label="Detailed Description"
            placeholder="Describe what happened, including dates, behavior, or punctuality concerns (minimum 15 characters)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            maxLength={1000}
            showCount
            helperText="Reports are routed immediately to Platform Administrators for priority review (SRS Sec 4.2)."
            required
          />
        </form>
      )}
    </Modal>
  );
}
