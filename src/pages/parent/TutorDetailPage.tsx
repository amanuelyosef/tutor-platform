import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { RequestBookingModal } from '@/components/parent/RequestBookingModal';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { curriculumService, tutorService } from '@/services';
import type { TutorPublicDetail } from '@/services/interfaces/tutorService';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';

const WEEKLY_DAYS: Array<{ dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; label: string }> = [
  { dayOfWeek: 1, label: 'Mon' },
  { dayOfWeek: 2, label: 'Tue' },
  { dayOfWeek: 3, label: 'Wed' },
  { dayOfWeek: 4, label: 'Thu' },
  { dayOfWeek: 5, label: 'Fri' },
  { dayOfWeek: 6, label: 'Sat' },
  { dayOfWeek: 0, label: 'Sun' },
];

export function TutorDetailPage() {
  const { tutorId } = useParams<{ tutorId: string }>();
  const { user, dataVersion } = useAuth();

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<TutorPublicDetail | null>(null);
  const [curriculumMap, setCurriculumMap] = useState<Map<string, Curriculum>>(new Map());
  const [gradeMap, setGradeMap] = useState<Map<string, GradeLevel>>(new Map());
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());

  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function hydrateDetail() {
      if (!tutorId) {
        setDetail(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const [fetchedDetail, allCurricula] = await Promise.all([
          tutorService.getVerifiedTutorPublicDetail(tutorId, user?.id),
          curriculumService.getCurricula(false),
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
        setDetail(fetchedDetail);
        setCurriculumMap(cMap);
        setGradeMap(gMap);
        setSubjectMap(sMap);
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateDetail();
    return () => {
      active = false;
    };
  }, [tutorId, user?.id, dataVersion]);

  if (loading && detail?.tutor.id !== tutorId) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-5">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="lg:col-span-4 space-y-5">
            <SkeletonCard />
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/parent/discover"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Verified Tutor Search
        </Link>
        <EmptyState
          icon={ShieldCheck}
          title="Tutor Profile Unavailable"
          description="Only verified tutors can be viewed. Pending, rejected, or unrecognized tutor profiles are strictly hidden from parent discovery (FR-014)."
          action={
            <Link to="/parent/discover">
              <Button>Return to Discovery</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const { tutor, score, subjectMappings, availability, verifiedCredentials, hasAcceptedBooking, unlockedContact } =
    detail;

  const deliveryLabel =
    tutor.deliveryMode === 'BOTH'
      ? 'Physical & Online'
      : tutor.deliveryMode === 'PHYSICAL'
        ? 'Physical (In-Person)'
        : 'Online Only';

  return (
    <div className="space-y-5">
      {/* Back Link */}
      <div>
        <Link
          to="/parent/discover"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Verified Tutor Search
        </Link>
      </div>

      {/* 2-Column Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Profile Hero Card */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <Avatar name={tutor.fullName} src={tutor.photoUrl} role="TUTOR" size="xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
                    {tutor.fullName}
                  </h2>
                  <Badge variant="verified" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                    Verified Tutor
                  </Badge>
                  {tutor.isNewTutor && (
                    <Badge variant="pending" icon={<Sparkles className="h-3.5 w-3.5" />}>
                      New Verified Tutor
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="h-4 w-4 text-brand-700" aria-hidden="true" />
                    {tutor.yearsExperience} Years Experience
                  </span>
                  <span>•</span>
                  <span>{deliveryLabel}</span>
                </div>

                <p className="text-sm text-text-primary leading-relaxed pt-1">{tutor.bio}</p>
              </div>
            </div>
          </Card>

          {/* Subjects & Grade Ranges Table */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Subjects &amp; Supported Grade Ranges
                </CardTitle>
                <CardDescription>
                  Curricula, subjects, and grade ranges covered by this tutor
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {subjectMappings.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  No subject mappings published yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="bg-surface-canvas border-b border-border-subtle text-xs font-semibold text-text-secondary">
                      <tr>
                        <th className="py-3 px-4">Curriculum</th>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4">Supported Grade Range</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle bg-surface-card">
                      {subjectMappings.map((mapping) => {
                        const curr = curriculumMap.get(mapping.curriculumId);
                        const subj = subjectMap.get(mapping.subjectId);
                        const minG = gradeMap.get(mapping.minGradeId);
                        const maxG = gradeMap.get(mapping.maxGradeId);
                        return (
                          <tr key={mapping.id}>
                            <td className="py-3 px-4">
                              <Badge variant="brand">{curr?.name ?? mapping.curriculumId}</Badge>
                            </td>
                            <td className="py-3 px-4 font-semibold text-text-primary">
                              {subj?.name ?? mapping.subjectId}
                            </td>
                            <td className="py-3 px-4 text-xs sm:text-sm text-text-secondary">
                              {minG?.name ?? mapping.minGradeId} → {maxG?.name ?? mapping.maxGradeId}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Verified Academic Credentials Card (NO raw document URLs) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Verified Academic Credentials
                </CardTitle>
                <CardDescription>
                  Degree titles and institutions audited by Platform Administrators (source
                  certificates remain private)
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {verifiedCredentials.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  Tutor profile verified by Platform Administration.
                </p>
              ) : (
                verifiedCredentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-sm text-text-primary">{cred.degreeTitle}</p>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {cred.institution} • Class of {cred.graduationYear}
                      </p>
                    </div>
                    <Badge variant="verified" icon={<ShieldCheck className="h-3 w-3" />}>
                      {cred.verifiedAt
                        ? `Verified by Admin (${new Date(cred.verifiedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            year: 'numeric',
                          })})`
                        : 'Verified by Admin'}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Weekly Availability Schedule */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Weekly Availability Schedule
                </CardTitle>
                <CardDescription>
                  Recurring weekly tutoring windows in EAT ({BRAND_CONFIG.timezone})
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {WEEKLY_DAYS.map((day) => {
                  const slots = availability.filter((a) => a.dayOfWeek === day.dayOfWeek);
                  return (
                    <div
                      key={day.dayOfWeek}
                      className="rounded-xl border border-border-subtle bg-surface-canvas p-2.5 flex flex-col gap-1.5 min-h-[82px]"
                    >
                      <p className="text-xs font-bold text-text-primary border-b border-border-subtle pb-1">
                        {day.label}
                      </p>
                      {slots.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Unavailable</p>
                      ) : (
                        slots.map((slot) => (
                          <div
                            key={slot.id}
                            className="rounded-md bg-brand-100 px-1.5 py-1 text-[11px] font-semibold text-brand-900 text-center"
                          >
                            {slot.startTime}–{slot.endTime}
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Sticky Action Column */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
          {/* Rate & Standing Card */}
          <Card>
            <CardContent className="space-y-4">
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-border-subtle">
                <div>
                  <p className="text-xs font-medium text-text-secondary">Hourly Rate</p>
                  <p className="font-display text-2xl font-extrabold text-brand-900">
                    {tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}
                    <span className="text-xs font-medium text-text-secondary"> / hour</span>
                  </p>
                </div>
                <Badge variant="verified">Verified</Badge>
              </div>

              {/* Standing / Score */}
              <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-accent-500" aria-hidden="true" />
                    Platform Standing
                  </span>
                  {score ? (
                    <Badge variant="pending">Rank #{score.rankPosition}</Badge>
                  ) : (
                    <Badge variant="brand">Cold-Start Boost</Badge>
                  )}
                </div>
                {score ? (
                  <>
                    <p className="font-display text-xl font-bold text-text-primary">
                      {score.overallScore.toFixed(1)} / 100
                    </p>
                    <p className="text-xs text-text-secondary">
                      {score.completedLessonsCount} lessons completed • {score.verifiedReviewsCount}{' '}
                      verified reviews
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Newly verified educator! Fairly boosted in discovery until initial lesson
                    reviews are recorded.
                  </p>
                )}
              </div>

              {/* Service Areas */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-text-secondary">
                  Service Areas ({BRAND_CONFIG.defaultCity})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {tutor.serviceAreas.length === 0 ? (
                    <span className="text-xs text-text-secondary">Online sessions anywhere</span>
                  ) : (
                    tutor.serviceAreas.map((area) => (
                      <Badge key={area} variant="neutral" icon={<MapPin className="h-3 w-3" />}>
                        {area}
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              <Button
                fullWidth
                size="lg"
                leftIcon={<Calendar className="h-4 w-4" />}
                onClick={() => setBookingModalOpen(true)}
              >
                Request Tutoring Session
              </Button>
            </CardContent>
          </Card>

          {/* Contact & Child-Safety PII Card (Guideline Sec 6) */}
          {hasAcceptedBooking && unlockedContact ? (
            <Card className="border-emerald-300 bg-emerald-50/50">
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <Unlock className="h-4 w-4 text-status-verified shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold">
                      Contact Unlocked (Active Booking)
                    </h3>
                  </div>
                  <Badge variant="verified">Authorized</Badge>
                </div>
                <p className="text-xs text-emerald-900/80 leading-relaxed">
                  You have an accepted/active tutoring engagement with {tutor.fullName}, so direct
                  coordination contact details are visible below.
                </p>
                <div className="space-y-2 rounded-xl bg-white border border-emerald-200 p-3 text-xs">
                  <div className="flex items-center gap-2 text-text-primary">
                    <Phone className="h-3.5 w-3.5 text-status-verified shrink-0" />
                    <span className="font-semibold">{unlockedContact.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 text-text-primary">
                    <Mail className="h-3.5 w-3.5 text-status-verified shrink-0" />
                    <span className="font-semibold">{unlockedContact.email}</span>
                  </div>
                  {unlockedContact.exactAddress && (
                    <div className="flex items-center gap-2 text-text-primary">
                      <MapPin className="h-3.5 w-3.5 text-status-verified shrink-0" />
                      <span>{unlockedContact.exactAddress}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-slate-200 bg-slate-50">
              <CardContent className="space-y-2.5">
                <div className="flex items-center gap-2 text-slate-800">
                  <Lock className="h-4 w-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold">Contact Details Protected</h3>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
                  For child safety and privacy (FR-019, Guideline Sec 6), tutor phone numbers,
                  personal emails, and exact addresses remain masked until the tutor accepts a
                  booking request from you.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Live Booking Request Modal (FR-020, PO-02, PO-04) */}
      <RequestBookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        tutor={tutor}
        subjectMappings={subjectMappings}
        availability={availability}
        onBookingCreated={() => {
          // State refreshes via dataVersion bump inside RequestBookingModal
        }}
      />
    </div>
  );
}
