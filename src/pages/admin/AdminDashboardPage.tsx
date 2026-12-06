import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  Clock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService, safetyService, tutorService } from '@/services';
import { getAdminDirectorySummary } from '@/services/portalQueries';
import type { Curriculum, Qualification, TutorProfile } from '@/types/domain';

interface TaxonomyRow {
  curriculum: Curriculum;
  gradeCount: number;
  subjectCount: number;
}

export function AdminDashboardPage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [pendingTutors, setPendingTutors] = useState<
    Array<{ tutor: TutorProfile; qualification?: Qualification }>
  >([]);
  const [verifiedTutorCount, setVerifiedTutorCount] = useState(0);
  const [parentCount, setParentCount] = useState(0);
  const [studentCount, setStudentCount] = useState(0);
  const [openSafetyReports, setOpenSafetyReports] = useState(0);
  const [taxonomyRows, setTaxonomyRows] = useState<TaxonomyRow[]>([]);

  useEffect(() => {
    let active = true;

    async function hydrateAdmin() {
      setLoading(true);
      try {
        const [allTutorBundles, directorySummary, activeCurricula, safetyAlertCount] =
          await Promise.all([
            tutorService.getTutorsForAdmin('ALL'),
            getAdminDirectorySummary(),
            curriculumService.getCurricula(true),
            user ? safetyService.getOpenAlertCountForUser(user.id, user.role) : Promise.resolve(0),
          ]);

        const pending = allTutorBundles
          .filter((b) => b.tutor.verificationStatus === 'PENDING')
          .map((b) => ({
            tutor: b.tutor,
            qualification: b.qualifications[0],
          }));

        const verifiedCount = allTutorBundles.filter(
          (b) => b.tutor.verificationStatus === 'VERIFIED',
        ).length;

        const rows = await Promise.all(
          activeCurricula.map(async (curriculum) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(curriculum.id),
              curriculumService.getSubjectsByCurriculum(curriculum.id, true),
            ]);
            return {
              curriculum,
              gradeCount: grades.length,
              subjectCount: subjects.length,
            };
          }),
        );

        if (active) {
          setPendingTutors(pending);
          setVerifiedTutorCount(verifiedCount);
          setParentCount(directorySummary.parentCount);
          setStudentCount(directorySummary.studentCount);
          setOpenSafetyReports(safetyAlertCount);
          setTaxonomyRows(rows);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateAdmin();
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {openSafetyReports > 0 && (
        <Alert
          variant="danger"
          title={`${openSafetyReports} Open Child-Safety / Conduct Report${openSafetyReports === 1 ? '' : 's'}`}
          icon={<ShieldAlert className="h-5 w-5" />}
          action={
            <Link to="/admin/bookings">
              <Button size="sm" variant="danger">
                Open Safety Queue
              </Button>
            </Link>
          }
        >
          Priority safeguarding reports have been filed and require immediate Platform Administrator
          review.
        </Alert>
      )}

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-amber-200 bg-accent-100/40">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">
              Pending Tutor Verifications
            </p>
            <Clock className="h-4 w-4 text-accent-600" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {pendingTutors.length}
          </p>
          <p className="text-xs text-text-secondary mt-1">
            {pendingTutors.length === 1
              ? `${pendingTutors[0].tutor.fullName} awaiting review`
              : 'Applicants hidden from search'}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Verified Active Tutors
            </p>
            <ShieldCheck className="h-4 w-4 text-status-verified" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {verifiedTutorCount}
          </p>
          <p className="text-xs text-text-secondary mt-1">Live in parent discovery</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Active Curricula
            </p>
            <BookMarked className="h-4 w-4 text-brand-700" />
          </div>
          <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
            {taxonomyRows.length}
          </p>
          <p className="text-xs text-text-secondary mt-1 truncate">
            {taxonomyRows.map((r) => r.curriculum.code).join(' • ') || 'Multi-curriculum catalog'}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Registered Parents &amp; Students
            </p>
            <Users className="h-4 w-4 text-brand-700" />
          </div>
          <p className="font-display text-xl font-extrabold text-text-primary mt-2">
            {parentCount} {parentCount === 1 ? 'Parent' : 'Parents'} / {studentCount}{' '}
            {studentCount === 1 ? 'Student' : 'Students'}
          </p>
          <p className="text-xs text-text-secondary mt-1">K–12 supervised accounts</p>
        </Card>
      </div>

      {/* Quick Governance Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/admin/verifications" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <Badge variant="pending">Action Queue</Badge>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              Review Pending Tutors
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Inspect submitted degrees and approve or reject applications.
            </p>
          </Card>
        </Link>

        <Link to="/admin/bookings" className="group">
          <Card
            className={cn(
              'h-full transition-colors',
              openSafetyReports > 0
                ? 'border-red-300 bg-red-50/40 hover:border-red-400'
                : 'hover:border-brand-700/40',
            )}
          >
            <div className="flex items-center justify-between">
              <Badge variant={openSafetyReports > 0 ? 'danger' : 'verified'}>
                {openSafetyReports} Open Safety Report{openSafetyReports === 1 ? '' : 's'}
              </Badge>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              Bookings &amp; Safety Queue
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Audit attendance logs, resolve disputes, and act on child-safety reports.
            </p>
          </Card>
        </Link>

        <Link to="/admin/curricula" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <Badge variant="brand">Taxonomy</Badge>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              Manage Curricula
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Configure Cambridge, Ethiopian National, IB, and American catalogs.
            </p>
          </Card>
        </Link>

        <Link to="/admin/ranking" className="group">
          <Card className="h-full hover:border-brand-700/40 transition-colors">
            <div className="flex items-center justify-between">
              <Badge variant="admin">PO-03 Config</Badge>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-brand-700" />
            </div>
            <h3 className="font-display font-bold text-sm text-text-primary mt-3">
              Ranking Formula Config
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Tune Bayesian weights (w1–w5, C, m), run simulator, and moderate flagged feedback.
            </p>
          </Card>
        </Link>
      </div>

      {/* Curriculum Taxonomy Snapshot Table + Pending Tutors Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Curriculum Taxonomy Snapshot</CardTitle>
              <CardDescription>
                Active grade stages and subjects fetched from ICurriculumService
              </CardDescription>
            </div>
            <Link to="/admin/curricula">
              <Button variant="outline" size="sm">
                Manage
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border-subtle text-xs font-semibold text-text-secondary">
                    <th className="py-2.5 pr-4">Curriculum</th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3 text-right">Grades</th>
                    <th className="py-2.5 pl-3 text-right">Subjects</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {taxonomyRows.map((row) => (
                    <tr key={row.curriculum.id}>
                      <td className="py-3 pr-4 font-medium text-text-primary">
                        {row.curriculum.name}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant="neutral">{row.curriculum.code}</Badge>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">{row.gradeCount}</td>
                      <td className="py-3 pl-3 text-right font-semibold">{row.subjectCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-brand-700" />
              <CardTitle>Pending Verification Queue</CardTitle>
            </div>
            <Link to="/admin/verifications">
              <Button variant="ghost" size="sm">
                Open Queue
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingTutors.length === 0 ? (
              <p className="text-sm text-text-secondary">No pending tutor verifications.</p>
            ) : (
              pendingTutors.map(({ tutor, qualification }) => (
                <div
                  key={tutor.id}
                  className="rounded-xl border border-amber-200 bg-accent-100/50 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-text-primary">{tutor.fullName}</p>
                    <Badge variant="pending">PENDING</Badge>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {qualification
                      ? `${qualification.degreeTitle} — ${qualification.institution} (${qualification.graduationYear})`
                      : 'Credential document pending upload'}
                  </p>
                  <p className="text-xs text-text-secondary">
                    Areas: {tutor.serviceAreas.join(', ')} • {tutor.hourlyRateEtb} ETB/hr
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
