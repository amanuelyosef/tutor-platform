import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Inbox,
  MapPin,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { curriculumService } from '@/services';
import { loadMockState } from '@/services/mock/mockStore';
import type {
  Curriculum,
  Lesson,
  Qualification,
  Subject,
  TutorProfile,
  TutorScore,
} from '@/types/domain';

interface AssignedSessionPreview {
  lesson: Lesson;
  studentName: string;
  subjectName: string;
  deliveryMode: 'PHYSICAL' | 'ONLINE';
}

export function TutorDashboardPage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tutorProfile, setTutorProfile] = useState<TutorProfile | null>(null);
  const [qualifications, setQualifications] = useState<Qualification[]>([]);
  const [tutorScore, setTutorScore] = useState<TutorScore | null>(null);
  const [curriculumItems, setCurriculumItems] = useState<Array<{ id: string; name: string }>>([]);
  const [subjectItems, setSubjectItems] = useState<Array<{ id: string; label: string }>>([]);
  const [assignedSessions, setAssignedSessions] = useState<AssignedSessionPreview[]>([]);

  useEffect(() => {
    let active = true;

    async function hydrateTutor() {
      if (!user) return;
      setLoading(true);
      try {
        const state = loadMockState();
        const tutor = state.tutors.find((t) => t.userId === user.id) ?? null;

        const allCurricula = await curriculumService.getCurricula(false);
        const curriculumMap = new Map<string, Curriculum>(
          allCurricula.map((c) => [c.id, c]),
        );

        const subjectMap = new Map<string, Subject>();
        await Promise.all(
          allCurricula.map(async (curr) => {
            const subjects = await curriculumService.getSubjectsByCurriculum(curr.id, false);
            subjects.forEach((s) => subjectMap.set(s.id, s));
          }),
        );

        const myQuals = tutor
          ? state.qualifications.filter((q) => q.tutorId === tutor.id)
          : [];
        const myScore = tutor
          ? state.tutorScores.find((s) => s.tutorId === tutor.id) ?? null
          : null;

        const myBookings = tutor
          ? state.bookings.filter((b) => b.tutorId === tutor.id)
          : [];
        const bookingMap = new Map(myBookings.map((b) => [b.id, b]));
        const studentMap = new Map(state.students.map((s) => [s.id, s]));

        const sessions: AssignedSessionPreview[] = state.lessons
          .filter((l) => l.status === 'SCHEDULED' && bookingMap.has(l.bookingId))
          .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))
          .map((lesson) => {
            const b = bookingMap.get(lesson.bookingId)!;
            return {
              lesson,
              studentName: studentMap.get(b.studentId)?.fullName ?? 'Assigned Student',
              subjectName: subjectMap.get(b.subjectId)?.name ?? 'Subject',
              deliveryMode: b.deliveryMode,
            };
          });

        if (active) {
          setTutorProfile(tutor);
          setQualifications(myQuals);
          setTutorScore(myScore);
          setCurriculumItems(
            tutor
              ? tutor.curriculumIds.map((id) => ({
                  id,
                  name: curriculumMap.get(id)?.name ?? id,
                }))
              : [],
          );
          setSubjectItems(
            tutor
              ? tutor.subjectIds.map((id) => {
                  const subj = subjectMap.get(id);
                  const currCode = subj ? curriculumMap.get(subj.curriculumId)?.code : undefined;
                  return {
                    id,
                    label: subj
                      ? currCode
                        ? `${subj.name} (${currCode})`
                        : subj.name
                      : id,
                  };
                })
              : [],
          );
          setAssignedSessions(sessions);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    hydrateTutor();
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

  if (!tutorProfile) {
    return (
      <Alert variant="warning" title="Tutor Profile Not Found">
        No tutor profile is attached to this account yet.
      </Alert>
    );
  }

  const deliveryLabel =
    tutorProfile.deliveryMode === 'BOTH'
      ? 'Physical & Online'
      : tutorProfile.deliveryMode === 'PHYSICAL'
        ? 'Physical (In-Person)'
        : 'Online Only';

  const serviceAreasText =
    tutorProfile.serviceAreas.length > 0
      ? tutorProfile.serviceAreas.join(', ')
      : BRAND_CONFIG.defaultCity;

  return (
    <div className="space-y-6">
      {/* Dynamic Verification Status Banner (FR-014) */}
      {tutorProfile.verificationStatus === 'VERIFIED' && (
        <Alert
          variant="success"
          title="Verified Tutor"
          icon={<CheckCircle2 className="h-5 w-5" />}
          action={<Badge variant="verified">Live in Search</Badge>}
        >
          Your profile is live and visible to parents in{' '}
          <strong>{serviceAreasText}</strong>.
        </Alert>
      )}

      {tutorProfile.verificationStatus === 'PENDING' && (
        <Alert
          variant="warning"
          title="Verification Pending"
          icon={<Clock className="h-5 w-5" />}
          action={
            <Link to="/tutor/profile">
              <Button size="sm" variant="outline">
                Upload Credentials
              </Button>
            </Link>
          }
        >
          Your profile is currently hidden from parent search until an Administrator verifies your
          credentials.
        </Alert>
      )}

      {tutorProfile.verificationStatus === 'REJECTED' && (
        <Alert
          variant="danger"
          title="Verification Action Required"
          icon={<ShieldAlert className="h-5 w-5" />}
        >
          {tutorProfile.rejectionReason ??
            'Your qualification review requires updated documents before approval.'}
        </Alert>
      )}

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2.5">
        <Link to="/tutor/profile">
          <Button variant="primary" size="sm" leftIcon={<UserCheck className="h-4 w-4" />}>
            Complete Profile &amp; Upload Credentials
          </Button>
        </Link>
        <Link to="/tutor/requests">
          <Button variant="outline" size="sm" leftIcon={<Inbox className="h-4 w-4" />}>
            View Booking Requests
          </Button>
        </Link>
        <Link to="/tutor/schedule">
          <Button variant="outline" size="sm" leftIcon={<CalendarDays className="h-4 w-4" />}>
            My Schedule
          </Button>
        </Link>
        <Link to="/tutor/reports">
          <Button variant="outline" size="sm" leftIcon={<ClipboardCheck className="h-4 w-4" />}>
            Submit Progress Report
          </Button>
        </Link>
      </div>

      {/* Starter Profile Summary + Performance Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8">
          <CardHeader>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-xl">{tutorProfile.fullName}</CardTitle>
                <Badge
                  variant={
                    tutorProfile.verificationStatus === 'VERIFIED'
                      ? 'verified'
                      : tutorProfile.verificationStatus === 'PENDING'
                        ? 'pending'
                        : 'danger'
                  }
                >
                  {tutorProfile.verificationStatus}
                </Badge>
              </div>
              <CardDescription className="mt-1">{tutorProfile.bio}</CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3">
                <p className="text-[11px] font-medium text-text-secondary">Hourly Rate</p>
                <p className="font-display font-bold text-base text-brand-900 mt-0.5">
                  {tutorProfile.hourlyRateEtb} {BRAND_CONFIG.currencyCode}/hr
                </p>
              </div>
              <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3">
                <p className="text-[11px] font-medium text-text-secondary">Delivery Mode</p>
                <p className="font-semibold text-sm text-text-primary mt-0.5">{deliveryLabel}</p>
              </div>
              <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3">
                <p className="text-[11px] font-medium text-text-secondary">Experience</p>
                <p className="font-semibold text-sm text-text-primary mt-0.5">
                  {tutorProfile.yearsExperience} Years
                </p>
              </div>
              <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3">
                <p className="text-[11px] font-medium text-text-secondary">Composite Score</p>
                <p className="font-display font-bold text-sm text-text-primary mt-0.5">
                  {tutorScore
                    ? `${tutorScore.overallScore.toFixed(1)} / 100`
                    : 'Pending Verification'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <p className="text-xs font-semibold text-text-secondary mb-1.5">
                  Service Areas ({BRAND_CONFIG.defaultCity})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {tutorProfile.serviceAreas.map((area) => (
                    <Badge key={area} variant="neutral" icon={<MapPin className="h-3 w-3" />}>
                      {area}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-text-secondary mb-1.5">
                  Curricula &amp; Subjects
                </p>
                {curriculumItems.length === 0 && subjectItems.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    No subjects mapped yet — configure in your Profile &amp; Credentials setup.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {curriculumItems.map((curr) => (
                      <Badge key={curr.id} variant="brand">
                        {curr.name}
                      </Badge>
                    ))}
                    {subjectItems.map((subj) => (
                      <Badge key={subj.id} variant="info">
                        {subj.label}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-4 space-y-5">
          {/* Score & Ranking Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-accent-500" />
                <CardTitle>Ranking Standing</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {tutorScore ? (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-3xl font-extrabold text-brand-900">
                      {tutorScore.overallScore.toFixed(1)}
                    </span>
                    <Badge variant="pending">Rank #{tutorScore.rankPosition}</Badge>
                  </div>
                  <p className="text-xs text-text-secondary">
                    Based on {tutorScore.completedLessonsCount} completed lessons and{' '}
                    {tutorScore.verifiedReviewsCount} verified parent reviews (anti-gaming Bayesian
                    score).
                  </p>
                  <Link to="/tutor/performance" className="inline-block">
                    <Button variant="outline" size="sm">
                      View Score Breakdown &amp; Reviews
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  <Badge variant="pending">Pending Verification</Badge>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Performance scoring begins once your credentials are verified and you complete
                    lessons with students.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Credentials & Assigned Sessions */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-brand-700" />
                <CardTitle>Submitted Credentials</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {qualifications.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  No degree certificates uploaded yet. Upload your credentials in Profile &amp;
                  Credentials.
                </p>
              ) : (
                qualifications.map((qual) => (
                  <div
                    key={qual.id}
                    className="rounded-lg border border-border-subtle bg-surface-canvas p-2.5 text-xs"
                  >
                    <p className="font-semibold text-text-primary">{qual.degreeTitle}</p>
                    <p className="text-text-secondary mt-0.5">
                      {qual.institution} ({qual.graduationYear})
                    </p>
                    <p className="mt-1 font-medium text-[11px]">
                      {qual.verifiedBy ? (
                        <span className="text-status-verified">Verified by Admin</span>
                      ) : (
                        <span className="text-accent-600">Awaiting Admin Verification</span>
                      )}
                    </p>
                  </div>
                ))
              )}

              {assignedSessions.length > 0 && (
                <div className="pt-2 border-t border-border-subtle">
                  <p className="text-xs font-semibold text-text-primary mb-1.5">
                    Assigned Upcoming Sessions
                  </p>
                  <ul className="space-y-1.5">
                    {assignedSessions.slice(0, 2).map((session) => (
                      <li
                        key={session.lesson.id}
                        className="text-xs text-text-secondary bg-surface-canvas rounded-lg px-2.5 py-2 border border-border-subtle"
                      >
                        <span className="font-semibold text-text-primary">
                          {session.studentName}
                        </span>{' '}
                        • {session.subjectName} (
                        {new Date(session.lesson.scheduledStart).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                        )
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
