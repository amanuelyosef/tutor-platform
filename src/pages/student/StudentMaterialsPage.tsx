import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  FileText,
  Headphones,
  Link2,
  ShieldCheck,
  Sparkles,
  Square,
  Video,
  Wifi,
} from 'lucide-react';
import { SupervisedMessagingPanel } from '@/components/shared/SupervisedMessagingPanel';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatDateTime, formatEatTimeRange } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, materialsService, videoRoomProvider } from '@/services';
import type { ResolvedLessonItem } from '@/services/interfaces/bookingService';
import type { LearningMaterial, LearningMaterialType } from '@/types/domain';

type StudentMaterialsTab = 'materials' | 'messages' | 'lobby';
type MaterialFilterChip = 'ALL' | LearningMaterialType;

const FILTER_CHIPS: Array<{ key: MaterialFilterChip; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'WORKSHEET', label: 'Worksheets' },
  { key: 'PAST_PAPER', label: 'Past Papers' },
  { key: 'ASSIGNMENT', label: 'Assignments' },
  { key: 'LINK', label: 'Links' },
];

const TYPE_LABELS: Record<LearningMaterialType, string> = {
  WORKSHEET: 'Worksheet',
  PAST_PAPER: 'Past Paper',
  ASSIGNMENT: 'Assignment',
  LINK: 'Study Link',
};

function parseTabParam(raw: string | null): StudentMaterialsTab {
  if (raw === 'messages' || raw === 'lobby') {
    return raw;
  }
  return 'materials';
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function StudentMaterialsPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = parseTabParam(searchParams.get('tab'));

  const [loading, setLoading] = useState(true);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [lessons, setLessons] = useState<ResolvedLessonItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  const [filterChip, setFilterChip] = useState<MaterialFilterChip>('ALL');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadStudentWorkspace = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [matList, scheduleList, taxMaps] = await Promise.all([
        materialsService.getMaterialsForStudent(user.id),
        bookingService.getScheduleForStudent(user.id),
        loadTaxonomyMaps(),
      ]);
      setMaterials(matList);
      setLessons(scheduleList);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadStudentWorkspace();
  }, [loadStudentWorkspace, dataVersion]);

  function setTab(nextTab: StudentMaterialsTab) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  const filteredMaterials = useMemo(() => {
    if (filterChip === 'ALL') return materials;
    return materials.filter((m) => m.type === filterChip);
  }, [materials, filterChip]);

  const completedCount = useMemo(
    () => materials.filter((m) => m.completedByStudent).length,
    [materials],
  );

  const upcomingOnlineLessons = useMemo(
    () =>
      lessons
        .filter(
          (item) =>
            item.booking.deliveryMode === 'ONLINE' && item.lesson.status === 'SCHEDULED',
        )
        .sort((a, b) => a.lesson.scheduledStart.localeCompare(b.lesson.scheduledStart)),
    [lessons],
  );

  async function handleToggleComplete(materialId: string) {
    if (!user || togglingId) return;
    setTogglingId(materialId);
    setErrorText(null);
    try {
      await materialsService.toggleMaterialCompleted(materialId, user.id);
      bumpDataVersion();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to update completion status.');
    } finally {
      setTogglingId(null);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: StudentMaterialsTab; label: string; badge?: number }> = [
    { key: 'materials', label: 'Study Materials & Assignments', badge: materials.length },
    { key: 'messages', label: 'Supervised Tutor Messages' },
    { key: 'lobby', label: 'Online Study Room', badge: upcomingOnlineLessons.length },
  ];

  return (
    <div className="space-y-6">
      {/* Calm Student Header */}
      <div className="rounded-2xl border border-[#047857]/20 bg-gradient-to-r from-[#ECFDF5] via-surface-card to-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Learning Materials &amp; Supervised Updates
            </h2>
            <Badge variant="student" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Parent-Supervised Space
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">
            Access worksheets and assignments shared by your tutor, track completed work, and join
            parent-visible discussions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="verified" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
            {completedCount} / {materials.length} Completed
          </Badge>
        </div>
      </div>

      {errorText && (
        <Alert
          variant="danger"
          action={
            <Button variant="ghost" size="sm" onClick={() => setErrorText(null)}>
              Dismiss
            </Button>
          }
        >
          {errorText}
        </Alert>
      )}

      {/* 3 Student-Friendly Tabs */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Student learning space tabs"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
                selected
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
              )}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-bold',
                    selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Study Materials & Assignments */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          {/* Filter Chips */}
          <div className="flex flex-wrap items-center gap-2">
            {FILTER_CHIPS.map((chip) => {
              const selected = filterChip === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setFilterChip(chip.key)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                    selected
                      ? 'bg-[#047857] border-[#047857] text-white'
                      : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="space-y-4">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : filteredMaterials.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No materials in this category"
              description="Worksheets, past papers, and assignments shared by your tutor appear here automatically."
            />
          ) : (
            <div className="space-y-3.5">
              {filteredMaterials.map((mat) => {
                const isBusy = togglingId === mat.id;
                return (
                  <Card
                    key={mat.id}
                    className={cn(
                      'transition-colors',
                      mat.completedByStudent && 'border-emerald-200 bg-emerald-50/20',
                    )}
                  >
                    <CardContent className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-text-primary">
                              {mat.title}
                            </h3>
                            <Badge variant="brand">{TYPE_LABELS[mat.type]}</Badge>
                            {mat.completedByStudent ? (
                              <Badge
                                variant="verified"
                                icon={<CheckCircle2 className="h-3 w-3" />}
                              >
                                Completed
                              </Badge>
                            ) : (
                              <Badge variant="pending">To Do</Badge>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary">
                            Shared {formatEatDateTime(mat.createdAt)}
                            {mat.dueDate ? ` • Due ${formatEatDate(mat.dueDate)}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleComplete(mat.id)}
                          aria-pressed={mat.completedByStudent}
                          className={cn(
                            'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors shrink-0 cursor-pointer',
                            mat.completedByStudent
                              ? 'bg-emerald-50 border-emerald-300 text-status-verified hover:bg-emerald-100'
                              : 'bg-surface-card border-border-subtle text-text-primary hover:bg-surface-canvas',
                          )}
                        >
                          {mat.completedByStudent ? (
                            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
                          )}
                          <span>
                            {mat.completedByStudent ? 'Completed' : 'Mark as Completed'}
                          </span>
                        </button>
                      </div>

                      <p className="text-sm text-text-primary leading-relaxed">{mat.description}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          {mat.type === 'LINK' || isHttpUrl(mat.resourceLabel) ? (
                            <Link2 className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                          )}
                          {isHttpUrl(mat.resourceLabel) ? (
                            <a
                              href={mat.resourceLabel}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-brand-700 hover:underline inline-flex items-center gap-1 break-all"
                            >
                              <span>{mat.resourceLabel}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="font-semibold text-text-primary break-all">
                              {mat.resourceLabel}
                            </span>
                          )}
                        </div>

                        {mat.dueDate && (
                          <span className="inline-flex items-center gap-1 font-medium text-accent-600 shrink-0">
                            <Calendar className="h-3.5 w-3.5" />
                            Due {formatEatDate(mat.dueDate)}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Supervised Tutor Messages */}
      {activeTab === 'messages' && <SupervisedMessagingPanel />}

      {/* TAB 3: Online Study Room (PO-05) */}
      {activeTab === 'lobby' && (
        <div className="space-y-5">
          <Alert
            variant="info"
            icon={<Sparkles className="h-5 w-5" />}
            title="Online Study Room (PO-05)"
          >
            Online lessons use verified external classroom links (Zoom, Google Meet, or Jitsi)
            attached by your tutor (mode: <code>{videoRoomProvider.mode}</code>). An integrated
            whiteboard classroom unlocks post-MVP.
          </Alert>

          {/* Scheduled Online Sessions */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Your Online Study Sessions</CardTitle>
                <CardDescription>
                  Click &quot;Join Online Lesson&quot; when it is time for your scheduled session
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <SkeletonCard />
              ) : upcomingOnlineLessons.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-subtle bg-surface-canvas p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <Video className="h-5 w-5 text-brand-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-text-primary">
                        No online lessons scheduled right now
                      </p>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        Your current active sessions are in-person or awaiting tutor confirmation.
                        When an online session is scheduled, your direct Zoom / Google Meet link
                        appears right here.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href="https://meet.google.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <span>Test Google Meet Audio</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://zoom.us/test"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <span>Test Zoom Connection</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                upcomingOnlineLessons.map((item) => {
                  const subjectName =
                    taxonomy.subjectMap.get(item.booking.subjectId)?.name ??
                    item.booking.subjectId;

                  return (
                    <div
                      key={item.lesson.id}
                      className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm sm:text-base font-bold text-text-primary">
                            {formatEatDate(item.lesson.scheduledStart)} •{' '}
                            {formatEatTimeRange(
                              item.lesson.scheduledStart,
                              item.lesson.scheduledEnd,
                            )}
                          </span>
                          <Badge variant="info" icon={<Video className="h-3 w-3" />}>
                            {subjectName}
                          </Badge>
                        </div>
                        <p className="text-xs text-text-secondary">
                          Tutor: <strong className="text-text-primary">{item.tutorName}</strong>
                        </p>
                        {item.lesson.meetingUrl && (
                          <p className="text-xs text-brand-700 break-all font-medium">
                            {item.lesson.meetingUrl}
                          </p>
                        )}
                      </div>

                      {item.lesson.meetingUrl ? (
                        <a
                          href={item.lesson.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-600 transition-colors shrink-0"
                        >
                          <Video className="h-4 w-4" />
                          <span>Join Online Lesson</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <Badge variant="pending">Meeting link pending tutor upload</Badge>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Student Pre-Session Checklist */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#047857]">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle>Pre-Session Study Checklist</CardTitle>
                  <CardDescription>Quick checks before joining your tutor online</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-xs sm:text-sm text-text-primary">
                <li className="flex items-start gap-2.5">
                  <Wifi className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>
                    Join from a quiet space 5 minutes early and check your microphone and headphones.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BookOpen className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>
                    Have your notebook, calculator, and today&apos;s worksheet open from the Study
                    Materials tab.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>
                    If you ever feel uncomfortable or need help, let your parent know or report a
                    safety concern on your Schedule page.
                  </span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
