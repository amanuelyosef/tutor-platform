import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Info, MapPin, ShieldCheck, Video } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { Toggle } from '@/components/ui/Toggle';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { DAY_NAMES_SHORT } from '@/lib/dateUtils';
import { cn } from '@/lib/cn';
import { bookingService, configService, curriculumService, studentService } from '@/services';
import type { StudentWithAccountInfo } from '@/services/interfaces/studentService';
import type { PublicTutorProfile } from '@/services/interfaces/tutorService';
import { loadMockState } from '@/services/mock/mockStore';
import type {
  Booking,
  Curriculum,
  GradeLevel,
  Subject,
  TutorAvailabilitySlot,
  TutorSubjectMapping,
} from '@/types/domain';

export interface RequestBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  tutor: PublicTutorProfile;
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  onBookingCreated: (booking: Booking) => void;
}

export function RequestBookingModal({
  isOpen,
  onClose,
  tutor,
  subjectMappings,
  availability,
  onBookingCreated,
}: RequestBookingModalProps) {
  const { user, bumpDataVersion } = useAuth();

  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<StudentWithAccountInfo[]>([]);
  const [curriculumMap, setCurriculumMap] = useState<Map<string, Curriculum>>(new Map());
  const [gradeMap, setGradeMap] = useState<Map<string, GradeLevel>>(new Map());
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());
  const [allowTrialLessons, setAllowTrialLessons] = useState(true);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedMappingId, setSelectedMappingId] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'PHYSICAL' | 'ONLINE'>('PHYSICAL');
  const [locationDetails, setLocationDetails] = useState('');
  const [preferredScheduleNote, setPreferredScheduleNote] = useState('');
  const [isTrial, setIsTrial] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    let active = true;

    async function hydrateForm() {
      if (!user) return;
      setLoading(true);
      setError(null);
      setCreatedBooking(null);

      try {
        const [studentList, allCurricula, sysConfig] = await Promise.all([
          studentService.getStudentsByParentUserId(user.id),
          curriculumService.getCurricula(false),
          configService.getSystemConfig(),
        ]);

        const cMap = new Map<string, Curriculum>(allCurricula.map((c) => [c.id, c]));
        const gMap = new Map<string, GradeLevel>();
        const sMap = new Map<string, Subject>();

        await Promise.all(
          allCurricula.map(async (curr) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(curr.id),
              curriculumService.getSubjectsByCurriculum(curr.id, false),
            ]);
            grades.forEach((g) => gMap.set(g.id, g));
            subjects.forEach((s) => sMap.set(s.id, s));
          }),
        );

        if (!active) return;

        const mockState = loadMockState();
        const parentProfile = mockState.parents.find((p) => p.userId === user.id);
        const subCity = parentProfile?.subCity || BRAND_CONFIG.defaultCity;

        setChildren(studentList);
        setCurriculumMap(cMap);
        setGradeMap(gMap);
        setSubjectMap(sMap);
        setAllowTrialLessons(sysConfig.allowTrialLessons);

        const defaultStudent = studentList[0]?.student ?? null;
        setSelectedStudentId(defaultStudent?.id ?? '');

        const preferredMapping =
          (defaultStudent &&
            subjectMappings.find(
              (m) =>
                m.curriculumId === defaultStudent.curriculumId &&
                defaultStudent.requiredSubjectIds.includes(m.subjectId),
            )) ||
          (defaultStudent &&
            subjectMappings.find((m) => m.curriculumId === defaultStudent.curriculumId)) ||
          subjectMappings[0];

        setSelectedMappingId(preferredMapping?.id ?? '');
        setDeliveryMode(tutor.deliveryMode === 'ONLINE' ? 'ONLINE' : 'PHYSICAL');
        setLocationDetails(`${subCity} — Family Residence, Parent Present`);
        setPreferredScheduleNote('');
        setIsTrial(false);
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateForm();
    return () => {
      active = false;
    };
  }, [isOpen, user, tutor.id, tutor.deliveryMode, subjectMappings]);

  // Auto-suggest best matching subject whenever parent switches child
  useEffect(() => {
    if (!selectedStudentId || subjectMappings.length === 0) return;
    const child = children.find((c) => c.student.id === selectedStudentId)?.student;
    if (!child) return;

    const match =
      subjectMappings.find(
        (m) =>
          m.curriculumId === child.curriculumId &&
          child.requiredSubjectIds.includes(m.subjectId),
      ) ||
      subjectMappings.find((m) => m.curriculumId === child.curriculumId) ||
      subjectMappings[0];

    if (match) {
      setSelectedMappingId(match.id);
    }
  }, [selectedStudentId, children, subjectMappings]);

  const childOptions: SelectOption[] = useMemo(
    () =>
      children.map(({ student }) => {
        const gradeName = gradeMap.get(student.gradeId)?.name ?? '';
        const currCode = curriculumMap.get(student.curriculumId)?.code ?? '';
        return {
          value: student.id,
          label: `${student.fullName}${gradeName ? ` (${currCode} • ${gradeName})` : ''}`,
        };
      }),
    [children, gradeMap, curriculumMap],
  );

  const subjectOptions: SelectOption[] = useMemo(
    () =>
      subjectMappings.map((mapping) => {
        const subjectName = subjectMap.get(mapping.subjectId)?.name ?? mapping.subjectId;
        const currName = curriculumMap.get(mapping.curriculumId)?.name ?? mapping.curriculumId;
        const minG = gradeMap.get(mapping.minGradeId)?.name ?? '';
        const maxG = gradeMap.get(mapping.maxGradeId)?.name ?? '';
        return {
          value: mapping.id,
          label: `${subjectName} — ${currName}${minG && maxG ? ` (${minG} to ${maxG})` : ''}`,
        };
      }),
    [subjectMappings, subjectMap, curriculumMap, gradeMap],
  );

  const availabilityChips = useMemo(
    () =>
      availability.map((slot) => ({
        id: slot.id,
        label: `${DAY_NAMES_SHORT[slot.dayOfWeek]} ${slot.startTime}–${slot.endTime}`,
      })),
    [availability],
  );

  function handleSelectSlotChip(chipLabel: string) {
    setPreferredScheduleNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return `${chipLabel} (EAT)`;
      if (trimmed.includes(chipLabel)) return trimmed;
      return `${trimmed}, ${chipLabel}`;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const selectedChild = children.find((c) => c.student.id === selectedStudentId)?.student;
    const selectedMapping = subjectMappings.find((m) => m.id === selectedMappingId);

    if (!selectedChild) {
      setError('Please select a child profile first.');
      return;
    }
    if (!selectedMapping) {
      setError('Please select a subject offered by this tutor.');
      return;
    }
    if (deliveryMode === 'PHYSICAL' && locationDetails.trim().length < 3) {
      setError('Please enter your Addis Ababa neighborhood and supervision note for in-person lessons.');
      return;
    }

    setSubmitting(true);
    try {
      const booking = await bookingService.createBooking(user.id, {
        studentId: selectedChild.id,
        tutorId: tutor.id,
        subjectId: selectedMapping.subjectId,
        curriculumId: selectedMapping.curriculumId,
        gradeId: selectedChild.gradeId,
        deliveryMode,
        locationDetails: deliveryMode === 'PHYSICAL' ? locationDetails.trim() : undefined,
        isTrial: allowTrialLessons ? isTrial : false,
        preferredScheduleNote: preferredScheduleNote.trim() || undefined,
      });

      bumpDataVersion();
      setCreatedBooking(booking);
      onBookingCreated(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  }

  const canPhysical = tutor.deliveryMode === 'PHYSICAL' || tutor.deliveryMode === 'BOTH';
  const canOnline = tutor.deliveryMode === 'ONLINE' || tutor.deliveryMode === 'BOTH';

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="lg"
      title={`Request Tutoring with ${tutor.fullName}`}
      description="Submit a structured engagement request. Tutor contact details unlock automatically upon acceptance."
      footer={
        createdBooking ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Stay on Profile
            </Button>
            <Link to="/parent/bookings">
              <Button leftIcon={<Calendar className="h-4 w-4" />}>View My Bookings</Button>
            </Link>
          </>
        ) : (
          <>
            <Button variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            {children.length > 0 && subjectMappings.length > 0 && (
              <Button
                type="submit"
                form="request-booking-form"
                isLoading={submitting}
                leftIcon={<Calendar className="h-4 w-4" />}
              >
                Send Booking Request
              </Button>
            )}
          </>
        )
      }
    >
      {loading ? (
        <div className="py-8 text-center text-sm text-text-secondary">
          Loading child profiles and subject mappings...
        </div>
      ) : createdBooking ? (
        <div className="space-y-4 py-2">
          <Alert
            variant="success"
            title="Booking Request Sent!"
            icon={<CheckCircle2 className="h-5 w-5" />}
          >
            Your request has been sent to <strong>{tutor.fullName}</strong> with status{' '}
            <strong>REQUESTED</strong>. Once accepted, phone and email contact details unlock
            automatically.
          </Alert>

          <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-secondary">Agreed Hourly Rate</span>
              <span className="font-bold text-brand-900">
                {createdBooking.agreedRateEtb} {BRAND_CONFIG.currencyCode} / hr
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-secondary">Delivery Mode</span>
              <Badge variant={createdBooking.deliveryMode === 'ONLINE' ? 'info' : 'verified'}>
                {createdBooking.deliveryMode === 'PHYSICAL' ? 'In-Person (Physical)' : 'Online'}
              </Badge>
            </div>
            {createdBooking.isTrial && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary">Session Type</span>
                <Badge variant="pending">Introductory Trial Session (PO-02)</Badge>
              </div>
            )}
          </div>
        </div>
      ) : children.length === 0 ? (
        <Alert
          variant="warning"
          title="Add a Child Profile First"
          action={
            <Link to="/parent/children">
              <Button size="sm">Add Child</Button>
            </Link>
          }
        >
          You need at least one enrolled K–12 child profile before requesting tutoring sessions.
        </Alert>
      ) : subjectMappings.length === 0 ? (
        <Alert variant="warning" title="No Subject Mappings Available">
          This tutor has not published subject-grade mappings yet.
        </Alert>
      ) : (
        <form id="request-booking-form" onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="danger" title="Unable to Submit Request">
              {error}
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Select Child"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              options={childOptions}
              required
            />

            <Select
              label="Select Subject"
              value={selectedMappingId}
              onChange={(e) => setSelectedMappingId(e.target.value)}
              options={subjectOptions}
              helperText="Auto-suggested from your child's profile when matched."
              required
            />
          </div>

          {/* Delivery Mode */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-text-primary">
              Delivery Mode <span className="text-status-danger">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!canPhysical}
                onClick={() => setDeliveryMode('PHYSICAL')}
                className={cn(
                  'rounded-xl border p-3 text-left transition-colors flex items-start gap-2.5',
                  !canPhysical && 'opacity-45 cursor-not-allowed bg-slate-50',
                  deliveryMode === 'PHYSICAL'
                    ? 'border-brand-700 bg-brand-50 text-brand-900'
                    : 'border-border-subtle bg-surface-card hover:bg-surface-canvas',
                )}
              >
                <MapPin className="h-4 w-4 mt-0.5 text-brand-700 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Physical (In-Person)</p>
                  <p className="text-xs text-text-secondary">
                    Home tutoring in {tutor.serviceAreas.join(', ') || BRAND_CONFIG.defaultCity}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={!canOnline}
                onClick={() => setDeliveryMode('ONLINE')}
                className={cn(
                  'rounded-xl border p-3 text-left transition-colors flex items-start gap-2.5',
                  !canOnline && 'opacity-45 cursor-not-allowed bg-slate-50',
                  deliveryMode === 'ONLINE'
                    ? 'border-brand-700 bg-brand-50 text-brand-900'
                    : 'border-border-subtle bg-surface-card hover:bg-surface-canvas',
                )}
              >
                <Video className="h-4 w-4 mt-0.5 text-status-info shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Online</p>
                  <p className="text-xs text-text-secondary">
                    Live video session via external link (PO-05)
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Location Details (when PHYSICAL) */}
          {deliveryMode === 'PHYSICAL' && (
            <Input
              label="In-Person Location & Supervision Details"
              value={locationDetails}
              onChange={(e) => setLocationDetails(e.target.value)}
              placeholder="e.g., Bole — Family Residence, Parent Present"
              helperText="Exact street details stay visible only to your assigned tutor after acceptance."
              required
            />
          )}

          {/* Preferred Weekly Time Window */}
          <div className="space-y-2">
            <Input
              label="Preferred Weekly Time Window (Optional)"
              value={preferredScheduleNote}
              onChange={(e) => setPreferredScheduleNote(e.target.value)}
              placeholder="e.g., Tue & Thu 16:30–18:00 EAT"
            />
            {availabilityChips.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-text-secondary">
                  Tap tutor&apos;s published slots to fill:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availabilityChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => handleSelectSlotChip(chip.label)}
                      className="rounded-lg border border-brand-700/20 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-900 hover:bg-brand-100 transition-colors cursor-pointer"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* PO-02 Trial Lesson Toggle */}
          {allowTrialLessons && (
            <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5">
              <Toggle
                checked={isTrial}
                onChange={setIsTrial}
                label="Request Introductory Trial Session"
                description="Mark this engagement as a first-meeting trial lesson (PO-02) before committing to weekly lessons."
              />
            </div>
          )}

          {/* PO-04 Rate & Payment Notice Card */}
          <div className="rounded-xl border border-brand-700/20 bg-brand-50/70 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-brand-900 flex items-center gap-1.5">
                <Info className="h-4 w-4 text-brand-700 shrink-0" />
                Agreed Rate &amp; Settlement (PO-04)
              </span>
              <span className="font-display font-bold text-sm text-brand-900">
                {tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}/hr
              </span>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Direct / Offline Settlement (MVP — automated Telebirr/Chapa payment arrives in Phase
              2/5).
            </p>
            <p className="text-[11px] text-emerald-800 flex items-center gap-1 pt-0.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Tutor contact info stays protected until {tutor.fullName} accepts your request.
            </p>
          </div>
        </form>
      )}
    </Modal>
  );
}
