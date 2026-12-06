import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Check, ShieldCheck } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Toggle } from '@/components/ui/Toggle';
import { DEMO_PASSWORD } from '@/data/seedMockData';
import { cn } from '@/lib/cn';
import { DATA_PROVIDER } from '@/lib/firebase';
import { configService, curriculumService, studentService } from '@/services';
import type { StudentFormPayload, StudentWithAccountInfo } from '@/services/interfaces/studentService';
import type { Curriculum, EducationLevel, GradeLevel, Subject } from '@/types/domain';

export interface ChildProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  parentUserId: string;
  initialChild?: StudentWithAccountInfo | null;
  onSaved: (saved: StudentWithAccountInfo, mode: 'create' | 'edit') => void;
}

const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  PRESCHOOL: 'Preschool / Early Years',
  ELEMENTARY: 'Elementary / Primary',
  MIDDLE: 'Middle / Lower Secondary',
  HIGH_SCHOOL: 'High School / IGCSE & A-Level',
};

function computeSlugEmailPreview(fullName: string): string {
  const slug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${slug || 'student'}.student@demo.et`;
}

export function ChildProfileModal({
  isOpen,
  onClose,
  parentUserId,
  initialChild,
  onSaved,
}: ChildProfileModalProps) {
  const isEditing = Boolean(initialChild);

  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [allowStudentLoginPolicy, setAllowStudentLoginPolicy] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [curriculumId, setCurriculumId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('ELEMENTARY');
  const [requiredSubjectIds, setRequiredSubjectIds] = useState<string[]>([]);
  const [learningNeeds, setLearningNeeds] = useState('');
  const [enableStudentLogin, setEnableStudentLogin] = useState(false);
  const [studentEmail, setStudentEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate initial form values and active curricula whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    async function loadInitial() {
      setLoadingCatalog(true);
      setError(null);
      try {
        const [activeCurricula, sysConfig] = await Promise.all([
          curriculumService.getCurricula(true),
          configService.getSystemConfig(),
        ]);

        if (!active) return;
        setAllowStudentLoginPolicy(sysConfig.allowIndependentStudentLogin);

        let availableCurricula = activeCurricula;
        if (initialChild) {
          const allCurricula = await curriculumService.getCurricula(false);
          const existingCurr = allCurricula.find((c) => c.id === initialChild.student.curriculumId);
          if (existingCurr && !availableCurricula.some((c) => c.id === existingCurr.id)) {
            availableCurricula = [...availableCurricula, existingCurr];
          }
        }
        if (!active) return;

        setCurricula(availableCurricula);

        if (initialChild) {
          const { student, studentLoginEmail } = initialChild;
          setFullName(student.fullName);
          setDateOfBirth(student.dateOfBirth);
          setSchoolName(student.schoolName ?? '');
          setCurriculumId(student.curriculumId);
          setGradeId(student.gradeId);
          setEducationLevel(student.educationLevel);
          setRequiredSubjectIds([...student.requiredSubjectIds]);
          setLearningNeeds(student.learningNeeds);
          setEnableStudentLogin(student.userId !== null);
          setStudentEmail(studentLoginEmail ?? '');
        } else {
          const defaultCurrId = availableCurricula[0]?.id ?? '';
          setFullName('');
          setDateOfBirth('');
          setSchoolName('');
          setCurriculumId(defaultCurrId);
          setGradeId('');
          setEducationLevel('ELEMENTARY');
          setRequiredSubjectIds([]);
          setLearningNeeds('');
          setEnableStudentLogin(false);
          setStudentEmail('');
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }

    loadInitial();
    return () => {
      active = false;
    };
  }, [isOpen, initialChild]);

  // Dynamically load grades and subjects whenever curriculumId changes
  useEffect(() => {
    if (!isOpen || !curriculumId) {
      setGrades([]);
      setSubjects([]);
      return;
    }

    let active = true;

    async function loadCurriculumDependencies() {
      const [fetchedGrades, fetchedSubjects] = await Promise.all([
        curriculumService.getGradesByCurriculum(curriculumId),
        curriculumService.getSubjectsByCurriculum(curriculumId, true),
      ]);

      if (!active) return;
      setGrades(fetchedGrades);
      setSubjects(fetchedSubjects);

      setGradeId((prevGradeId) => {
        const matched = fetchedGrades.find((g) => g.id === prevGradeId);
        if (matched) {
          setEducationLevel(matched.educationLevel);
          return matched.id;
        }
        const first = fetchedGrades[0];
        if (first) {
          setEducationLevel(first.educationLevel);
          return first.id;
        }
        return '';
      });
    }

    loadCurriculumDependencies();
    return () => {
      active = false;
    };
  }, [isOpen, curriculumId]);

  const emailPlaceholder = useMemo(() => computeSlugEmailPreview(fullName), [fullName]);

  function handleCurriculumChange(nextCurriculumId: string) {
    setCurriculumId(nextCurriculumId);
    setGradeId('');
    setRequiredSubjectIds([]);
  }

  function handleGradeChange(nextGradeId: string) {
    setGradeId(nextGradeId);
    const selectedGrade = grades.find((g) => g.id === nextGradeId);
    if (selectedGrade) {
      setEducationLevel(selectedGrade.educationLevel);
    }
  }

  function toggleSubject(subjectId: string) {
    setRequiredSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId],
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your child's full name (at least 2 characters).");
      return;
    }
    if (!dateOfBirth) {
      setError("Please provide your child's date of birth.");
      return;
    }
    if (!curriculumId || !gradeId) {
      setError('Please choose both a curriculum and a grade stage.');
      return;
    }
    if (requiredSubjectIds.length === 0) {
      setError('Please select at least one subject your child needs tutoring in.');
      return;
    }

    const payload: StudentFormPayload = {
      fullName: fullName.trim(),
      dateOfBirth,
      educationLevel,
      curriculumId,
      gradeId,
      schoolName: schoolName.trim() || undefined,
      requiredSubjectIds,
      learningNeeds: learningNeeds.trim(),
      enableStudentLogin: allowStudentLoginPolicy && enableStudentLogin,
      studentEmail:
        allowStudentLoginPolicy && enableStudentLogin && studentEmail.trim()
          ? studentEmail.trim()
          : undefined,
    };

    setSubmitting(true);
    try {
      const saved = initialChild
        ? await studentService.updateStudent(parentUserId, initialChild.student.id, payload)
        : await studentService.createStudent(parentUserId, payload);

      onSaved(saved, initialChild ? 'edit' : 'create');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save child profile.');
    } finally {
      setSubmitting(false);
    }
  }

  const formId = 'child-profile-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEditing ? `Edit ${initialChild?.student.fullName}` : 'Add Child Profile'}
      description="Configure your child's curriculum track, grade stage, subjects, and optional supervised student login."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={submitting || loadingCatalog}>
            {isEditing ? 'Save Changes' : 'Create Child Profile'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="danger" title="Please check the form">
            {error}
          </Alert>
        )}

        {/* Basic Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Student Full Name"
            placeholder="e.g., Selamawit Abebe"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="Date of Birth"
            type="date"
            value={dateOfBirth}
            max={new Date().toISOString().split('T')[0]}
            onChange={(e) => setDateOfBirth(e.target.value)}
            required
          />
        </div>

        <Input
          label="School Name"
          placeholder="e.g., Sandford International School or Gibson Youth Academy"
          value={schoolName}
          onChange={(e) => setSchoolName(e.target.value)}
          helperText="Optional — helps verified tutors align with school pacing."
        />

        {/* Dynamic Cascading Curriculum & Grade */}
        <div className="rounded-xl border border-border-subtle bg-surface-canvas/70 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Curriculum &amp; Academic Stage
            </p>
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[11px] font-semibold text-brand-900">
              {EDUCATION_LEVEL_LABELS[educationLevel]}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Curriculum"
              value={curriculumId}
              onChange={(e) => handleCurriculumChange(e.target.value)}
              placeholder="Select curriculum..."
              required
              options={curricula.map((c) => ({
                value: c.id,
                label: `${c.name} (${c.code})`,
              }))}
            />

            <Select
              label="Grade / Stage"
              value={gradeId}
              onChange={(e) => handleGradeChange(e.target.value)}
              placeholder={grades.length === 0 ? 'No grades configured' : 'Select grade...'}
              disabled={grades.length === 0}
              required
              options={grades.map((g) => ({
                value: g.id,
                label: g.name,
              }))}
            />
          </div>

          {/* Interactive Multi-Select Subject Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-sm font-medium text-text-primary">
                Required Subjects <span className="text-status-danger">*</span>
              </label>
              <span className="text-xs text-text-secondary">
                {requiredSubjectIds.length} selected
              </span>
            </div>

            {subjects.length === 0 ? (
              <p className="text-xs text-text-secondary rounded-lg border border-dashed border-border-subtle bg-surface-card p-3">
                No active subjects found for this curriculum yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2">
                {subjects.map((subject) => {
                  const selected = requiredSubjectIds.includes(subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => toggleSubject(subject.id)}
                      aria-pressed={selected}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                        selected
                          ? 'bg-brand-100 border-brand-700 text-brand-900 font-semibold'
                          : 'bg-surface-card border-border-subtle text-text-primary hover:bg-surface-canvas',
                      )}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden="true" />
                        <span className="truncate">{subject.name}</span>
                      </span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <Textarea
          label="Learning Needs & Goals"
          placeholder="Describe current strengths, challenging topics, exam preparation goals, or preferred study pace..."
          value={learningNeeds}
          onChange={(e) => setLearningNeeds(e.target.value)}
          maxLength={400}
          showCount
          rows={3}
        />

        {/* PO-01 Supervised Student Login Section */}
        <div className="rounded-xl border border-border-subtle bg-surface-card p-4 space-y-3">
          <Toggle
            checked={allowStudentLoginPolicy && enableStudentLogin}
            onChange={(next) => setEnableStudentLogin(next)}
            disabled={!allowStudentLoginPolicy}
            label="Enable Supervised Student Login (PO-01)"
            description={
              allowStudentLoginPolicy
                ? 'Allows your child to sign in to the read-only Student Space to check lesson schedules and progress summaries.'
                : 'Independent student logins are currently disabled by platform policy.'
            }
          />

          <Alert variant="info" icon={<ShieldCheck className="h-4 w-4" />} className="py-3">
            For K–12 safety, student logins are read-only and supervised. Recommended for IGCSE,
            A-Level, and Grades 9–12.
          </Alert>

          {allowStudentLoginPolicy && enableStudentLogin && (
            <div className="pt-1 space-y-2">
              <Input
                label="Student Login Email (Optional)"
                type="email"
                placeholder={emailPlaceholder}
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                helperText={
                  DATA_PROVIDER === 'firebase'
                    ? `Leave blank to auto-assign "${emailPlaceholder}". Initial password: ${DEMO_PASSWORD}`
                    : `Leave blank to auto-assign "${emailPlaceholder}". Demo password: ${DEMO_PASSWORD}`
                }
              />
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
