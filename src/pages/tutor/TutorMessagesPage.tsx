import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Wifi,
} from 'lucide-react';
import { SupervisedMessagingPanel } from '@/components/shared/SupervisedMessagingPanel';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDate, formatEatDateTime, formatEatTimeRange } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, materialsService, videoRoomProvider } from '@/services';
import type { ResolvedBookingItem, ResolvedLessonItem } from '@/services/interfaces/bookingService';
import type { LearningMaterial, LearningMaterialType } from '@/types/domain';

type TutorMessagesTab = 'messages' | 'materials' | 'lobby';

const MATERIAL_TYPE_OPTIONS: SelectOption[] = [
  { value: 'WORKSHEET', label: 'Worksheet' },
  { value: 'PAST_PAPER', label: 'Past Paper' },
  { value: 'ASSIGNMENT', label: 'Assignment' },
  { value: 'LINK', label: 'Study Link' },
];

const MATERIAL_TYPE_LABELS: Record<LearningMaterialType, string> = {
  WORKSHEET: 'Worksheet',
  PAST_PAPER: 'Past Paper',
  ASSIGNMENT: 'Assignment',
  LINK: 'Study Link',
};

function parseTabParam(raw: string | null): TutorMessagesTab {
  if (raw === 'materials' || raw === 'lobby') {
    return raw;
  }
  return 'messages';
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function TutorMessagesPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = parseTabParam(searchParams.get('tab'));

  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  // Share Material Modal
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [materialBookingId, setMaterialBookingId] = useState('');
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialType, setMaterialType] = useState<LearningMaterialType>('WORKSHEET');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialResourceLabel, setMaterialResourceLabel] = useState('');
  const [materialDueDate, setMaterialDueDate] = useState('');
  const [materialError, setMaterialError] = useState<string | null>(null);
  const [savingMaterial, setSavingMaterial] = useState(false);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);

  // Online Lobby Link Modal & Copy Feedback
  const [linkTarget, setLinkTarget] = useState<ResolvedLessonItem | null>(null);
  const [meetingUrlDraft, setMeetingUrlDraft] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [savingLink, setSavingLink] = useState(false);
  const [copiedLessonId, setCopiedLessonId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const loadTutorWorkspace = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [bookingList, materialList, taxMaps] = await Promise.all([
        bookingService.getBookingsForTutor(user.id),
        materialsService.getMaterialsForTutor(user.id),
        loadTaxonomyMaps(),
      ]);
      setBookings(bookingList);
      setMaterials(materialList);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTutorWorkspace();
  }, [loadTutorWorkspace, dataVersion]);

  function setTab(nextTab: TutorMessagesTab) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  const activeBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.booking.status === 'ACCEPTED' || b.booking.status === 'ACTIVE',
      ),
    [bookings],
  );

  const bookingMap = useMemo(
    () => new Map(bookings.map((b) => [b.booking.id, b])),
    [bookings],
  );

  const activeBookingOptions = useMemo<SelectOption[]>(
    () =>
      activeBookings.map((item) => {
        const subjectName =
          taxonomy.subjectMap.get(item.booking.subjectId)?.name ?? item.booking.subjectId;
        return {
          value: item.booking.id,
          label: `${item.student.fullName} — ${subjectName} (Parent: ${item.parentName})`,
        };
      }),
    [activeBookings, taxonomy.subjectMap],
  );

  const upcomingOnlineLessons = useMemo<ResolvedLessonItem[]>(() => {
    const rows: ResolvedLessonItem[] = [];
    for (const item of bookings) {
      if (item.booking.deliveryMode !== 'ONLINE') continue;
      for (const l of item.lessons) {
        if (l.lesson.status === 'SCHEDULED') {
          rows.push({
            lesson: l.lesson,
            attendance: l.attendance,
            booking: item.booking,
            studentName: item.student.fullName,
            parentName: item.parentName,
            tutorName: item.tutor.fullName,
          });
        }
      }
    }
    return rows.sort((a, b) => a.lesson.scheduledStart.localeCompare(b.lesson.scheduledStart));
  }, [bookings]);

  const pendingOnlineRequests = useMemo(
    () =>
      bookings.filter(
        (b) => b.booking.deliveryMode === 'ONLINE' && b.booking.status === 'REQUESTED',
      ),
    [bookings],
  );

  function openShareModal() {
    setMaterialBookingId(activeBookings[0]?.booking.id ?? '');
    setMaterialTitle('');
    setMaterialType('WORKSHEET');
    setMaterialDescription('');
    setMaterialResourceLabel('');
    setMaterialDueDate('');
    setMaterialError(null);
    setShareModalOpen(true);
  }

  async function handleCreateMaterial(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setMaterialError(null);
    setSavingMaterial(true);
    try {
      await materialsService.createMaterial(user.id, {
        bookingId: materialBookingId,
        title: materialTitle,
        type: materialType,
        description: materialDescription,
        resourceLabel: materialResourceLabel,
        dueDate: materialDueDate || undefined,
      });
      setShareModalOpen(false);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Shared "${materialTitle.trim()}" with the student and supervising parent.`,
      });
    } catch (err) {
      setMaterialError(err instanceof Error ? err.message : 'Unable to share study material.');
    } finally {
      setSavingMaterial(false);
    }
  }

  async function handleDeleteMaterial(materialId: string) {
    if (!user) return;
    setDeletingMaterialId(materialId);
    setBanner(null);
    try {
      await materialsService.deleteMaterial(materialId, user.id);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Learning material removed from shared student workspace.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Could not delete material.',
      });
    } finally {
      setDeletingMaterialId(null);
    }
  }

  function openAttachLinkModal(item: ResolvedLessonItem) {
    setLinkTarget(item);
    setMeetingUrlDraft(item.lesson.meetingUrl ?? '');
    setLinkError(null);
  }

  async function handleSaveMeetingLink(e: FormEvent) {
    e.preventDefault();
    if (!user || !linkTarget) return;
    setLinkError(null);
    setSavingLink(true);
    try {
      await videoRoomProvider.attachMeetingLink(linkTarget.lesson.id, user.id, meetingUrlDraft);
      setLinkTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: 'Online classroom link updated via PO-05 adapter.',
      });
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Invalid meeting URL.');
    } finally {
      setSavingLink(false);
    }
  }

  async function handleCopyLink(lessonId: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLessonId(lessonId);
      setTimeout(() => {
        setCopiedLessonId((prev) => (prev === lessonId ? null : prev));
      }, 2000);
    } catch {
      setBanner({
        variant: 'danger',
        text: 'Clipboard access unavailable in this browser context. You can copy the URL directly from the card.',
      });
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: TutorMessagesTab; label: string; badge?: number }> = [
    { key: 'messages', label: 'Parent & Supervised Student Messages' },
    { key: 'materials', label: 'Shared Learning Materials', badge: materials.length },
    { key: 'lobby', label: 'Online Lesson Lobby', badge: upcomingOnlineLessons.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Messages, Shared Materials &amp; Online Lobby
            </h2>
            <Badge variant="tutor" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Parent-CC Safeguarded
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">
            Communicate inside parent-visible threads, share worksheets and past papers, and manage
            Zoom / Google Meet / Jitsi classroom rooms.
          </p>
        </div>
      </div>

      {banner && (
        <Alert
          variant={banner.variant}
          action={
            <Button variant="ghost" size="sm" onClick={() => setBanner(null)}>
              Dismiss
            </Button>
          }
        >
          {banner.text}
        </Alert>
      )}

      {/* 3 Clean Tabs */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Tutor communication and classroom sections"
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

      {/* TAB 1: Parent & Supervised Student Messages */}
      {activeTab === 'messages' && <SupervisedMessagingPanel />}

      {/* TAB 2: Shared Learning Materials */}
      {activeTab === 'materials' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-text-primary">
                Shared Learning Materials &amp; Assignments
              </h3>
              <p className="text-xs sm:text-sm text-text-secondary">
                Materials shared here sync immediately to the student&apos;s workspace and notify the
                supervising parent.
              </p>
            </div>
            <Button
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={activeBookings.length === 0}
              onClick={openShareModal}
              className="shrink-0"
            >
              Share Study Material
            </Button>
          </div>

          {loading ? (
            <div className="space-y-4">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : materials.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No learning materials shared yet"
              description="Share worksheets, past papers, or practice assignments for your active students."
              action={
                activeBookings.length > 0 ? (
                  <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openShareModal}>
                    Share Study Material
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3.5">
              {materials.map((mat) => {
                const bookingItem = bookingMap.get(mat.bookingId);
                const subjectName = bookingItem
                  ? taxonomy.subjectMap.get(bookingItem.booking.subjectId)?.name ??
                    bookingItem.booking.subjectId
                  : 'Subject';
                const studentName = bookingItem?.student.fullName ?? 'Student';

                return (
                  <Card key={mat.id}>
                    <CardContent className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-display text-base font-bold text-text-primary">
                              {mat.title}
                            </h4>
                            <Badge variant="brand">
                              {MATERIAL_TYPE_LABELS[mat.type]}
                            </Badge>
                            {mat.completedByStudent ? (
                              <Badge
                                variant="verified"
                                icon={<CheckCircle2 className="h-3 w-3" />}
                              >
                                Completed by Student
                              </Badge>
                            ) : (
                              <Badge variant="pending">Assigned</Badge>
                            )}
                          </div>

                          <p className="text-xs text-text-secondary">
                            For <strong className="text-text-primary">{studentName}</strong> •{' '}
                            {subjectName} • Shared {formatEatDateTime(mat.createdAt)}
                          </p>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={deletingMaterialId === mat.id}
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          className="border-red-200 text-status-danger hover:bg-red-50 shrink-0"
                          onClick={() => handleDeleteMaterial(mat.id)}
                        >
                          Delete
                        </Button>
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

      {/* TAB 3: Online Lesson Lobby (PO-05) */}
      {activeTab === 'lobby' && (
        <div className="space-y-5">
          {/* Integrated Whiteboard Post-MVP Banner */}
          <Alert
            variant="info"
            icon={<Sparkles className="h-5 w-5" />}
            title="Integrated Whiteboard Classroom (Post-MVP)"
          >
            Active PO-05 adapter mode: <code>{videoRoomProvider.mode}</code>. Tutors attach
            verified <strong>Zoom</strong>, <strong>Google Meet</strong>, or{' '}
            <strong>Jitsi Meet</strong> room URLs now; an embedded WebRTC whiteboard classroom is
            ready to plug into <code>IVideoRoomProvider</code> post-MVP.
          </Alert>

          {pendingOnlineRequests.length > 0 && (
            <Alert
              variant="warning"
              title={`${pendingOnlineRequests.length} Pending Online Booking Request${pendingOnlineRequests.length === 1 ? '' : 's'}`}
              action={
                <Link to="/tutor/requests">
                  <Button variant="outline" size="sm">
                    Review Requests
                  </Button>
                </Link>
              }
            >
              Accept incoming online booking requests and schedule a session on{' '}
              <strong>My Schedule</strong> to generate and share your Zoom / Google Meet link here.
            </Alert>
          )}

          {/* Upcoming Online Sessions */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Upcoming Online Classroom Sessions</CardTitle>
                <CardDescription>
                  One-click Copy Link &amp; Join actions for scheduled online lessons (PO-05)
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
                        No upcoming ONLINE lessons scheduled yet
                      </p>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        Once you have an accepted ONLINE engagement and schedule a session, attach
                        your Zoom, Google Meet, or Jitsi URL here or on My Schedule.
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
                      <span>Create Google Meet Room</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://zoom.us/start/videomeeting"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <span>Launch Zoom Meeting</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://meet.jit.si/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <span>Open Jitsi Meet</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                upcomingOnlineLessons.map((item) => {
                  const subjectName =
                    taxonomy.subjectMap.get(item.booking.subjectId)?.name ??
                    item.booking.subjectId;
                  const copied = copiedLessonId === item.lesson.id;

                  return (
                    <div
                      key={item.lesson.id}
                      className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                              Online Room
                            </Badge>
                          </div>
                          <p className="text-xs text-text-secondary">
                            Student:{' '}
                            <strong className="text-text-primary">{item.studentName}</strong> •{' '}
                            {subjectName} (Parent: {item.parentName})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {item.lesson.meetingUrl && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={
                                  copied ? (
                                    <Check className="h-3.5 w-3.5 text-status-verified" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )
                                }
                                onClick={() =>
                                  handleCopyLink(item.lesson.id, item.lesson.meetingUrl!)
                                }
                              >
                                {copied ? 'Copied!' : 'Copy Link'}
                              </Button>
                              <a
                                href={item.lesson.meetingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-medium text-white hover:bg-brand-600 transition-colors"
                              >
                                <span>Join Room</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openAttachLinkModal(item)}
                          >
                            {item.lesson.meetingUrl ? 'Update URL' : 'Attach Meeting Link'}
                          </Button>
                        </div>
                      </div>

                      {item.lesson.meetingUrl && (
                        <p className="text-xs text-brand-700 break-all font-medium">
                          {item.lesson.meetingUrl}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Pre-Lesson Audio & Bandwidth Checklist */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                  <Wifi className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle>Pre-Lesson Audio &amp; Low-Bandwidth Checklist</CardTitle>
                  <CardDescription>
                    Recommended Ethiopia connectivity prep for smooth Zoom / Meet / Jitsi sessions
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-xs sm:text-sm text-text-primary">
                <li className="flex items-start gap-2.5">
                  <ClipboardList className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" />
                  <span>
                    Test microphone clarity and mute background noise 5 minutes before EAT start
                    time.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ClipboardList className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" />
                  <span>
                    Switch video to audio + screen-share if mobile data bandwidth dips below 1 Mbps.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ClipboardList className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" />
                  <span>
                    Keep shared PDF worksheets open locally so students don&apos;t rely solely on
                    high-bitrate screen streams.
                  </span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Share Study Material Modal */}
      <Modal
        isOpen={shareModalOpen}
        onClose={() => {
          if (!savingMaterial) setShareModalOpen(false);
        }}
        size="md"
        title="Share Learning Material"
        description="Publish a worksheet, past paper, assignment, or study link directly to the student workspace."
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingMaterial}
              onClick={() => setShareModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="share-material-form" isLoading={savingMaterial}>
              Share with Student
            </Button>
          </>
        }
      >
        <form id="share-material-form" onSubmit={handleCreateMaterial} className="space-y-4">
          {materialError && <Alert variant="danger">{materialError}</Alert>}

          <Select
            label="Select Active Booking"
            value={materialBookingId}
            onChange={(e) => setMaterialBookingId(e.target.value)}
            options={activeBookingOptions}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Material Title"
              placeholder="e.g., IGCSE Waves Practice Set"
              value={materialTitle}
              onChange={(e) => setMaterialTitle(e.target.value)}
              required
            />
            <Select
              label="Material Type"
              value={materialType}
              onChange={(e) => setMaterialType(e.target.value as LearningMaterialType)}
              options={MATERIAL_TYPE_OPTIONS}
              required
            />
          </div>

          <Textarea
            label="Instructions / Tutor Note"
            placeholder="Explain which questions to attempt and how to prepare for the next lesson..."
            value={materialDescription}
            onChange={(e) => setMaterialDescription(e.target.value)}
            rows={3}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="File Name or Resource URL"
              placeholder="e.g., Waves_Set_2.pdf or https://..."
              value={materialResourceLabel}
              onChange={(e) => setMaterialResourceLabel(e.target.value)}
              required
            />
            <Input
              label="Due Date (Optional)"
              type="date"
              value={materialDueDate}
              onChange={(e) => setMaterialDueDate(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Attach / Update Meeting Link Modal */}
      <Modal
        isOpen={Boolean(linkTarget)}
        onClose={() => {
          if (!savingLink) setLinkTarget(null);
        }}
        size="sm"
        title="Attach Online Classroom URL (PO-05)"
        description={
          linkTarget
            ? `${linkTarget.studentName} • ${formatEatDate(linkTarget.lesson.scheduledStart)}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingLink}
              onClick={() => setLinkTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="lobby-link-form" isLoading={savingLink}>
              Save Classroom URL
            </Button>
          </>
        }
      >
        <form id="lobby-link-form" onSubmit={handleSaveMeetingLink} className="space-y-4">
          {linkError && <Alert variant="danger">{linkError}</Alert>}
          <Input
            label="Zoom / Google Meet / Jitsi URL"
            type="url"
            placeholder="https://meet.google.com/..."
            value={meetingUrlDraft}
            onChange={(e) => setMeetingUrlDraft(e.target.value)}
            required
          />
        </form>
      </Modal>
    </div>
  );
}
