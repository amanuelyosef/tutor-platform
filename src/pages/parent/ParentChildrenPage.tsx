import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Edit3,
  GraduationCap,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { ChildProfileModal } from '@/components/parent/ChildProfileModal';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { curriculumService, studentService } from '@/services';
import type { StudentWithAccountInfo } from '@/services/interfaces/studentService';
import type { Curriculum, EducationLevel, GradeLevel, Subject } from '@/types/domain';

const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  PRESCHOOL: 'Preschool',
  ELEMENTARY: 'Elementary',
  MIDDLE: 'Middle School',
  HIGH_SCHOOL: 'High School',
};

function computeAge(dateOfBirth: string): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function ParentChildrenPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<StudentWithAccountInfo[]>([]);
  const [curriculumMap, setCurriculumMap] = useState<Map<string, Curriculum>>(new Map());
  const [gradeMap, setGradeMap] = useState<Map<string, GradeLevel>>(new Map());
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());

  const [modalOpen, setModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<StudentWithAccountInfo | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<StudentWithAccountInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const loadChildrenData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [studentList, allCurricula] = await Promise.all([
        studentService.getStudentsByParentUserId(user.id),
        curriculumService.getCurricula(false),
      ]);

      const cMap = new Map<string, Curriculum>(allCurricula.map((c) => [c.id, c]));
      const gMap = new Map<string, GradeLevel>();
      const sMap = new Map<string, Subject>();

      const currIds = Array.from(new Set(studentList.map((item) => item.student.curriculumId)));
      await Promise.all(
        currIds.map(async (currId) => {
          const [grades, subjects] = await Promise.all([
            curriculumService.getGradesByCurriculum(currId),
            curriculumService.getSubjectsByCurriculum(currId, false),
          ]);
          grades.forEach((g) => gMap.set(g.id, g));
          subjects.forEach((s) => sMap.set(s.id, s));
        }),
      );

      setChildren(studentList);
      setCurriculumMap(cMap);
      setGradeMap(gMap);
      setSubjectMap(sMap);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadChildrenData();
  }, [loadChildrenData, dataVersion]);

  function openAddModal() {
    setEditingChild(null);
    setModalOpen(true);
  }

  function openEditModal(item: StudentWithAccountInfo) {
    setEditingChild(item);
    setModalOpen(true);
  }

  function openDeleteModal(item: StudentWithAccountInfo) {
    setDeleteError(null);
    setDeleteTarget(item);
  }

  function handleChildSaved(saved: StudentWithAccountInfo, mode: 'create' | 'edit') {
    setBannerMessage(
      mode === 'create'
        ? `${saved.student.fullName}'s student profile has been created.`
        : `${saved.student.fullName}'s profile has been updated.`,
    );
    bumpDataVersion();
  }

  async function handleConfirmDelete() {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await studentService.deleteStudent(user.id, deleteTarget.student.id);
      const removedName = deleteTarget.student.fullName;
      setDeleteTarget(null);
      setBannerMessage(`${removedName}'s profile was removed.`);
      bumpDataVersion();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to remove student profile.');
    } finally {
      setDeleting(false);
    }
  }

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              My Children
            </h2>
            <Badge variant="brand" icon={<Users className="h-3.5 w-3.5" />}>
              {children.length} {children.length === 1 ? 'Child' : 'Children'}
            </Badge>
          </div>
          <p className="text-sm text-text-secondary mt-1">
            Manage K–12 student profiles, dynamic curriculum tracks, required subjects, and
            supervised student logins.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openAddModal}
          className="shrink-0"
        >
          Add Child Profile
        </Button>
      </div>

      {bannerMessage && (
        <Alert
          variant="success"
          title="Profile Saved"
          action={
            <Button variant="ghost" size="sm" onClick={() => setBannerMessage(null)}>
              Dismiss
            </Button>
          }
        >
          {bannerMessage}
        </Alert>
      )}

      {/* Children Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : children.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No child profiles yet"
          description="Add your first child's curriculum, grade stage, and subjects so BrightPath can match you with Admin-verified tutors."
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openAddModal}>
              Add Child Profile
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {children.map((item) => {
            const { student, studentLoginEmail } = item;
            const age = computeAge(student.dateOfBirth);
            const curriculum = curriculumMap.get(student.curriculumId);
            const grade = gradeMap.get(student.gradeId);
            const hasStudentLogin = student.userId !== null && Boolean(studentLoginEmail);

            return (
              <Card key={student.id} className="flex flex-col justify-between">
                <div>
                  <CardHeader className="flex-col sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-lg">{student.fullName}</CardTitle>
                        {age !== null && <Badge variant="neutral">{age} yrs</Badge>}
                      </div>
                      <CardDescription className="mt-1">
                        {student.schoolName || 'School not specified'}
                      </CardDescription>
                    </div>

                    {hasStudentLogin ? (
                      <Badge variant="student" icon={<UserCheck className="h-3 w-3" />}>
                        Student Login Enabled
                      </Badge>
                    ) : (
                      <Badge variant="neutral" icon={<ShieldCheck className="h-3 w-3" />}>
                        Parent-Managed Only
                      </Badge>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Curriculum, Grade, Level Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="brand">
                        {curriculum ? curriculum.name : student.curriculumId}
                      </Badge>
                      <Badge variant="info">{grade ? grade.name : student.gradeId}</Badge>
                      <Badge variant="neutral">
                        {EDUCATION_LEVEL_LABELS[student.educationLevel]}
                      </Badge>
                    </div>

                    {/* Required Subjects */}
                    <div>
                      <p className="text-xs font-semibold text-text-secondary mb-1.5">
                        Required Subjects
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {student.requiredSubjectIds.map((subId) => {
                          const subj = subjectMap.get(subId);
                          return (
                            <span
                              key={subId}
                              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-1 text-xs font-medium text-text-primary"
                            >
                              <BookOpen className="h-3 w-3 text-brand-700" aria-hidden="true" />
                              {subj ? subj.name : subId}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Learning Needs */}
                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3">
                      <p className="text-xs font-semibold text-text-primary mb-1">
                        Learning Needs &amp; Focus
                      </p>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {student.learningNeeds}
                      </p>
                    </div>

                    {/* Supervised Login Credentials Preview */}
                    {hasStudentLogin && (
                      <div className="flex items-center gap-2 rounded-lg bg-[#ECFDF5] border border-[#047857]/20 px-3 py-2 text-xs text-[#047857]">
                        <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Student login: <strong className="font-semibold">{studentLoginEmail}</strong>
                        </span>
                      </div>
                    )}
                  </CardContent>
                </div>

                <CardFooter className="flex-wrap gap-2">
                  <Link to={`/parent/discover?childId=${student.id}`}>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Search className="h-3.5 w-3.5" />}
                    >
                      Find Tutors
                    </Button>
                  </Link>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditModal(item)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-status-danger hover:bg-red-50 hover:text-status-danger"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => openDeleteModal(item)}
                    >
                      Remove
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Child Modal */}
      <ChildProfileModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        parentUserId={user.id}
        initialChild={editingChild}
        onSaved={handleChildSaved}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        size="sm"
        title="Remove Child Profile"
        description={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.student.fullName}?`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deleting}
              onClick={handleConfirmDelete}
            >
              Remove Profile
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {deleteError && (
            <Alert variant="danger" title="Removal Blocked">
              {deleteError}
            </Alert>
          )}
          <p className="text-sm text-text-secondary leading-relaxed">
            Removing this profile also disables any supervised student login attached to it.
            Profiles with active or pending tutoring bookings cannot be removed.
          </p>
        </div>
      </Modal>
    </div>
  );
}
