import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  FolderOpen,
  GraduationCap,
  ShieldCheck,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { curriculumService, materialsService } from '@/services';
import { loadMockState } from '@/services/mock/mockStore';
import type {
  LearningMaterial,
  Lesson,
  ProgressReport,
  StudentProfile,
  TutorProfile,
} from '@/types/domain';

interface StudentLessonPreview {
  lesson: Lesson;
  subjectName: string;
  deliveryMode: 'PHYSICAL' | 'ONLINE';
}

export function StudentDashboardPage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [curriculumName, setCurriculumName] = useState('');
  const [gradeName, setGradeName] = useState('');
  const [assignedTutor, setAssignedTutor] = useState<TutorProfile | null>(null);
  const [assignedSubject, setAssignedSubject] = useState('');
  const [upcomingLessons, setUpcomingLessons] = useState<StudentLessonPreview[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [latestReport, setLatestReport] = useState<ProgressReport | null>(null);

  useEffect(() => {
    let active = true;

    async function hydrateStudent() {
      if (!user) return;
      setLoading(true);
      try {
        const state = loadMockState();
        const student = state.students.find((s) => s.userId === user.id) ?? null;

        if (!student) {
          if (active) setLoading(false);
          return;
        }

        const [curricula, grades, subjects, studentMaterials] = await Promise.all([
          curriculumService.getCurricula(false),
          curriculumService.getGradesByCurriculum(student.curriculumId),
          curriculumService.getSubjectsByCurriculum(student.curriculumId, false),
          materialsService.getMaterialsForStudent(user.id),
        ]);

        const curr = curricula.find((c) => c.id === student.curriculumId);
        const grade = grades.find((g) => g.id === student.gradeId);
        const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));

        const myBookings = state.bookings.filter(
          (b) => b.studentId === student.id && (b.status === 'ACTIVE' || b.status === 'ACCEPTED'),
        );
        const primaryBooking = myBookings[0] ?? null;
        const tutor = primaryBooking
          ? state.tutors.find((t) => t.id === primaryBooking.tutorId) ?? null
          : null;

        const bookingById = new Map(myBookings.map((b) => [b.id, b]));
        const scheduled = state.lessons
          .filter((l) => l.status === 'SCHEDULED' && bookingById.has(l.bookingId))
          .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
          .map((lesson) => {
            const b = bookingById.get(lesson.bookingId)!;
            return {
              lesson,
              subjectName: subjectMap.get(b.subjectId) ?? 'Subject',
              deliveryMode: b.deliveryMode,
            };
          });

        const reports = state.progressReports
          .filter((r) => r.studentId === student.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        if (active) {
          setStudentProfile(student);
          setCurriculumName(curr?.name ?? 'Curriculum');
          setGradeName(grade?.name ?? 'Grade');
          setAssignedTutor(tutor);
          setAssignedSubject(
            primaryBooking ? subjectMap.get(primaryBooking.subjectId) ?? 'Tutoring' : '',
          );
          setUpcomingLessons(scheduled);
          setMaterials(studentMaterials);
          setLatestReport(reports[0] ?? null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateStudent();
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  const firstName = user?.fullName.split(' ')[0] ?? 'Student';

  return (
    <div className="space-y-6">
      {/* Friendly Student Greeting & Academic Badge Strip */}
      <div className="rounded-2xl border border-[#047857]/20 bg-gradient-to-r from-[#ECFDF5] via-surface-card to-surface-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Hi {firstName}! Ready to learn?
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Badge variant="student" icon={<GraduationCap className="h-3.5 w-3.5" />}>
                {gradeName || 'K–12 Track'}
                {studentProfile?.schoolName ? ` • ${studentProfile.schoolName}` : ''}
              </Badge>
              <Badge variant="brand">{curriculumName}</Badge>
              <Badge variant="neutral" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Parent-Supervised Account
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Starter Learning Cards (Strict RBAC: no marketplace, feedback, or admin links) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Upcoming Lessons Preview */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#047857]">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Upcoming Lessons</CardTitle>
                <CardDescription>Your scheduled study sessions</CardDescription>
              </div>
            </div>
            <Link to="/student/schedule">
              <Button variant="ghost" size="sm">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingLessons.length === 0 ? (
              <p className="text-sm text-text-secondary">
                No upcoming lessons scheduled right now. Your parent coordinates your tutoring
                schedule.
              </p>
            ) : (
              upcomingLessons.map((item) => (
                <div
                  key={item.lesson.id}
                  className="rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-sm text-text-primary">{item.subjectName}</p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {new Date(item.lesson.scheduledStart).toLocaleString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <Badge variant={item.deliveryMode === 'ONLINE' ? 'info' : 'verified'}>
                    {item.deliveryMode === 'ONLINE' ? 'Online' : 'In-Person'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Card 2: Assigned Tutor Preview (No PII exposed!) */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3730A3]">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Assigned Tutor</CardTitle>
                <CardDescription>Verified mentor assigned by your parent</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {assignedTutor ? (
              <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display font-bold text-base text-text-primary">
                    {assignedTutor.fullName}
                  </p>
                  <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                    Verified
                  </Badge>
                </div>
                <p className="text-xs font-medium text-brand-700">
                  Teaching: {assignedSubject} • {assignedTutor.yearsExperience} yrs experience
                </p>
                <p className="text-xs text-text-secondary leading-relaxed">{assignedTutor.bio}</p>
              </div>
            ) : (
              <p className="text-sm text-text-secondary">
                No tutor assigned yet. Your parent can select a verified tutor for your subjects.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Card 3: Shared Learning Materials */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Shared Learning Materials</CardTitle>
                <CardDescription>
                  {materials.length === 0
                    ? 'Worksheets, study notes & past papers'
                    : `${materials.length} shared item${materials.length === 1 ? '' : 's'} • ${materials.filter((m) => !m.completedByStudent).length} to do`}
                </CardDescription>
              </div>
            </div>
            <Link to="/student/materials">
              <Button variant="ghost" size="sm">
                Open
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {materials.length === 0 ? (
              <p className="text-sm text-text-secondary">
                No worksheets or assignments shared yet. Your tutor can upload study sets directly
                for you.
              </p>
            ) : (
              materials.slice(0, 2).map((mat) => (
                <div
                  key={mat.id}
                  className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <BookOpen className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs sm:text-sm text-text-primary truncate">
                        {mat.title}
                      </p>
                      <p className="text-xs text-text-secondary truncate mt-0.5">
                        {mat.resourceLabel}
                      </p>
                    </div>
                  </div>
                  <Badge variant={mat.completedByStudent ? 'verified' : 'pending'} className="shrink-0">
                    {mat.completedByStudent ? 'Completed' : 'To Do'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Card 4: My Progress Milestones */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-100 text-accent-600">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>My Progress Milestones</CardTitle>
                <CardDescription>Latest learning summary from your tutor</CardDescription>
              </div>
            </div>
            <Link to="/student/progress">
              <Button variant="ghost" size="sm">
                Details
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {latestReport ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-text-primary">
                    {latestReport.topicsCovered}
                  </span>
                  <Badge variant="verified">Mastery {latestReport.masteryScore}/5</Badge>
                </div>
                <p className="text-xs text-text-secondary">
                  <strong className="text-text-primary">Next Step:</strong>{' '}
                  {latestReport.recommendations}
                </p>
              </div>
            ) : (
              <p className="text-sm text-text-secondary">
                Your progress milestones will appear here after your tutor submits your first
                lesson report.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
