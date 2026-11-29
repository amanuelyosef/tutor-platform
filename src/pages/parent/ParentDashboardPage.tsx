import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService, safetyService } from '@/services';
import { loadMockState } from '@/services/mock/mockStore';
import type {
  Booking,
  Curriculum,
  GradeLevel,
  Lesson,
  ParentProfile,
  StudentProfile,
  Subject,
  TutorProfile,
} from '@/types/domain';

interface ResolvedChildCard {
  student: StudentProfile;
  curriculumName: string;
  gradeName: string;
  subjectBadges: Array<{ id: string; name: string }>;
}

interface UpcomingLessonPreview {
  lesson: Lesson;
  studentName: string;
  tutorName: string;
  subjectName: string;
  deliveryMode: Booking['deliveryMode'];
}

export function ParentDashboardPage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [parentProfile, setParentProfile] = useState<ParentProfile | null>(null);
  const [childrenCards, setChildrenCards] = useState<ResolvedChildCard[]>([]);
  const [upcomingLessons, setUpcomingLessons] = useState<UpcomingLessonPreview[]>([]);
  const [openAlertCount, setOpenAlertCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function hydrateDashboard() {
      if (!user) return;
      setLoading(true);
      try {
        const state = loadMockState();
        const profile = state.parents.find((p) => p.userId === user.id) ?? null;
        const myStudents = profile
          ? state.students.filter((s) => s.parentId === profile.id)
          : [];

        const [curricula, alertCount] = await Promise.all([
          curriculumService.getCurricula(false),
          safetyService.getOpenAlertCountForUser(user.id, user.role),
        ]);
        const curriculumMap = new Map<string, Curriculum>(
          curricula.map((c) => [c.id, c]),
        );

        const uniqueCurriculumIds = Array.from(
          new Set([
            ...myStudents.map((s) => s.curriculumId),
            ...state.bookings.map((b) => b.curriculumId),
          ]),
        );

        const gradeMap = new Map<string, GradeLevel>();
        const subjectMap = new Map<string, Subject>();

        await Promise.all(
          uniqueCurriculumIds.map(async (currId) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(currId),
              curriculumService.getSubjectsByCurriculum(currId, false),
            ]);
            grades.forEach((g) => gradeMap.set(g.id, g));
            subjects.forEach((s) => subjectMap.set(s.id, s));
          }),
        );

        const resolvedChildren: ResolvedChildCard[] = myStudents.map((student) => ({
          student,
          curriculumName: curriculumMap.get(student.curriculumId)?.name ?? 'Curriculum',
          gradeName: gradeMap.get(student.gradeId)?.name ?? 'Grade Level',
          subjectBadges: student.requiredSubjectIds.map((subId) => ({
            id: subId,
            name: subjectMap.get(subId)?.name ?? 'Subject',
          })),
        }));

        const myBookings = profile
          ? state.bookings.filter((b) => b.parentId === profile.id)
          : [];
        const bookingById = new Map<string, Booking>(myBookings.map((b) => [b.id, b]));
        const studentById = new Map<string, StudentProfile>(myStudents.map((s) => [s.id, s]));
        const tutorById = new Map<string, TutorProfile>(state.tutors.map((t) => [t.id, t]));

        const scheduledLessons: UpcomingLessonPreview[] = state.lessons
          .filter((l) => l.status === 'SCHEDULED' && bookingById.has(l.bookingId))
          .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
          .map((lesson) => {
            const booking = bookingById.get(lesson.bookingId)!;
            return {
              lesson,
              studentName: studentById.get(booking.studentId)?.fullName ?? 'Student',
              tutorName: tutorById.get(booking.tutorId)?.fullName ?? 'Assigned Tutor',
              subjectName: subjectMap.get(booking.subjectId)?.name ?? 'Subject',
              deliveryMode: booking.deliveryMode,
            };
          });

        if (active) {
          setParentProfile(profile);
          setChildrenCards(resolvedChildren);
          setUpcomingLessons(scheduledLessons);
          setOpenAlertCount(alertCount);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    hydrateDashboard();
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

  const firstName = user?.fullName.split(' ')[0] ?? 'Parent';
  const subCityLabel = parentProfile
    ? `${parentProfile.subCity}, ${parentProfile.city}`
    : `${BRAND_CONFIG.defaultCity}, ${BRAND_CONFIG.market}`;

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Welcome back, {firstName}
            </h2>
            <Badge variant="parent" icon={<MapPin className="h-3 w-3" />}>
              {subCityLabel}
            </Badge>
          </div>
          <p className="text-sm text-text-secondary mt-1">
            Manage your children&apos;s learning profiles, book verified tutors, and track structured
            progress reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to="/parent/children">
            <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              Add Child
            </Button>
          </Link>
          <Link to="/parent/discover">
            <Button variant="primary" size="sm" leftIcon={<Search className="h-4 w-4" />}>
              Find Verified Tutors
            </Button>
          </Link>
        </div>
      </div>

      {/* Quick Actions Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link to="/parent/children" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <Users className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700 transition-colors" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">Add Child</h3>
            <p className="text-xs text-text-secondary mt-1">
              Manage student profiles, school details, and learning goals.
            </p>
          </Card>
        </Link>

        <Link to="/parent/discover" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-status-verified">
                <Search className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700 transition-colors" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              Find Verified Tutors
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Filter by curriculum, grade, Addis Ababa sub-city, and rate.
            </p>
          </Card>
        </Link>

        <Link to="/parent/progress" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-100 text-accent-600">
                <TrendingUp className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700 transition-colors" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              View Progress
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Review mastery trends, attendance logs, and verified reviews (Phase 4).
            </p>
          </Card>
        </Link>
      </div>

      {/* My Children Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-text-primary">My Children</h3>
            <p className="text-xs text-text-secondary">
              Parent-controlled K–12 profiles with dynamically resolved curricula and subjects
            </p>
          </div>
          <Badge variant="neutral">{childrenCards.length} Enrolled</Badge>
        </div>

        {childrenCards.length === 0 ? (
          <Card className="text-center py-8 space-y-3">
            <p className="font-display font-semibold text-text-primary">
              No child profiles added yet
            </p>
            <p className="text-sm text-text-secondary max-w-md mx-auto">
              Create your child&apos;s curriculum and grade profile to match with verified tutors
              across {BRAND_CONFIG.defaultCity}.
            </p>
            <div>
              <Link to="/parent/children">
                <Button size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                  Add Child Profile
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {childrenCards.map(({ student, curriculumName, gradeName, subjectBadges }) => {
              const hasStudentLogin = student.userId !== null;
              return (
                <Card key={student.id}>
                  <CardHeader>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-lg">{student.fullName}</CardTitle>
                        {hasStudentLogin ? (
                          <Badge variant="student" icon={<UserCheck className="h-3 w-3" />}>
                            Student Login Enabled
                          </Badge>
                        ) : (
                          <Badge variant="neutral" icon={<ShieldCheck className="h-3 w-3" />}>
                            Parent-Managed Only
                          </Badge>
                        )}
                      </div>
                      <CardDescription>
                        {student.schoolName ?? 'School not specified'}
                      </CardDescription>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="brand">{curriculumName}</Badge>
                      <Badge variant="info">{gradeName}</Badge>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-text-secondary mb-1.5">
                        Required Subjects
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {subjectBadges.map((sub) => (
                          <span
                            key={sub.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-1 text-xs font-medium text-text-primary"
                          >
                            <BookOpen className="h-3 w-3 text-brand-700" />
                            {sub.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <p className="text-xs text-text-secondary leading-relaxed border-t border-border-subtle pt-3">
                      <strong className="text-text-primary">Focus:</strong> {student.learningNeeds}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Platform Readiness Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={cn(openAlertCount > 0 && 'border-red-300 bg-red-50/40')}>
          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Safeguarding Status
          </p>
          <p
            className={cn(
              'font-display text-2xl font-bold mt-1',
              openAlertCount > 0 ? 'text-status-danger' : 'text-status-verified',
            )}
          >
            {openAlertCount} Active Alert{openAlertCount === 1 ? '' : 's'}
          </p>
          <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
            {openAlertCount > 0
              ? 'An open conduct or safety report is currently queued for Platform Administrator review.'
              : 'All scheduled lessons and communication channels are clear with zero safety flags.'}
          </p>
          <Link
            to="/parent/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline mt-2"
          >
            Manage Bookings &amp; Safety
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Upcoming Lessons Preview
            </p>
            <Link
              to="/parent/bookings"
              className="text-xs font-semibold text-brand-700 hover:underline inline-flex items-center gap-1"
            >
              <Calendar className="h-3.5 w-3.5" />
              View All
            </Link>
          </div>
          {upcomingLessons.length === 0 ? (
            <div className="mt-2">
              <p className="text-sm font-semibold text-text-primary">No upcoming sessions</p>
              <p className="text-xs text-text-secondary mt-1">
                Book a verified tutor from Find Verified Tutors to populate your lesson calendar.
              </p>
            </div>
          ) : (
            <ul className="mt-2 space-y-2">
              {upcomingLessons.slice(0, 2).map((item) => (
                <li
                  key={item.lesson.id}
                  className="rounded-lg bg-surface-canvas border border-border-subtle px-3 py-2 text-xs"
                >
                  <p className="font-semibold text-text-primary">
                    {item.studentName} • {item.subjectName}
                  </p>
                  <p className="text-text-secondary mt-0.5">
                    With {item.tutorName} ({item.deliveryMode === 'PHYSICAL' ? 'In-Person' : 'Online'})
                    {' • '}
                    {new Date(item.lesson.scheduledStart).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Alert variant="info" title="Child Safety Guarantee" className="h-full">
          Only Admin-verified tutors appear in discovery, and parent oversight applies across every
          child profile and booking (FR-006).
        </Alert>
      </section>
    </div>
  );
}
