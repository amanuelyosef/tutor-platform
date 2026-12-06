import { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { BRAND_CONFIG } from '@/config/brand';
import { tutorService } from '@/services';
import type { TutorFullBundle } from '@/services/interfaces/tutorService';
import type { Curriculum, GradeLevel, Subject, TutorProfile } from '@/types/domain';

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface TutorReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  bundle: TutorFullBundle | null;
  adminUserId: string;
  curriculumMap: Map<string, Curriculum>;
  gradeMap: Map<string, GradeLevel>;
  subjectMap: Map<string, Subject>;
  onDecision: (updatedTutor: TutorProfile, action: 'APPROVED' | 'REJECTED') => void;
}

export function TutorReviewModal({
  isOpen,
  onClose,
  bundle,
  adminUserId,
  curriculumMap,
  gradeMap,
  subjectMap,
  onDecision,
}: TutorReviewModalProps) {
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setExpandedDocId(null);
      setShowRejectBox(false);
      setRejectionReason('');
      setError(null);
      setSubmitting(null);
    }
  }, [isOpen, bundle?.tutor.id]);

  if (!bundle) {
    return null;
  }

  const { tutor, qualifications, subjectMappings, availability } = bundle;
  const canApprove = tutor.verificationStatus === 'PENDING' || tutor.verificationStatus === 'REJECTED';
  const canReject = tutor.verificationStatus === 'PENDING' || tutor.verificationStatus === 'VERIFIED';

  async function handleApprove() {
    setError(null);
    setSubmitting('approve');
    try {
      const updated = await tutorService.verifyTutor(tutor.id, adminUserId);
      onDecision(updated, 'APPROVED');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve tutor.');
    } finally {
      setSubmitting(null);
    }
  }

  async function handleConfirmReject() {
    setError(null);
    if (rejectionReason.trim().length < 10) {
      setError('Please enter an actionable rejection reason (at least 10 characters).');
      return;
    }

    setSubmitting('reject');
    try {
      const updated = await tutorService.rejectTutor(tutor.id, adminUserId, rejectionReason);
      onDecision(updated, 'REJECTED');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject tutor.');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="xl"
      title={`KYC Inspection — ${tutor.fullName}`}
      description="Audit academic credentials, private contact details, and teaching capability matrix before changing visibility."
      footer={
        <div className="w-full flex flex-col gap-3">
          {showRejectBox && (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 space-y-3 text-left">
              <Textarea
                label="Rejection / Revocation Feedback (Visible to Tutor)"
                placeholder="Explain specifically what document or profile detail needs correction (min 10 characters)..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={3}
                required
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting !== null}
                  onClick={() => setShowRejectBox(false)}
                >
                  Cancel Rejection
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={submitting === 'reject'}
                  onClick={handleConfirmReject}
                >
                  Confirm Rejection
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Button variant="outline" onClick={onClose} disabled={submitting !== null}>
              Close
            </Button>
            <div className="flex flex-wrap items-center gap-2.5">
              {canReject && !showRejectBox && (
                <Button
                  variant="outline"
                  className="border-red-300 text-status-danger hover:bg-red-50"
                  disabled={submitting !== null}
                  leftIcon={<ShieldAlert className="h-4 w-4" />}
                  onClick={() => setShowRejectBox(true)}
                >
                  {tutor.verificationStatus === 'VERIFIED' ? 'Revoke Verification' : 'Reject'}
                </Button>
              )}
              {canApprove && (
                <Button
                  className="bg-status-verified hover:bg-emerald-700 text-white"
                  isLoading={submitting === 'approve'}
                  disabled={submitting === 'reject'}
                  leftIcon={<ShieldCheck className="h-4 w-4" />}
                  onClick={handleApprove}
                >
                  Approve &amp; Verify Tutor
                </Button>
              )}
            </div>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="danger" title="Verification Action Error">
            {error}
          </Alert>
        )}

        {/* Tutor Overview + Status */}
        <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <Avatar name={tutor.fullName} src={tutor.photoUrl} role="TUTOR" size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-lg font-bold text-text-primary">
                  {tutor.fullName}
                </h3>
                <Badge
                  variant={
                    tutor.verificationStatus === 'VERIFIED'
                      ? 'verified'
                      : tutor.verificationStatus === 'PENDING'
                        ? 'pending'
                        : 'danger'
                  }
                >
                  {tutor.verificationStatus}
                </Badge>
              </div>
              <p className="text-xs text-text-secondary mt-1">
                {tutor.yearsExperience} yrs experience • {tutor.hourlyRateEtb}{' '}
                {BRAND_CONFIG.currencyCode}/hr •{' '}
                {tutor.deliveryMode === 'BOTH'
                  ? 'Physical & Online'
                  : tutor.deliveryMode === 'PHYSICAL'
                    ? 'Physical Only'
                    : 'Online Only'}
              </p>
              <p className="text-xs text-text-secondary mt-2 leading-relaxed">{tutor.bio}</p>
            </div>
          </div>
        </div>

        {tutor.verificationStatus === 'REJECTED' && tutor.rejectionReason && (
          <Alert variant="danger" title="Previous Rejection Feedback">
            {tutor.rejectionReason}
          </Alert>
        )}

        {/* Admin-Only Private Contact Card */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
              Admin-Only Private Contact (PII)
            </p>
            <Badge variant="admin">Hidden from Parents</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="flex items-center gap-2 text-text-primary">
              <Phone className="h-3.5 w-3.5 text-brand-700 shrink-0" />
              <span className="truncate">{tutor.privateContact.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-text-primary">
              <Mail className="h-3.5 w-3.5 text-brand-700 shrink-0" />
              <span className="truncate">{tutor.privateContact.email}</span>
            </div>
            <div className="flex items-center gap-2 text-text-primary">
              <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" />
              <span className="truncate">
                {tutor.privateContact.exactAddress || tutor.serviceAreas.join(', ') || 'Not listed'}
              </span>
            </div>
          </div>
        </div>

        {/* Credential Document Inspector */}
        <div className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-text-primary flex items-center gap-2">
            <Award className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Academic Qualifications &amp; Documents ({qualifications.length})
          </h4>

          {qualifications.length === 0 ? (
            <Alert variant="warning" title="No Qualifications Uploaded">
              This tutor has not uploaded any academic credential documents yet.
            </Alert>
          ) : (
            <div className="space-y-2.5">
              {qualifications.map((qual) => {
                const isExpanded = expandedDocId === qual.id;
                const isVerified = Boolean(qual.verifiedBy);
                return (
                  <div
                    key={qual.id}
                    className="rounded-xl border border-border-subtle bg-surface-card p-3.5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm text-text-primary">
                            {qual.degreeTitle}
                          </p>
                          {isVerified ? (
                            <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                              Audited
                            </Badge>
                          ) : (
                            <Badge variant="pending">Pending Audit</Badge>
                          )}
                        </div>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {qual.institution} • Graduated {qual.graduationYear} • File:{' '}
                          <span className="font-medium text-text-primary">{qual.documentName}</span>
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={
                          isExpanded ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => setExpandedDocId(isExpanded ? null : qual.id)}
                        className="shrink-0 self-start sm:self-center"
                      >
                        {isExpanded ? 'Hide Preview' : 'Preview Document'}
                      </Button>
                    </div>

                    {/* Visual Mock Certificate Sheet */}
                    {isExpanded && (
                      <div className="rounded-xl border-2 border-dashed border-brand-700/30 bg-gradient-to-br from-brand-50 via-white to-slate-50 p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-brand-700" aria-hidden="true" />
                            <span className="text-xs font-bold uppercase tracking-wider text-brand-900">
                              Official Academic Credential Preview
                            </span>
                          </div>
                          <Badge variant={isVerified ? 'verified' : 'pending'}>
                            {isVerified ? 'Admin Verified' : 'Awaiting Sign-Off'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-text-secondary">Awarded To</p>
                            <p className="font-bold text-text-primary text-sm">{tutor.fullName}</p>
                          </div>
                          <div>
                            <p className="text-text-secondary">Degree / Credential</p>
                            <p className="font-bold text-text-primary text-sm">{qual.degreeTitle}</p>
                          </div>
                          <div>
                            <p className="text-text-secondary">Institution</p>
                            <p className="font-semibold text-text-primary">{qual.institution}</p>
                          </div>
                          <div>
                            <p className="text-text-secondary">Graduation Year</p>
                            <p className="font-semibold text-text-primary">{qual.graduationYear}</p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
                          <span className="flex items-center gap-2 flex-wrap">
                            <span>Document: {qual.documentName}</span>
                            {/^https?:\/\//i.test(qual.documentUrl) && (
                              <a
                                href={qual.documentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-brand-700 underline hover:text-brand-600"
                              >
                                Open Uploaded File
                              </a>
                            )}
                          </span>
                          <span>
                            Audit Status:{' '}
                            {qual.verifiedAt
                              ? `Verified ${new Date(qual.verifiedAt).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}`
                              : 'Pending Administrator Verification'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Teaching Matrix & Availability Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border-subtle bg-surface-card p-4 space-y-2.5">
            <h4 className="font-display text-sm font-bold text-text-primary flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Teaching Matrix ({subjectMappings.length})
            </h4>
            {subjectMappings.length === 0 ? (
              <p className="text-xs text-text-secondary">No subjects mapped yet.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {subjectMappings.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-lg bg-surface-canvas border border-border-subtle px-2.5 py-2"
                  >
                    <p className="font-semibold text-text-primary">
                      {subjectMap.get(m.subjectId)?.name ?? m.subjectId}{' '}
                      <span className="text-text-secondary font-normal">
                        ({curriculumMap.get(m.curriculumId)?.code ?? m.curriculumId})
                      </span>
                    </p>
                    <p className="text-text-secondary mt-0.5">
                      {gradeMap.get(m.minGradeId)?.name ?? m.minGradeId} →{' '}
                      {gradeMap.get(m.maxGradeId)?.name ?? m.maxGradeId}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-card p-4 space-y-2.5">
            <h4 className="font-display text-sm font-bold text-text-primary flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Service Areas &amp; Availability
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {tutor.serviceAreas.map((area) => (
                <Badge key={area} variant="neutral" icon={<MapPin className="h-3 w-3" />}>
                  {area}
                </Badge>
              ))}
            </div>
            {availability.length === 0 ? (
              <p className="text-xs text-text-secondary">No weekly slots configured yet.</p>
            ) : (
              <ul className="space-y-1 text-xs text-text-secondary pt-1">
                {availability.map((slot) => (
                  <li key={slot.id} className="flex items-center justify-between">
                    <span className="font-medium text-text-primary">
                      {DAY_SHORT[slot.dayOfWeek]}
                    </span>
                    <span>
                      {slot.startTime} – {slot.endTime} EAT
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
