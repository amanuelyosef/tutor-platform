import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { DATA_PROVIDER } from '@/lib/firebase';
import { curriculumService, tutorService } from '@/services';
import type { TutorFullBundle } from '@/services/interfaces/tutorService';
import type {
  Curriculum,
  DeliveryMode,
  GradeLevel,
  Subject,
  TutorAvailabilitySlot,
  TutorSubjectMapping,
} from '@/types/domain';

type WizardStep = 1 | 2 | 3 | 4;

type DraftMapping = Omit<TutorSubjectMapping, 'id' | 'tutorId'>;
type DraftSlot = Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>;

const STEP_DEFINITIONS: Array<{
  step: WizardStep;
  title: string;
  shortTitle: string;
  icon: typeof User;
}> = [
  { step: 1, title: 'Personal Profile & Bio', shortTitle: '1. Bio & PII', icon: User },
  { step: 2, title: 'Academic Qualifications', shortTitle: '2. Credentials', icon: FileCheck2 },
  { step: 3, title: 'Teaching Matrix', shortTitle: '3. Subjects', icon: BookOpen },
  { step: 4, title: 'Areas, Rate & Availability', shortTitle: '4. Schedule', icon: CalendarClock },
];

const DAYS_OF_WEEK: Array<{ value: 0 | 1 | 2 | 3 | 4 | 5 | 6; label: string; short: string }> = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 0, label: 'Sunday', short: 'Sun' },
];

const DELIVERY_MODE_OPTIONS: Array<{
  value: DeliveryMode;
  title: string;
  description: string;
}> = [
  {
    value: 'PHYSICAL',
    title: 'Physical (In-Person)',
    description: 'Home or library sessions across selected Addis Ababa sub-cities.',
  },
  {
    value: 'ONLINE',
    title: 'Online Only',
    description: 'Live interactive video sessions using external meeting links.',
  },
  {
    value: 'BOTH',
    title: 'Physical & Online',
    description: 'Flexible hybrid tutoring supporting both home visits and online.',
  },
];

export function TutorProfilePage() {
  const { user, dataVersion, bumpDataVersion, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bundle, setBundle] = useState<TutorFullBundle | null>(null);
  const [activeStep, setActiveStep] = useState<WizardStep>(1);

  // Catalog data
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [allGradesById, setAllGradesById] = useState<Map<string, GradeLevel>>(new Map());
  const [allSubjectsById, setAllSubjectsById] = useState<Map<string, Subject>>(new Map());
  const [locations, setLocations] = useState<string[]>([]);

  // Feedback state
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; message: string } | null>(
    null,
  );
  const [resubmitting, setResubmitting] = useState(false);

  // Step 1 & Step 4 profile fields
  const [fullName, setFullName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [yearsExperience, setYearsExperience] = useState('1');
  const [bio, setBio] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [savingStep1, setSavingStep1] = useState(false);

  // Step 2: Qualifications
  const [degreeTitle, setDegreeTitle] = useState('');
  const [institution, setInstitution] = useState('');
  const [graduationYear, setGraduationYear] = useState(String(new Date().getFullYear() - 2));
  const [documentName, setDocumentName] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [selectedCredentialFile, setSelectedCredentialFile] = useState<File | null>(null);
  const [addingQual, setAddingQual] = useState(false);
  const [removingQualId, setRemovingQualId] = useState<string | null>(null);

  // Step 3: Teaching Matrix
  const [draftMappings, setDraftMappings] = useState<DraftMapping[]>([]);
  const [matrixDirty, setMatrixDirty] = useState(false);
  const [builderCurriculumId, setBuilderCurriculumId] = useState('');
  const [builderGrades, setBuilderGrades] = useState<GradeLevel[]>([]);
  const [builderSubjects, setBuilderSubjects] = useState<Subject[]>([]);
  const [builderSubjectId, setBuilderSubjectId] = useState('');
  const [builderMinGradeId, setBuilderMinGradeId] = useState('');
  const [builderMaxGradeId, setBuilderMaxGradeId] = useState('');
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Step 4: Delivery, Areas, Rate, Weekly Availability
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('BOTH');
  const [serviceAreas, setServiceAreas] = useState<string[]>([]);
  const [hourlyRateEtb, setHourlyRateEtb] = useState('700');
  const [draftSlots, setDraftSlots] = useState<DraftSlot[]>([]);
  const [slotDay, setSlotDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(1);
  const [slotStart, setSlotStart] = useState('16:00');
  const [slotEnd, setSlotEnd] = useState('18:30');
  const [savingStep4, setSavingStep4] = useState(false);

  const hydrateWizard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [fetchedBundle, allCurricula, activeCurricula, availableLocations] = await Promise.all([
        tutorService.getTutorBundleByUserId(user.id),
        curriculumService.getCurricula(false),
        curriculumService.getCurricula(true),
        curriculumService.getLocations(),
      ]);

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

      setCurricula(activeCurricula);
      setAllGradesById(gMap);
      setAllSubjectsById(sMap);
      setLocations(availableLocations);
      setBundle(fetchedBundle);

      if (fetchedBundle) {
        const { tutor, subjectMappings, availability } = fetchedBundle;
        setFullName(tutor.fullName);
        setPhotoUrl(tutor.photoUrl ?? '');
        setYearsExperience(String(tutor.yearsExperience));
        setBio(tutor.bio);
        setPhone(tutor.privateContact.phone);
        setEmail(tutor.privateContact.email);
        setExactAddress(tutor.privateContact.exactAddress ?? '');

        setDeliveryMode(tutor.deliveryMode);
        setServiceAreas([...tutor.serviceAreas]);
        setHourlyRateEtb(String(tutor.hourlyRateEtb));

        setDraftMappings(
          subjectMappings.map((m) => ({
            curriculumId: m.curriculumId,
            subjectId: m.subjectId,
            minGradeId: m.minGradeId,
            maxGradeId: m.maxGradeId,
          })),
        );
        setMatrixDirty(false);

        setDraftSlots(
          availability.map((a) => ({
            dayOfWeek: a.dayOfWeek,
            startTime: a.startTime,
            endTime: a.endTime,
            timezone: a.timezone,
          })),
        );
      }

      if (activeCurricula.length > 0) {
        setBuilderCurriculumId((prev) =>
          activeCurricula.some((c) => c.id === prev) ? prev : activeCurricula[0].id,
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    hydrateWizard();
  }, [hydrateWizard, dataVersion]);

  // Cascade builder grades and subjects when builderCurriculumId changes
  useEffect(() => {
    if (!builderCurriculumId) {
      setBuilderGrades([]);
      setBuilderSubjects([]);
      return;
    }

    let active = true;
    async function loadBuilderOptions() {
      const [grades, subjects] = await Promise.all([
        curriculumService.getGradesByCurriculum(builderCurriculumId),
        curriculumService.getSubjectsByCurriculum(builderCurriculumId, true),
      ]);
      if (!active) return;
      setBuilderGrades(grades);
      setBuilderSubjects(subjects);
      setBuilderSubjectId(subjects[0]?.id ?? '');
      setBuilderMinGradeId(grades[0]?.id ?? '');
      setBuilderMaxGradeId(grades[grades.length - 1]?.id ?? grades[0]?.id ?? '');
    }

    loadBuilderOptions();
    return () => {
      active = false;
    };
  }, [builderCurriculumId]);

  const curriculumNameById = useMemo(
    () => new Map(curricula.map((c) => [c.id, c])),
    [curricula],
  );

  function handlePhotoFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      setFeedback({
        type: 'danger',
        message: 'Profile photo must be smaller than 500 KB in prototype mode.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleCredentialFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedCredentialFile(file);
    setDocumentName(file.name);
    const slug = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
    setDocumentUrl(`/mock-docs/${slug}`);
  }

  async function handleSaveStep1(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setFeedback(null);
    setSavingStep1(true);
    try {
      const updated = await tutorService.updateTutorProfile(user.id, {
        fullName,
        photoUrl: photoUrl.trim() || undefined,
        bio,
        yearsExperience: Number(yearsExperience),
        deliveryMode,
        serviceAreas,
        hourlyRateEtb: Number(hourlyRateEtb),
        privateContact: {
          phone,
          email,
          exactAddress: exactAddress.trim() || undefined,
        },
      });
      setBundle((prev) => (prev ? { ...prev, tutor: updated } : prev));
      await refreshUser();
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message: 'Personal profile, teaching bio, and private contact details saved.',
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save profile details.',
      });
    } finally {
      setSavingStep1(false);
    }
  }

  async function handleResubmit() {
    if (!user) return;
    setFeedback(null);
    setResubmitting(true);
    try {
      const updated = await tutorService.resubmitForVerification(user.id);
      setBundle((prev) => (prev ? { ...prev, tutor: updated } : prev));
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message:
          'Application resubmitted for Admin verification. An Administrator will review your updated credentials shortly.',
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to resubmit verification request.',
      });
    } finally {
      setResubmitting(false);
    }
  }

  async function handleAddQualification(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setFeedback(null);
    setAddingQual(true);
    try {
      const fallbackFileName =
        documentName.trim() ||
        `${degreeTitle.trim().replace(/\s+/g, '_') || 'Credential'}_Certificate.pdf`;
      const fallbackUrl =
        documentUrl.trim() || `/mock-docs/${fallbackFileName.toLowerCase()}`;

      const created = await tutorService.addQualification(user.id, {
        degreeTitle,
        institution,
        graduationYear: Number(graduationYear),
        documentName: fallbackFileName,
        documentUrl: fallbackUrl,
        file: selectedCredentialFile ?? undefined,
      });

      setBundle((prev) =>
        prev ? { ...prev, qualifications: [...prev.qualifications, created] } : prev,
      );
      setDegreeTitle('');
      setInstitution('');
      setDocumentName('');
      setDocumentUrl('');
      setSelectedCredentialFile(null);
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message: `Added "${created.degreeTitle}" to your private KYC credentials.`,
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to add qualification.',
      });
    } finally {
      setAddingQual(false);
    }
  }

  async function handleRemoveQualification(qualId: string) {
    if (!user) return;
    setFeedback(null);
    setRemovingQualId(qualId);
    try {
      await tutorService.removeQualification(user.id, qualId);
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              qualifications: prev.qualifications.filter((q) => q.id !== qualId),
            }
          : prev,
      );
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message: 'Qualification removed from your credential list.',
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to remove qualification.',
      });
    } finally {
      setRemovingQualId(null);
    }
  }

  function handleAddToMatrix() {
    setFeedback(null);
    if (!builderCurriculumId || !builderSubjectId || !builderMinGradeId || !builderMaxGradeId) {
      setFeedback({
        type: 'danger',
        message: 'Please select a curriculum, subject, minimum grade, and maximum grade.',
      });
      return;
    }

    const minGrade = allGradesById.get(builderMinGradeId);
    const maxGrade = allGradesById.get(builderMaxGradeId);
    if (minGrade && maxGrade && minGrade.sortOrder > maxGrade.sortOrder) {
      setFeedback({
        type: 'danger',
        message: `Minimum grade (${minGrade.name}) cannot be above maximum grade (${maxGrade.name}).`,
      });
      return;
    }

    setDraftMappings((prev) => {
      const filtered = prev.filter(
        (row) => !(row.curriculumId === builderCurriculumId && row.subjectId === builderSubjectId),
      );
      return [
        ...filtered,
        {
          curriculumId: builderCurriculumId,
          subjectId: builderSubjectId,
          minGradeId: builderMinGradeId,
          maxGradeId: builderMaxGradeId,
        },
      ];
    });
    setMatrixDirty(true);
  }

  function handleRemoveDraftMapping(curriculumId: string, subjectId: string) {
    setDraftMappings((prev) =>
      prev.filter((row) => !(row.curriculumId === curriculumId && row.subjectId === subjectId)),
    );
    setMatrixDirty(true);
  }

  async function handleSaveTeachingMatrix() {
    if (!user) return;
    setFeedback(null);
    setSavingMatrix(true);
    try {
      const savedMappings = await tutorService.saveSubjectMappings(user.id, draftMappings);
      setDraftMappings(
        savedMappings.map((m) => ({
          curriculumId: m.curriculumId,
          subjectId: m.subjectId,
          minGradeId: m.minGradeId,
          maxGradeId: m.maxGradeId,
        })),
      );
      setMatrixDirty(false);
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              subjectMappings: savedMappings,
              tutor: {
                ...prev.tutor,
                curriculumIds: Array.from(new Set(savedMappings.map((m) => m.curriculumId))),
                subjectIds: Array.from(new Set(savedMappings.map((m) => m.subjectId))),
              },
            }
          : prev,
      );
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message: `Saved ${savedMappings.length} teaching ${savedMappings.length === 1 ? 'capability' : 'capabilities'} to your profile.`,
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save teaching matrix.',
      });
    } finally {
      setSavingMatrix(false);
    }
  }

  function toggleServiceArea(area: string) {
    setServiceAreas((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area],
    );
  }

  function handleAddAvailabilitySlot() {
    setFeedback(null);
    if (!slotStart || !slotEnd || slotStart >= slotEnd) {
      setFeedback({
        type: 'danger',
        message: 'Slot start time must be earlier than end time.',
      });
      return;
    }

    const overlaps = draftSlots.some(
      (existing) =>
        existing.dayOfWeek === slotDay &&
        existing.startTime < slotEnd &&
        existing.endTime > slotStart,
    );
    if (overlaps) {
      const dayLabel = DAYS_OF_WEEK.find((d) => d.value === slotDay)?.label ?? 'selected day';
      setFeedback({
        type: 'danger',
        message: `This time window overlaps with an existing slot on ${dayLabel}.`,
      });
      return;
    }

    setDraftSlots((prev) =>
      [
        ...prev,
        {
          dayOfWeek: slotDay,
          startTime: slotStart,
          endTime: slotEnd,
          timezone: 'Africa/Addis_Ababa' as const,
        },
      ].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)),
    );
  }

  function handleRemoveSlot(indexToRemove: number) {
    setDraftSlots((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  }

  async function handleSaveStep4(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setFeedback(null);
    setSavingStep4(true);
    try {
      const updatedTutor = await tutorService.updateTutorProfile(user.id, {
        fullName,
        photoUrl: photoUrl.trim() || undefined,
        bio,
        yearsExperience: Number(yearsExperience),
        deliveryMode,
        serviceAreas,
        hourlyRateEtb: Number(hourlyRateEtb),
        privateContact: {
          phone,
          email,
          exactAddress: exactAddress.trim() || undefined,
        },
      });
      const savedSlots = await tutorService.saveAvailabilitySlots(user.id, draftSlots);

      setBundle((prev) =>
        prev
          ? {
              ...prev,
              tutor: updatedTutor,
              availability: savedSlots,
            }
          : prev,
      );
      bumpDataVersion();
      setFeedback({
        type: 'success',
        message: 'Delivery preferences, service areas, hourly rate, and weekly availability saved.',
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save schedule and settings.',
      });
    } finally {
      setSavingStep4(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (!bundle) {
    return (
      <Alert variant="warning" title="Tutor Profile Missing">
        No tutor profile could be found for your account.
      </Alert>
    );
  }

  const { tutor, qualifications } = bundle;
  const verifiedQualCount = qualifications.filter((q) => Boolean(q.verifiedBy)).length;

  return (
    <div className="space-y-6">
      {/* Persistent Verification Status Header Banner (FR-014) */}
      {tutor.verificationStatus === 'VERIFIED' && (
        <Alert
          variant="success"
          title="Verified & Live — Your profile is visible to parents"
          icon={<CheckCircle2 className="h-5 w-5" />}
          action={<Badge variant="verified">VERIFIED</Badge>}
        >
          Parents across{' '}
          <strong>
            {tutor.serviceAreas.length > 0
              ? tutor.serviceAreas.join(', ')
              : BRAND_CONFIG.defaultCity}
          </strong>{' '}
          can discover your profile and review your verified credentials.
        </Alert>
      )}

      {tutor.verificationStatus === 'PENDING' && (
        <Alert
          variant="warning"
          title="Pending Admin Review"
          icon={<Clock className="h-5 w-5" />}
          action={<Badge variant="pending">PENDING</Badge>}
        >
          Complete all 4 steps below. Your profile stays hidden from parent search until verified by
          a Platform Administrator (FR-014).
        </Alert>
      )}

      {tutor.verificationStatus === 'REJECTED' && (
        <Alert
          variant="danger"
          title="Verification Action Required"
          icon={<ShieldAlert className="h-5 w-5" />}
          action={
            <Button
              size="sm"
              variant="primary"
              isLoading={resubmitting}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={handleResubmit}
            >
              Resubmit for Verification
            </Button>
          }
        >
          <p className="font-semibold">Admin Feedback:</p>
          <p className="mt-0.5">
            {tutor.rejectionReason ||
              'Please update your profile details and academic qualification documents before resubmitting.'}
          </p>
        </Alert>
      )}

      {/* 4-Step Clickable Stepper Bar */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-2 sm:p-3 overflow-x-auto">
        <div className="flex items-stretch gap-2 min-w-max sm:min-w-0 sm:grid sm:grid-cols-4">
          {STEP_DEFINITIONS.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setActiveStep(item.step);
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer border whitespace-nowrap sm:whitespace-normal',
                  isActive
                    ? 'bg-brand-100 border-brand-700/30 text-brand-900'
                    : 'bg-surface-canvas/60 border-transparent text-text-secondary hover:bg-surface-canvas hover:text-text-primary',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                    isActive
                      ? 'bg-brand-700 text-white'
                      : 'bg-white border border-border-subtle text-text-secondary',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight sm:hidden">{item.shortTitle}</p>
                  <p className="hidden sm:block text-xs font-bold leading-tight">
                    Step {item.step}
                  </p>
                  <p className="hidden sm:block text-xs truncate mt-0.5">{item.title}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type}
          title={feedback.type === 'success' ? 'Saved Successfully' : 'Action Required'}
          action={
            <Button variant="ghost" size="sm" onClick={() => setFeedback(null)}>
              Dismiss
            </Button>
          }
        >
          {feedback.message}
        </Alert>
      )}

      {/* STEP 1: Personal Profile & Bio */}
      {activeStep === 1 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Step 1: Personal Profile &amp; Teaching Bio</CardTitle>
              <CardDescription>
                Present your teaching background to parents while keeping private contact PII
                locked until a booking is accepted.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveStep1} className="space-y-6">
              {/* Photo Upload Preview */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-border-subtle bg-surface-canvas p-4">
                <Avatar name={fullName || tutor.fullName} src={photoUrl || undefined} role="TUTOR" size="xl" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-slate-50 cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-brand-700" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePhotoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {photoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setPhotoUrl('')}
                      >
                        Reset to Initials
                      </Button>
                    )}
                  </div>
                  <Input
                    placeholder="Or paste an optional photo URL (https://...)"
                    value={photoUrl.startsWith('data:') ? '' : photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    helperText="Falls back cleanly to your initials avatar if left blank."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  label="Years of Teaching Experience"
                  type="number"
                  min={0}
                  max={50}
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  required
                />
              </div>

              <Textarea
                label="Professional Teaching Bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={4}
                maxLength={600}
                showCount
                placeholder="Summarize your degrees, curriculum experience (Cambridge / Ethiopian National), and teaching methodology..."
                required
              />

              {/* Private Contact Fieldset */}
              <fieldset className="rounded-xl border border-border-subtle bg-surface-canvas/70 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <legend className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                    <Lock className="h-4 w-4 text-brand-700" aria-hidden="true" />
                    Private Contact Details (PII Protected)
                  </legend>
                  <Badge variant="neutral" icon={<ShieldCheck className="h-3 w-3" />}>
                    Kept private until a booking is accepted
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Private Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+251 912 345 678"
                    required
                  />
                  <Input
                    label="Private Email Address"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <Input
                  label="Exact Residence / Landmark Address (Optional)"
                  value={exactAddress}
                  onChange={(e) => setExactAddress(e.target.value)}
                  placeholder="e.g., Bole Medhanialem, House 214, Addis Ababa"
                  helperText="Only visible to Platform Admins during KYC verification and parents with an accepted booking."
                />
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setActiveStep(2)}>
                  Next: Academic Qualifications
                </Button>
                <Button type="submit" isLoading={savingStep1}>
                  Save Personal Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* STEP 2: Academic Qualifications (Private KYC) */}
      {activeStep === 2 && (
        <div className="space-y-5">
          <Alert variant="info" icon={<Lock className="h-5 w-5" />} title="Private KYC Credential Vault">
            Uploaded certificates are stored privately and visible ONLY to Platform Administrators for
            verification. Parents only see your verified degree title, institution, and year.
          </Alert>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Existing Qualifications List */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <div>
                  <CardTitle>Submitted Qualifications ({qualifications.length})</CardTitle>
                  <CardDescription>
                    Degrees and teaching certificates attached to your verification file
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {qualifications.length === 0 ? (
                  <p className="text-sm text-text-secondary rounded-xl border border-dashed border-border-subtle p-4 text-center">
                    No qualifications uploaded yet. Add at least one degree or teaching credential
                    using the form.
                  </p>
                ) : (
                  qualifications.map((qual) => {
                    const isVerified = Boolean(qual.verifiedBy);
                    const isOnlyVerifiedCredential = isVerified && verifiedQualCount <= 1;
                    return (
                      <div
                        key={qual.id}
                        className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-text-primary">
                              {qual.degreeTitle}
                            </p>
                            {isVerified ? (
                              <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                                Verified by Admin
                              </Badge>
                            ) : (
                              <Badge variant="pending" icon={<Clock className="h-3 w-3" />}>
                                Awaiting Verification
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary">
                            {qual.institution} • Graduated {qual.graduationYear}
                          </p>
                          <p className="text-xs text-brand-700 font-medium truncate">
                            File: {qual.documentName}
                          </p>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isOnlyVerifiedCredential || removingQualId === qual.id}
                          isLoading={removingQualId === qual.id}
                          title={
                            isOnlyVerifiedCredential
                              ? 'At least one verified credential must remain on a verified account.'
                              : 'Remove qualification'
                          }
                          className="text-status-danger hover:bg-red-50 hover:text-status-danger shrink-0 self-start"
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() => handleRemoveQualification(qual.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Add Qualification Form */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div>
                  <CardTitle>Add Qualification</CardTitle>
                  <CardDescription>Upload your degree transcript or certificate</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddQualification} className="space-y-4">
                  <Input
                    label="Degree / Certificate Title"
                    placeholder="e.g., BSc in Mathematics"
                    value={degreeTitle}
                    onChange={(e) => setDegreeTitle(e.target.value)}
                    required
                  />
                  <Input
                    label="Awarding Institution"
                    placeholder="e.g., Addis Ababa University"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    required
                  />
                  <Input
                    label="Graduation Year"
                    type="number"
                    min={1960}
                    max={new Date().getFullYear() + 1}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    required
                  />

                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-text-primary">
                      Certificate Document <span className="text-status-danger">*</span>
                    </label>
                    <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-brand-700/35 bg-brand-50/50 px-4 py-4 text-center cursor-pointer hover:bg-brand-50 transition-colors">
                      <Upload className="h-5 w-5 text-brand-700 mb-1.5" aria-hidden="true" />
                      <span className="text-xs font-semibold text-brand-900">
                        {documentName || 'Select PDF, PNG, or JPG certificate'}
                      </span>
                      <span className="text-[11px] text-text-secondary mt-0.5">
                        {DATA_PROVIDER === 'firebase'
                          ? 'Encrypted upload to private KYC Storage (< 5 MB)'
                          : 'Simulated secure upload for Admin KYC review'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={handleCredentialFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <Button
                    type="submit"
                    fullWidth
                    isLoading={addingQual}
                    leftIcon={<Plus className="h-4 w-4" />}
                  >
                    Upload &amp; Add Qualification
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" onClick={() => setActiveStep(1)}>
              Back: Personal Profile
            </Button>
            <Button variant="primary" onClick={() => setActiveStep(3)}>
              Next: Teaching Matrix
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Teaching Matrix */}
      {activeStep === 3 && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex-col sm:flex-row sm:items-center">
              <div>
                <CardTitle>Step 3: Teaching Matrix (Curriculum → Subject → Grade Range)</CardTitle>
                <CardDescription>
                  Define every subject and grade range you teach. Saving automatically syncs your
                  discovery filters.
                </CardDescription>
              </div>
              {matrixDirty && <Badge variant="pending">Unsaved Matrix Changes</Badge>}
            </CardHeader>

            <CardContent className="space-y-6">
              {/* Add Teaching Capability Row Builder */}
              <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                  Add Teaching Capability
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Select
                    label="Curriculum"
                    value={builderCurriculumId}
                    onChange={(e) => setBuilderCurriculumId(e.target.value)}
                    options={curricula.map((c) => ({
                      value: c.id,
                      label: `${c.name} (${c.code})`,
                    }))}
                  />

                  <Select
                    label="Subject"
                    value={builderSubjectId}
                    onChange={(e) => setBuilderSubjectId(e.target.value)}
                    disabled={builderSubjects.length === 0}
                    options={builderSubjects.map((s) => ({
                      value: s.id,
                      label: s.name,
                    }))}
                  />

                  <Select
                    label="Min Grade"
                    value={builderMinGradeId}
                    onChange={(e) => setBuilderMinGradeId(e.target.value)}
                    disabled={builderGrades.length === 0}
                    options={builderGrades.map((g) => ({
                      value: g.id,
                      label: g.name,
                    }))}
                  />

                  <Select
                    label="Max Grade"
                    value={builderMaxGradeId}
                    onChange={(e) => setBuilderMaxGradeId(e.target.value)}
                    disabled={builderGrades.length === 0}
                    options={builderGrades.map((g) => ({
                      value: g.id,
                      label: g.name,
                    }))}
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={handleAddToMatrix}
                  >
                    Add to Matrix
                  </Button>
                </div>
              </div>

              {/* Current Mappings Table */}
              {draftMappings.length === 0 ? (
                <p className="text-sm text-text-secondary rounded-xl border border-dashed border-border-subtle p-6 text-center">
                  No teaching capabilities added yet. Use the row builder above to add subjects and
                  grade ranges.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="bg-surface-canvas border-b border-border-subtle text-xs font-semibold text-text-secondary">
                      <tr>
                        <th className="py-3 px-4">Curriculum</th>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4">Supported Grade Range</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle bg-surface-card">
                      {draftMappings.map((row) => {
                        const curr = curriculumNameById.get(row.curriculumId);
                        const subj = allSubjectsById.get(row.subjectId);
                        const minG = allGradesById.get(row.minGradeId);
                        const maxG = allGradesById.get(row.maxGradeId);
                        return (
                          <tr key={`${row.curriculumId}:${row.subjectId}`}>
                            <td className="py-3 px-4">
                              <Badge variant="brand">{curr?.name ?? row.curriculumId}</Badge>
                            </td>
                            <td className="py-3 px-4 font-semibold text-text-primary">
                              {subj?.name ?? row.subjectId}
                            </td>
                            <td className="py-3 px-4 text-xs sm:text-sm text-text-secondary">
                              {minG?.name ?? row.minGradeId} → {maxG?.name ?? row.maxGradeId}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-status-danger hover:bg-red-50 hover:text-status-danger"
                                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  handleRemoveDraftMapping(row.curriculumId, row.subjectId)
                                }
                              >
                                Remove
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setActiveStep(2)}>
                    Back: Qualifications
                  </Button>
                  <Button variant="outline" onClick={() => setActiveStep(4)}>
                    Next: Schedule &amp; Rate
                  </Button>
                </div>
                <Button
                  type="button"
                  isLoading={savingMatrix}
                  onClick={handleSaveTeachingMatrix}
                >
                  Save Teaching Matrix
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 4: Delivery Mode, Service Areas, Rate & Weekly Availability */}
      {activeStep === 4 && (
        <form onSubmit={handleSaveStep4} className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Step 4: Delivery Mode, Service Areas &amp; Hourly Rate</CardTitle>
                <CardDescription>
                  Specify how and where you teach in {BRAND_CONFIG.defaultCity} and your proposed
                  rate in {BRAND_CONFIG.currencyCode}.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Delivery Mode Cards */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-text-primary">
                  Delivery Mode <span className="text-status-danger">*</span>
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {DELIVERY_MODE_OPTIONS.map((opt) => {
                    const selected = deliveryMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDeliveryMode(opt.value)}
                        aria-pressed={selected}
                        className={cn(
                          'rounded-xl border p-3.5 text-left transition-colors cursor-pointer',
                          selected
                            ? 'bg-brand-50 border-brand-700 ring-1 ring-brand-700'
                            : 'bg-surface-card border-border-subtle hover:bg-surface-canvas',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-text-primary">
                            {opt.title}
                          </span>
                          {selected && (
                            <Check className="h-4 w-4 text-brand-700 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Service Areas Tag Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-sm font-medium text-text-primary">
                    {BRAND_CONFIG.defaultCity} Service Areas
                    {deliveryMode !== 'ONLINE' && <span className="text-status-danger ml-0.5">*</span>}
                  </label>
                  <span className="text-xs text-text-secondary">
                    {serviceAreas.length} selected
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {locations.map((area) => {
                    const selected = serviceAreas.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleServiceArea(area)}
                        aria-pressed={selected}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          selected
                            ? 'bg-brand-700 border-brand-700 text-white'
                            : 'bg-surface-canvas border-border-subtle text-text-primary hover:bg-slate-100',
                        )}
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>{area}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hourly Rate */}
              <div className="max-w-xs">
                <Input
                  label="Proposed Hourly Rate"
                  type="number"
                  min={100}
                  step={50}
                  leftAddon={BRAND_CONFIG.currencyCode}
                  value={hourlyRateEtb}
                  onChange={(e) => setHourlyRateEtb(e.target.value)}
                  helperText="Minimum 100 ETB/hr. Displayed publicly to parents."
                  required
                />
              </div>
            </CardContent>
          </Card>

          {/* Weekly Availability Slot Builder */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Weekly Availability ({BRAND_CONFIG.timezone})</CardTitle>
                <CardDescription>
                  Add recurring weekly windows when parents can schedule sessions with you
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <Select
                  label="Day of Week"
                  value={String(slotDay)}
                  onChange={(e) =>
                    setSlotDay(Number(e.target.value) as 0 | 1 | 2 | 3 | 4 | 5 | 6)
                  }
                  options={DAYS_OF_WEEK.map((d) => ({
                    value: String(d.value),
                    label: d.label,
                  }))}
                />
                <Input
                  label="Start Time"
                  type="time"
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                />
                <Input
                  label="End Time"
                  type="time"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={handleAddAvailabilitySlot}
                  className="h-[42px]"
                >
                  Add Slot
                </Button>
              </div>

              {draftSlots.length === 0 ? (
                <p className="text-sm text-text-secondary rounded-xl border border-dashed border-border-subtle p-5 text-center">
                  No weekly availability slots configured yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {draftSlots.map((slot, index) => {
                    const dayObj = DAYS_OF_WEEK.find((d) => d.value === slot.dayOfWeek);
                    return (
                      <div
                        key={`${slot.dayOfWeek}-${slot.startTime}-${slot.endTime}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text-primary">
                            {dayObj?.label ?? 'Day'}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {slot.startTime} – {slot.endTime} EAT
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${dayObj?.label} slot`}
                          onClick={() => handleRemoveSlot(index)}
                          className="rounded-lg p-1.5 text-text-secondary hover:bg-red-50 hover:text-status-danger transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-subtle">
                <Button type="button" variant="outline" onClick={() => setActiveStep(3)}>
                  Back: Teaching Matrix
                </Button>
                <Button type="submit" isLoading={savingStep4}>
                  Save Availability &amp; Settings
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
