import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { TutorReviewModal } from '@/components/admin/TutorReviewModal';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService, tutorService } from '@/services';
import type { TutorFullBundle } from '@/services/interfaces/tutorService';
import type {
  Curriculum,
  GradeLevel,
  Subject,
  TutorProfile,
  TutorVerificationStatus,
} from '@/types/domain';

type FilterTab = TutorVerificationStatus | 'ALL';

export function AdminVerificationsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [allBundles, setAllBundles] = useState<TutorFullBundle[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>('PENDING');
  const initializedTabRef = useRef(false);

  const [curriculumMap, setCurriculumMap] = useState<Map<string, Curriculum>>(new Map());
  const [gradeMap, setGradeMap] = useState<Map<string, GradeLevel>>(new Map());
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());

  const [selectedBundle, setSelectedBundle] = useState<TutorFullBundle | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [bundles, allCurricula] = await Promise.all([
        tutorService.getTutorsForAdmin('ALL'),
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

      setAllBundles(bundles);
      setCurriculumMap(cMap);
      setGradeMap(gMap);
      setSubjectMap(sMap);

      if (!initializedTabRef.current) {
        initializedTabRef.current = true;
        const hasPending = bundles.some((b) => b.tutor.verificationStatus === 'PENDING');
        setActiveTab(hasPending ? 'PENDING' : 'ALL');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue, dataVersion]);

  const counts = useMemo(() => {
    const pending = allBundles.filter((b) => b.tutor.verificationStatus === 'PENDING').length;
    const verified = allBundles.filter((b) => b.tutor.verificationStatus === 'VERIFIED').length;
    const rejected = allBundles.filter((b) => b.tutor.verificationStatus === 'REJECTED').length;
    return {
      PENDING: pending,
      VERIFIED: verified,
      REJECTED: rejected,
      ALL: allBundles.length,
    };
  }, [allBundles]);

  const visibleBundles = useMemo(() => {
    if (activeTab === 'ALL') return allBundles;
    return allBundles.filter((b) => b.tutor.verificationStatus === activeTab);
  }, [allBundles, activeTab]);

  function handleDecision(updatedTutor: TutorProfile, action: 'APPROVED' | 'REJECTED') {
    setBannerMessage(
      action === 'APPROVED'
        ? {
            type: 'success',
            text: `${updatedTutor.fullName} is now VERIFIED and live in parent search.`,
          }
        : {
            type: 'warning',
            text: `${updatedTutor.fullName} has been marked REJECTED with feedback sent to the tutor.`,
          },
    );
    bumpDataVersion();
  }

  if (!user) {
    return null;
  }

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: 'PENDING', label: 'Pending', count: counts.PENDING },
    { key: 'VERIFIED', label: 'Verified', count: counts.VERIFIED },
    { key: 'REJECTED', label: 'Rejected', count: counts.REJECTED },
    { key: 'ALL', label: 'All', count: counts.ALL },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Tutor KYC Verification Queue
            </h2>
            {counts.PENDING > 0 && (
              <Badge variant="pending" icon={<Clock className="h-3.5 w-3.5" />}>
                {counts.PENDING} Pending Review
              </Badge>
            )}
          </div>
          <p className="text-sm text-text-secondary mt-1">
            Inspect academic qualifications and private contact records before granting parent
            discovery visibility (FR-013, FR-014).
          </p>
        </div>
      </div>

      {bannerMessage && (
        <Alert
          variant={bannerMessage.type === 'success' ? 'success' : 'warning'}
          title={bannerMessage.type === 'success' ? 'Tutor Verified' : 'Review Recorded'}
          action={
            <Button variant="ghost" size="sm" onClick={() => setBannerMessage(null)}>
              Dismiss
            </Button>
          }
        >
          {bannerMessage.text}
        </Alert>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
                selected
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-bold',
                  selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Queue List */}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visibleBundles.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={`No ${activeTab === 'ALL' ? '' : activeTab.toLowerCase() + ' '}tutors`}
          description="Tutors matching this verification status will appear here for credential audit."
          action={
            activeTab !== 'ALL' ? (
              <Button variant="outline" onClick={() => setActiveTab('ALL')}>
                View All Tutors
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleBundles.map((bundle) => {
            const { tutor, qualifications } = bundle;
            const primaryQual = qualifications[0];
            return (
              <Card
                key={tutor.id}
                className={cn(
                  tutor.verificationStatus === 'PENDING' && 'border-amber-300 bg-amber-50/20',
                )}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <Avatar name={tutor.fullName} src={tutor.photoUrl} role="TUTOR" size="lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-base sm:text-lg font-bold text-text-primary">
                          {tutor.fullName}
                        </h3>
                        <Badge
                          variant={
                            tutor.verificationStatus === 'VERIFIED'
                              ? 'verified'
                              : tutor.verificationStatus === 'PENDING'
                                ? 'pending'
                                : 'danger'
                          }
                          icon={
                            tutor.verificationStatus === 'VERIFIED' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : tutor.verificationStatus === 'PENDING' ? (
                              <Clock className="h-3 w-3" />
                            ) : (
                              <ShieldAlert className="h-3 w-3" />
                            )
                          }
                        >
                          {tutor.verificationStatus}
                        </Badge>
                        <Badge variant="neutral">
                          {qualifications.length}{' '}
                          {qualifications.length === 1 ? 'Credential' : 'Credentials'}
                        </Badge>
                      </div>

                      <p className="text-xs sm:text-sm text-text-secondary">
                        {primaryQual
                          ? `${primaryQual.degreeTitle} — ${primaryQual.institution} (${primaryQual.graduationYear})`
                          : 'No degree documents uploaded yet'}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary pt-0.5">
                        <span>{tutor.yearsExperience} yrs experience</span>
                        <span>
                          {tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}/hr
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-brand-700" aria-hidden="true" />
                          {tutor.serviceAreas.length > 0
                            ? tutor.serviceAreas.join(', ')
                            : 'Online / Unspecified'}
                        </span>
                      </div>

                      {tutor.verificationStatus === 'REJECTED' && tutor.rejectionReason && (
                        <p className="text-xs text-status-danger bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mt-1">
                          <strong>Rejection Note:</strong> {tutor.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
                    <Button
                      variant={tutor.verificationStatus === 'PENDING' ? 'primary' : 'outline'}
                      size="sm"
                      leftIcon={<FileCheck2 className="h-4 w-4" />}
                      onClick={() => setSelectedBundle(bundle)}
                    >
                      Inspect &amp; Review
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <TutorReviewModal
        isOpen={Boolean(selectedBundle)}
        onClose={() => setSelectedBundle(null)}
        bundle={selectedBundle}
        adminUserId={user.id}
        curriculumMap={curriculumMap}
        gradeMap={gradeMap}
        subjectMap={subjectMap}
        onDecision={handleDecision}
      />
    </div>
  );
}
