import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  Eye,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime } from '@/lib/dateUtils';
import { DATA_PROVIDER } from '@/lib/firebase';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { messagingService } from '@/services';
import { subscribeToBookingMessages } from '@/services/firebase/firebaseMessagingService';
import type { MessageThreadSummary } from '@/services/interfaces/messagingService';
import type { ChatMessage } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

const ROLE_BADGE_VARIANT: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

const ROLE_LABEL: Record<UserRole, string> = {
  PARENT: 'Parent',
  TUTOR: 'Tutor',
  STUDENT: 'Student',
  ADMIN: 'Admin',
};

export interface SupervisedMessagingPanelProps {
  className?: string;
}

export function SupervisedMessagingPanel({ className }: SupervisedMessagingPanelProps) {
  const { user, dataVersion, bumpDataVersion } = useAuth();

  const [loadingThreads, setLoadingThreads] = useState(true);
  const [threads, setThreads] = useState<MessageThreadSummary[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draftBody, setDraftBody] = useState('');
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const messagesScrollRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    if (!user) return;
    setLoadingThreads(true);
    try {
      const [list, taxMaps] = await Promise.all([
        messagingService.getThreadsForUser(user.id, user.role),
        loadTaxonomyMaps(),
      ]);
      setThreads(list);
      setTaxonomy(taxMaps);

      setSelectedBookingId((prev) => {
        if (prev && list.some((t) => t.bookingId === prev)) {
          return prev;
        }
        return list[0]?.bookingId ?? null;
      });

      if (user.role === 'STUDENT' && list.length > 0) {
        setMobileShowChat(true);
      }
    } finally {
      setLoadingThreads(false);
    }
  }, [user]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads, dataVersion]);

  const loadMessages = useCallback(async () => {
    if (!user || !selectedBookingId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    setErrorText(null);
    try {
      const items = await messagingService.getMessagesByBooking(
        selectedBookingId,
        user.id,
        user.role,
      );
      setMessages(items);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to load conversation.');
    } finally {
      setLoadingMessages(false);
    }
  }, [user, selectedBookingId]);

  useEffect(() => {
    loadMessages();
    if (DATA_PROVIDER === 'firebase' && user && selectedBookingId) {
      return subscribeToBookingMessages(selectedBookingId, user.id, user.role, setMessages);
    }
    return undefined;
  }, [loadMessages, dataVersion, user, selectedBookingId]);

  useEffect(() => {
    const container = messagesScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, selectedBookingId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.bookingId === selectedBookingId) ?? null,
    [threads, selectedBookingId],
  );

  async function submitCurrentMessage() {
    if (!user || !selectedBookingId || sending) return;
    const trimmed = draftBody.trim();
    if (!trimmed) {
      setErrorText('Please type a message before sending.');
      return;
    }

    setSending(true);
    setErrorText(null);
    try {
      await messagingService.sendMessage(selectedBookingId, user.id, user.role, trimmed);
      setDraftBody('');
      bumpDataVersion();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitCurrentMessage();
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitCurrentMessage();
    }
  }

  if (!user) return null;

  if (loadingThreads) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="space-y-4">
        {user.role === 'STUDENT' && (
          <Alert variant="info" icon={<ShieldCheck className="h-5 w-5" />}>
            <span className="font-semibold">Parent Visible (CC):</span> Your parent can see all
            messages in tutoring conversations for your safety.
          </Alert>
        )}
        <EmptyState
          icon={MessageSquare}
          title="No active booking conversations yet"
          description="To protect K–12 students from unsolicited messages, conversations open automatically once a tutoring booking is requested or accepted."
        />
      </div>
    );
  }

  const activeSubjectName = activeThread
    ? taxonomy.subjectMap.get(activeThread.subjectId)?.name ?? activeThread.subjectId
    : '';

  return (
    <div
      className={cn(
        'rounded-2xl border border-border-subtle bg-surface-card shadow-xs overflow-hidden flex flex-col md:flex-row min-h-[520px]',
        className,
      )}
    >
      {/* Left Pane: Thread List */}
      <aside
        aria-label="Booking conversation threads"
        className={cn(
          'w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-border-subtle bg-surface-canvas/50 flex flex-col',
          mobileShowChat ? 'hidden md:flex' : 'flex',
        )}
      >
        <div className="px-4 py-3.5 border-b border-border-subtle bg-surface-card">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">Booking Threads</h3>
            <Badge variant="brand">{threads.length}</Badge>
          </div>
          <p className="text-[11px] text-text-secondary mt-0.5">
            Scoped strictly to active &amp; requested bookings
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border-subtle">
          {threads.map((thread) => {
            const selected = thread.bookingId === selectedBookingId;
            const subjectName = taxonomy.subjectMap.get(thread.subjectId)?.name ?? thread.subjectId;
            const counterpartyTitle =
              user.role === 'PARENT'
                ? `${thread.tutorName} • ${thread.studentName}`
                : user.role === 'TUTOR'
                  ? `${thread.studentName} (Parent: ${thread.parentName})`
                  : `${thread.tutorName}`;

            return (
              <button
                key={thread.bookingId}
                type="button"
                onClick={() => {
                  setSelectedBookingId(thread.bookingId);
                  setMobileShowChat(true);
                }}
                className={cn(
                  'w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1.5',
                  selected
                    ? 'bg-brand-50 border-l-4 border-l-brand-700'
                    : 'hover:bg-surface-card',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-text-primary leading-snug truncate">
                    {counterpartyTitle}
                  </p>
                  <Badge
                    variant={
                      thread.bookingStatus === 'ACTIVE'
                        ? 'verified'
                        : thread.bookingStatus === 'ACCEPTED'
                          ? 'info'
                          : 'pending'
                    }
                    className="text-[10px] px-2 py-0 shrink-0"
                  >
                    {thread.bookingStatus}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-brand-700 truncate">{subjectName}</span>
                  {thread.isStudentEnabled && (
                    <Badge
                      variant="student"
                      icon={<Eye className="h-3 w-3" />}
                      className="text-[10px] px-1.5 py-0"
                    >
                      Parent CC
                    </Badge>
                  )}
                </div>

                <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                  {thread.lastMessage
                    ? `${thread.lastMessage.senderName.split(' ')[0]}: ${thread.lastMessage.body}`
                    : 'No messages yet — start the conversation.'}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Pane: Active Supervised Chat */}
      <section
        aria-label="Supervised conversation panel"
        className={cn(
          'flex-1 min-w-0 flex flex-col bg-surface-card',
          mobileShowChat ? 'flex' : 'hidden md:flex',
        )}
      >
        {activeThread ? (
          <>
            {/* Thread Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2 bg-surface-card">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="Back to threads"
                  className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-secondary hover:bg-surface-canvas cursor-pointer shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-display text-sm sm:text-base font-bold text-text-primary truncate">
                      {activeSubjectName} — {activeThread.studentName}
                    </h4>
                    <Badge variant="neutral" className="text-[10px]">
                      {activeThread.bookingStatus}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary truncate mt-0.5">
                    Tutor: <strong className="text-text-primary">{activeThread.tutorName}</strong> •
                    Supervising Parent:{' '}
                    <strong className="text-text-primary">{activeThread.parentName}</strong>
                  </p>
                </div>
              </div>

              <Badge
                variant="verified"
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                className="shrink-0"
              >
                {activeThread.isStudentEnabled ? 'Parent Visible (CC)' : 'Parent-Tutor Thread'}
              </Badge>
            </div>

            {/* Persistent Non-Dismissible Child-Safety Banner (Guideline Sec 6) */}
            <div className="px-4 sm:px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-status-verified shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 leading-relaxed">
                {user.role === 'STUDENT' ? (
                  <p>
                    <strong>Parent Visible (CC):</strong> Your parent can see all messages in this
                    conversation for your safety.
                  </p>
                ) : (
                  <p>
                    <strong>Parent Oversight Active (CC):</strong> For K–12 child safeguarding,
                    supervising parents have full visibility into all tutoring conversations.
                    {!activeThread.isStudentEnabled &&
                      ' (This student profile uses parent-managed coordination only.)'}
                  </p>
                )}
              </div>
            </div>

            {/* Messages Feed */}
            <div
              ref={messagesScrollRef}
              className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-surface-canvas/40 max-h-[420px]"
            >
              {loadingMessages ? (
                <div className="space-y-3">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : messages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-subtle bg-surface-card p-6 text-center text-xs text-text-secondary">
                  No messages in this booking thread yet. Send a message below to coordinate
                  lessons, study goals, or materials.
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelf = msg.senderUserId === user.id;
                  return (
                    <div
                      key={msg.id}
                      className={cn('flex flex-col', isSelf ? 'items-end' : 'items-start')}
                    >
                      <div
                        className={cn(
                          'max-w-[88%] sm:max-w-[78%] rounded-2xl border px-3.5 py-2.5 shadow-2xs space-y-1',
                          isSelf
                            ? 'bg-brand-700 text-white border-brand-700 rounded-br-sm'
                            : 'bg-surface-card text-text-primary border-border-subtle rounded-bl-sm',
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'text-xs font-bold',
                              isSelf ? 'text-white' : 'text-text-primary',
                            )}
                          >
                            {msg.senderName}
                          </span>
                          <Badge
                            variant={ROLE_BADGE_VARIANT[msg.senderRole]}
                            className={cn(
                              'text-[10px] px-1.5 py-0 leading-4',
                              isSelf && 'bg-white/20 text-white border-white/30',
                            )}
                          >
                            {ROLE_LABEL[msg.senderRole]}
                          </Badge>
                        </div>

                        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                          {msg.body}
                        </p>

                        <p
                          className={cn(
                            'text-[10px]',
                            isSelf ? 'text-white/75 text-right' : 'text-text-secondary',
                          )}
                        >
                          {formatEatDateTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleFormSubmit}
              className="border-t border-border-subtle bg-surface-card p-3 sm:p-4 space-y-2.5"
            >
              {errorText && <Alert variant="danger">{errorText}</Alert>}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                <textarea
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={2}
                  maxLength={1500}
                  aria-label="Write a supervised message"
                  placeholder={
                    user.role === 'STUDENT'
                      ? 'Message your tutor (visible to your parent)...'
                      : 'Write a message in this parent-supervised thread...'
                  }
                  className="flex-1 min-w-0 rounded-xl border border-border-subtle bg-surface-canvas px-3.5 py-2.5 text-sm text-text-primary placeholder:text-slate-400 focus:outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20 resize-none"
                />
                <Button
                  type="submit"
                  isLoading={sending}
                  leftIcon={<Send className="h-4 w-4" />}
                  className="shrink-0 sm:h-[62px] sm:px-5"
                >
                  Send
                </Button>
              </div>
              <p className="text-[11px] text-text-secondary">
                Press Enter to send • Shift+Enter for a new line • Logged for K–12 safeguarding
              </p>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-sm text-text-secondary">
            Select a booking conversation from the left to view messages.
          </div>
        )}
      </section>
    </div>
  );
}
