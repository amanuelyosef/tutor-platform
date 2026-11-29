import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  GraduationCap,
  Layers,
  MapPin,
  Plus,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { Toggle } from '@/components/ui/Toggle';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService } from '@/services';
import type { Curriculum, EducationLevel, GradeLevel, Subject } from '@/types/domain';

interface CurriculumSummaryRow {
  curriculum: Curriculum;
  grades: GradeLevel[];
  subjects: Subject[];
}

const EDUCATION_LEVEL_OPTIONS: Array<{ value: EducationLevel; label: string }> = [
  { value: 'PRESCHOOL', label: 'Preschool / Early Years' },
  { value: 'ELEMENTARY', label: 'Elementary / Primary' },
  { value: 'MIDDLE', label: 'Middle / Lower Secondary' },
  { value: 'HIGH_SCHOOL', label: 'High School / Diploma' },
];

const SUBJECT_CATEGORIES = [
  'STEM',
  'Sciences',
  'Languages',
  'Humanities & Social',
  'Humanities & Business',
  'Technology',
  'Arts',
];

export function AdminCurriculaPage() {
  const { dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CurriculumSummaryRow[]>([]);
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<string>('');
  const [locations, setLocations] = useState<string[]>([]);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(
    null,
  );

  // Add Curriculum Modal
  const [currModalOpen, setCurrModalOpen] = useState(false);
  const [newCurrName, setNewCurrName] = useState('');
  const [newCurrCode, setNewCurrCode] = useState('');
  const [newCurrDesc, setNewCurrDesc] = useState('');
  const [savingCurr, setSavingCurr] = useState(false);
  const [currError, setCurrError] = useState<string | null>(null);

  // Add Grade inline form
  const [newGradeName, setNewGradeName] = useState('');
  const [newGradeLevel, setNewGradeLevel] = useState<EducationLevel>('HIGH_SCHOOL');
  const [newGradeSort, setNewGradeSort] = useState('1');
  const [savingGrade, setSavingGrade] = useState(false);

  // Add Subject inline form
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCategory, setNewSubjectCategory] = useState('STEM');
  const [savingSubject, setSavingSubject] = useState(false);

  // Add Service Area inline form
  const [newAreaName, setNewAreaName] = useState('');
  const [savingArea, setSavingArea] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [allCurricula, allLocations] = await Promise.all([
        curriculumService.getCurricula(false),
        curriculumService.getLocations(),
      ]);

      const hydratedRows = await Promise.all(
        allCurricula.map(async (curriculum) => {
          const [grades, subjects] = await Promise.all([
            curriculumService.getGradesByCurriculum(curriculum.id),
            curriculumService.getSubjectsByCurriculum(curriculum.id, false),
          ]);
          return { curriculum, grades, subjects };
        }),
      );

      setRows(hydratedRows);
      setLocations(allLocations);
      setSelectedCurriculumId((prev) => {
        if (prev && hydratedRows.some((r) => r.curriculum.id === prev)) {
          return prev;
        }
        return hydratedRows[0]?.curriculum.id ?? '';
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog, dataVersion]);

  const selectedRow = rows.find((r) => r.curriculum.id === selectedCurriculumId) ?? rows[0] ?? null;

  useEffect(() => {
    if (selectedRow) {
      const maxSort = selectedRow.grades.reduce((acc, g) => Math.max(acc, g.sortOrder), 0);
      setNewGradeSort(String(maxSort + 1));
    }
  }, [selectedRow]);

  async function handleCreateCurriculum(event: FormEvent) {
    event.preventDefault();
    setCurrError(null);
    setSavingCurr(true);
    try {
      const created = await curriculumService.createCurriculum({
        name: newCurrName,
        code: newCurrCode,
        description: newCurrDesc,
        isActive: true,
      });
      setCurrModalOpen(false);
      setNewCurrName('');
      setNewCurrCode('');
      setNewCurrDesc('');
      setSelectedCurriculumId(created.id);
      setFeedback({
        type: 'success',
        text: `Added curriculum "${created.name}" (${created.code}). Add grade stages and subjects below so it appears across Parent & Tutor forms.`,
      });
      bumpDataVersion();
    } catch (err) {
      setCurrError(err instanceof Error ? err.message : 'Unable to create curriculum.');
    } finally {
      setSavingCurr(false);
    }
  }

  async function handleToggleCurriculum(curriculum: Curriculum, nextActive: boolean) {
    setFeedback(null);
    try {
      await curriculumService.toggleCurriculumActive(curriculum.id, nextActive);
      setFeedback({
        type: 'success',
        text: `${curriculum.name} is now ${nextActive ? 'active' : 'inactive'}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update curriculum status.',
      });
    }
  }

  async function handleCreateGrade(event: FormEvent) {
    event.preventDefault();
    if (!selectedRow) return;
    setFeedback(null);
    setSavingGrade(true);
    try {
      const created = await curriculumService.createGrade({
        curriculumId: selectedRow.curriculum.id,
        name: newGradeName,
        educationLevel: newGradeLevel,
        sortOrder: Number(newGradeSort) || selectedRow.grades.length + 1,
      });
      setNewGradeName('');
      setFeedback({
        type: 'success',
        text: `Added grade stage "${created.name}" to ${selectedRow.curriculum.name}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Unable to add grade stage.',
      });
    } finally {
      setSavingGrade(false);
    }
  }

  async function handleCreateSubject(event: FormEvent) {
    event.preventDefault();
    if (!selectedRow) return;
    setFeedback(null);
    setSavingSubject(true);
    try {
      const created = await curriculumService.createSubject({
        curriculumId: selectedRow.curriculum.id,
        name: newSubjectName,
        category: newSubjectCategory,
        isActive: true,
      });
      setNewSubjectName('');
      setFeedback({
        type: 'success',
        text: `Added subject "${created.name}" to ${selectedRow.curriculum.name}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Unable to add subject.',
      });
    } finally {
      setSavingSubject(false);
    }
  }

  async function handleToggleSubject(subject: Subject, nextActive: boolean) {
    setFeedback(null);
    try {
      await curriculumService.toggleSubjectActive(subject.id, nextActive);
      setFeedback({
        type: 'success',
        text: `${subject.name} is now ${nextActive ? 'active' : 'inactive'}.`,
      });
      bumpDataVersion();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update subject.',
      });
    }
  }

  async function handleAddLocation(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setSavingArea(true);
    try {
      const updated = await curriculumService.addLocation(newAreaName);
      setLocations(updated);
      setFeedback({
        type: 'success',
        text: `Added service area "${newAreaName.trim()}" to discovery and tutor area selectors.`,
      });
      setNewAreaName('');
      bumpDataVersion();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err instanceof Error ? err.message : 'Unable to add service area.',
      });
    } finally {
      setSavingArea(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Architecture Banner */}
      <Alert variant="info" icon={<Layers className="h-5 w-5" />} title="Data-Driven Multi-Curriculum Architecture">
        Add new curricula such as IB or American, grade stages, subjects, or Ethiopian service areas
        without code changes. Active entries propagate immediately to Parent Child Setup, Tutor
        Teaching Matrix, and Parent Discovery filters.
      </Alert>

      {feedback && (
        <Alert
          variant={feedback.type}
          title={feedback.type === 'success' ? 'Catalog Updated' : 'Catalog Error'}
          action={
            <Button variant="ghost" size="sm" onClick={() => setFeedback(null)}>
              Dismiss
            </Button>
          }
        >
          {feedback.text}
        </Alert>
      )}

      {/* Section 1: Curricula Selector & Creator */}
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BookMarked className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Curricula Catalog ({rows.length})
            </CardTitle>
            <CardDescription>
              Select a curriculum to manage its grade stages and subjects, or toggle availability
            </CardDescription>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setCurrError(null);
              setCurrModalOpen(true);
            }}
          >
            Add Curriculum
          </Button>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {rows.map(({ curriculum, grades, subjects }) => {
              const isSelected = selectedRow?.curriculum.id === curriculum.id;
              return (
                <div
                  key={curriculum.id}
                  className={cn(
                    'rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3',
                    isSelected
                      ? 'border-brand-700 bg-brand-50/50 ring-1 ring-brand-700/30'
                      : 'border-border-subtle bg-surface-canvas hover:bg-white',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCurriculumId(curriculum.id)}
                    className="text-left cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-text-primary">
                        {curriculum.name}
                      </span>
                      <Badge variant={isSelected ? 'brand' : 'neutral'}>{curriculum.code}</Badge>
                    </div>
                    <p className="text-xs text-text-secondary line-clamp-2">
                      {curriculum.description}
                    </p>
                    <p className="text-xs font-medium text-brand-700 pt-1">
                      {grades.length} {grades.length === 1 ? 'grade' : 'grades'} •{' '}
                      {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}
                    </p>
                  </button>

                  <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between gap-2">
                    <Badge variant={curriculum.isActive ? 'verified' : 'neutral'}>
                      {curriculum.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    <Toggle
                      checked={curriculum.isActive}
                      onChange={(next) => handleToggleCurriculum(curriculum, next)}
                      label="Active"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Selected Curriculum Details (2-column grid) */}
      {selectedRow && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Grade Stages Card */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Grade Stages — {selectedRow.curriculum.name}
                </CardTitle>
                <CardDescription>
                  Ordered progression used for child setup and tutor grade-range matching
                </CardDescription>
              </div>
              <Badge variant="brand">{selectedRow.grades.length} Stages</Badge>
            </CardHeader>

            <CardContent className="space-y-4">
              {selectedRow.grades.length === 0 ? (
                <p className="text-xs text-text-secondary rounded-xl border border-dashed border-border-subtle p-4 text-center">
                  No grade stages configured yet for {selectedRow.curriculum.name}.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle overflow-hidden">
                  {selectedRow.grades.map((grade) => (
                    <li
                      key={grade.id}
                      className="flex items-center justify-between gap-3 bg-surface-card px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-canvas border border-border-subtle text-xs font-bold text-text-secondary">
                          {grade.sortOrder}
                        </span>
                        <span className="font-medium text-text-primary truncate">{grade.name}</span>
                      </div>
                      <Badge variant="neutral" className="shrink-0">
                        {grade.educationLevel}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}

              {/* Add Grade Inline Form */}
              <form
                onSubmit={handleCreateGrade}
                className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                  Add Grade Stage
                </p>
                <Input
                  label="Stage Name"
                  placeholder="e.g., IB Diploma (Years 12–13)"
                  value={newGradeName}
                  onChange={(e) => setNewGradeName(e.target.value)}
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <Select
                      label="Education Level"
                      value={newGradeLevel}
                      onChange={(e) => setNewGradeLevel(e.target.value as EducationLevel)}
                      options={EDUCATION_LEVEL_OPTIONS}
                    />
                  </div>
                  <Input
                    label="Sort Order"
                    type="number"
                    min={1}
                    value={newGradeSort}
                    onChange={(e) => setNewGradeSort(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  isLoading={savingGrade}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Add Grade Stage
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Subjects Card */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Subjects — {selectedRow.curriculum.name}
                </CardTitle>
                <CardDescription>
                  Subjects available for parent child profiles and tutor teaching matrices
                </CardDescription>
              </div>
              <Badge variant="brand">{selectedRow.subjects.length} Subjects</Badge>
            </CardHeader>

            <CardContent className="space-y-4">
              {selectedRow.subjects.length === 0 ? (
                <p className="text-xs text-text-secondary rounded-xl border border-dashed border-border-subtle p-4 text-center">
                  No subjects configured yet for {selectedRow.curriculum.name}.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle overflow-hidden max-h-80 overflow-y-auto">
                  {selectedRow.subjects.map((subject) => (
                    <li
                      key={subject.id}
                      className="flex items-center justify-between gap-3 bg-surface-card px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-text-primary truncate">{subject.name}</p>
                        <p className="text-xs text-text-secondary">{subject.category}</p>
                      </div>
                      <Toggle
                        checked={subject.isActive}
                        onChange={(next) => handleToggleSubject(subject, next)}
                        label={subject.isActive ? 'On' : 'Off'}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {/* Add Subject Inline Form */}
              <form
                onSubmit={handleCreateSubject}
                className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                  Add Subject
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Subject Name"
                    placeholder="e.g., IB Mathematics"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    required
                  />
                  <Select
                    label="Category"
                    value={newSubjectCategory}
                    onChange={(e) => setNewSubjectCategory(e.target.value)}
                    options={SUBJECT_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  isLoading={savingSubject}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Add Subject
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 3: Service Areas */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Service Areas (Addis Ababa &amp; Expansion Cities)
            </CardTitle>
            <CardDescription>
              Sub-cities and neighborhoods shared across tutor onboarding and parent discovery
            </CardDescription>
          </div>
          <Badge variant="neutral">{locations.length} Areas</Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {locations.map((loc) => (
              <Badge key={loc} variant="neutral" icon={<MapPin className="h-3 w-3" />}>
                {loc}
              </Badge>
            ))}
          </div>

          <form
            onSubmit={handleAddLocation}
            className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 max-w-lg"
          >
            <Input
              label="Add Area / City"
              placeholder="e.g., Megenagna or Hawassa"
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              required
            />
            <Button
              type="submit"
              isLoading={savingArea}
              leftIcon={<Plus className="h-4 w-4" />}
              className="shrink-0 h-[42px]"
            >
              Add Area
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Add Curriculum Modal */}
      <Modal
        isOpen={currModalOpen}
        onClose={() => {
          if (!savingCurr) setCurrModalOpen(false);
        }}
        size="md"
        title="Add New Curriculum"
        description="Create a new curriculum track (e.g., IB, American, French) that immediately integrates with student profiles and tutor discovery."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCurrModalOpen(false)}
              disabled={savingCurr}
            >
              Cancel
            </Button>
            <Button type="submit" form="add-curriculum-form" isLoading={savingCurr}>
              Create Curriculum
            </Button>
          </>
        }
      >
        <form id="add-curriculum-form" onSubmit={handleCreateCurriculum} className="space-y-4">
          {currError && (
            <Alert variant="danger" title="Validation Error">
              {currError}
            </Alert>
          )}
          <Input
            label="Curriculum Name"
            placeholder="e.g., International Baccalaureate"
            value={newCurrName}
            onChange={(e) => setNewCurrName(e.target.value)}
            required
          />
          <Input
            label="Short Code"
            placeholder="e.g., IB"
            value={newCurrCode}
            onChange={(e) => setNewCurrCode(e.target.value)}
            helperText="Uppercase identifier shown in badges (automatically formatted)."
            required
          />
          <Textarea
            label="Description"
            placeholder="Describe the academic pathway and grade range..."
            value={newCurrDesc}
            onChange={(e) => setNewCurrDesc(e.target.value)}
            rows={3}
          />
        </form>
      </Modal>
    </div>
  );
}
