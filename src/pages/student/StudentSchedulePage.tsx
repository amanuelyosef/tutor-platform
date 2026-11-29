import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Video,
} from 'lucide-react';
import { SafetyReportModal } from '@/components/shared/SafetyReportModal';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatTimeRange } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService } from '@/services';
import type { ResolvedLessonItem } from '@/services/interfaces/bookingService';

type StudentScheduleTab = 'UPCOMING' | 'PAST';

export function StudentSchedulePage() {
  const { user, dataVersion } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lessons, setLessons] = useState<ResolvedLessonItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });
  const [activeTab, setActiveTab] = useState<StudentScheduleTab>('UPCOMING');
  const [bannerText, setBannerText] = useState<string | null>(null);

  const [safetyContext, setSafetyContext] = useState<{
    bookingId: string;
    lessonId?: string;
    contextLabel: string;
  } | null>(null);

  const loadSchedule = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [list, taxMaps] = await Promise.all([
        bookingService.getScheduleForStudent(user.id),
        loadTaxonomyMaps(),
      ]);
      setLessons(list);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule, dataVersion]);

  const upcomingLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.lesson.status === 'SCHEDULED')
        .sort((a, b) => a.lesson.scheduledStart.localeCompare(b.lesson.scheduledStart)),
    [lessons],
  );

  const pastLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.lesson.status !== 'SCHEDULED')
        .sort((a, b) => b.lesson.scheduledStart.localeCompare(a.lesson.scheduledStart)),
    [lessons],
  );

  const defaultBookingForSafety = lessons[0] ?? null;

  if (!user) return null;

  const visibleList = activeTab === 'UPCOMING' ? upcomingLessons : pastLessons;

  return (
    <div className="space-y-6">
      {/* Calm, Student-Friendly Header */}
      <div className="rounded-2xl border border-[#047857]/20 bg-gradient-to-r from-[#ECFDF5] via-surface-card to-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              My Lesson Schedule
            </h2>
            <Badge variant="student" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Read-Only • Parent-Supervised
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">
            Check your upcoming study sessions, join online classes, and review completed lesson
            notes from your assigned tutor.
          </p>
        </div>

        {defaultBookingForSafety && (
          <Button
            variant="outline"
            size="sm"
            className="border-red-200 text-status-danger hover:bg-red-50 shrink-0"
            leftIcon={<ShieldAlert className="h-4 w-4" />}
            onClick={() =>
              setSafetyContext({
                bookingId: defaultBookingForSafety.booking.id,
                contextLabel: `Student Support: ${
                  taxonomy.subjectMap.get(defaultBookingForSafety.booking.subjectId)?.name ??
                  'Tutoring'
                } with ${defaultBookingForSafety.tutorName}`,
              })
            }
          >
            Report a Safety or Conduct Concern
          </Button>
        )}
      </div>

      {bannerText && (
        <Alert
          variant="success"
          title="Concern Sent to Administrators"
          action={
            <Button variant="ghost" size="sm" onClick={() => setBannerText(null)}>
              Dismiss
            </Button>
          }
        >
          {bannerText}
        </Alert>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('UPCOMING')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
            activeTab === 'UPCOMING'
              ? 'bg-brand-700 border-brand-700 text-white'
              : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
          )}
        >
          <span>Upcoming Lessons</span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-bold',
              activeTab === 'UPCOMING' ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
            )}
          >
            {upcomingLessons.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('PAST')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
            activeTab === 'PAST'
              ? 'bg-brand-700 border-brand-700 text-white'
              : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
          )}
        >
          <span>Past Sessions</span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-bold',
              activeTab === 'PAST' ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
            )}
          >
            {pastLessons.length}
          </span>
        </button>
      </div>

      {/* Session Cards (Strictly Read-Only, Zero Tutor PII) */}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visibleList.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={
            activeTab === 'UPCOMING' ? 'No upcoming lessons scheduled' : 'No past sessions recorded'
          }
          description="Your parent coordinates tutoring requests and schedules with your assigned tutor."
        />
      ) : (
        <div className="space-y-4">
          {visibleList.map((item) => {
            const { lesson, booking, tutorName } = item;
            const subjectName = taxonomy.subjectMap.get(booking.subjectId)?.name ?? booking.subjectId;
            const currName =
              taxonomy.curriculumMap.get(booking.curriculumId)?.name ?? booking.curriculumId;

            return (
              <Card key={lesson.id}>
                <CardContent className="space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="brand" icon={<BookOpen className="h-3 w-3" />}>
                          {subjectName}
                        </Badge>
                        <Badge variant="neutral">{currName}</Badge>
                        <Badge
                          variant={booking.deliveryMode === 'ONLINE' ? 'info' : 'verified'}
                          icon={
                            booking.deliveryMode === 'ONLINE' ? (
                              <Video className="h-3 w-3" />
                            ) : (
                              <MapPin className="h-3 w-3" />
                            )
                          }
                        >
                          {booking.deliveryMode === 'ONLINE' ? 'Online' : 'In-Person'}
                        </Badge>

                        {lesson.status === 'COMPLETED' && (
                          <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                            Completed
                          </Badge>
                        )}
                        {lesson.status === 'CANCELLED' && <Badge variant="neutral">Cancelled</Badge>}
                        {lesson.status === 'NO_SHOW' && <Badge variant="danger">Missed Session</Badge>}
                      </div>

                      <p className="font-display text-base font-bold text-text-primary">
                        {formatEatDate(lesson.scheduledStart)} •{' '}
                        {formatEatTimeRange(lesson.scheduledStart, lesson.scheduledEnd)}
                      </p>

                      <p className="text-xs sm:text-sm text-text-secondary flex items-center gap-1.5">
                        <UserCheck className="h-4 w-4 text-status-verified shrink-0" />
                        <span>
                          Assigned Tutor: <strong className="text-text-primary">{tutorName}</strong>
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {lesson.status === 'SCHEDULED' &&
                        booking.deliveryMode === 'ONLINE' &&
                        lesson.meetingUrl && (
                          <a
                            href={lesson.meetingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-700 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-brand-600 transition-colors"
                          >
                            <ExternalLink className="h-4 w-4" />
                            Join Online Class
                          </a>
                        )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-status-danger hover:bg-red-50"
                        leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setSafetyContext({
                            bookingId: booking.id,
                            lessonId: lesson.id,
                            contextLabel: `${subjectName} with ${tutorName} (${formatEatDate(
                              lesson.scheduledStart,
                            )})`,
                          })
                        }
                      >
                        Report a Safety or Conduct Concern
                      </Button>
                    </div>
                  </div>

                  {lesson.status === 'SCHEDULED' &&
                    booking.deliveryMode === 'ONLINE' &&
                    !lesson.meetingUrl && (
                      <p className="text-xs text-text-secondary rounded-lg bg-surface-canvas border border-border-subtle px-3 py-2">
                        Your tutor will share the online meeting link here before class starts.
                      </p>
                    )}

                  {lesson.status === 'COMPLETED' && lesson.lessonNotes && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-950">
                      <strong className="font-semibold">Tutor Summary:</strong> {lesson.lessonNotes}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Supportive K-12 Safety Reporting Channel */}
      {safetyContext && (
        <SafetyReportModal
          isOpen={Boolean(safetyContext)}
          onClose={() => setSafetyContext(null)}
          bookingId={safetyContext.bookingId}
          lessonId={safetyContext.lessonId}
          contextLabel={safetyContext.contextLabel}
          onSubmitted={() =>
            setBannerText(
              'Thank you for speaking up. Your report was sent directly to Platform Administrators for immediate review.',
            )
          }
        />
      )}
    </div>
  );
}
