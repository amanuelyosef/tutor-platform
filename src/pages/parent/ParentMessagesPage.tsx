import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Banknote,
  Bell,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Plus,
  Receipt,
  ShieldCheck,
  Smartphone,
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
import { Toggle } from '@/components/ui/Toggle';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime } from '@/lib/dateUtils';
import { loadTaxonomyMaps, type TaxonomyMaps } from '@/lib/taxonomyLookup';
import { bookingService, notificationService, paymentProvider } from '@/services';
import type { ResolvedBookingItem } from '@/services/interfaces/bookingService';
import { resolveNotificationRoute } from '@/services/interfaces/notificationService';
import type {
  AppNotification,
  ManualPaymentRecord,
  NotificationPreferences,
} from '@/types/domain';

type ParentMessagesTab = 'messages' | 'notifications' | 'billing';
type NotificationFilter = 'ALL' | 'UNREAD';

function parseTabParam(raw: string | null): ParentMessagesTab {
  if (raw === 'notifications' || raw === 'billing') {
    return raw;
  }
  return 'messages';
}

export function ParentMessagesPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = parseTabParam(searchParams.get('tab'));

  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifFilter, setNotifFilter] = useState<NotificationFilter>('ALL');
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [bookings, setBookings] = useState<ResolvedBookingItem[]>([]);
  const [payments, setPayments] = useState<ManualPaymentRecord[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyMaps>({
    curriculumMap: new Map(),
    gradeMap: new Map(),
    subjectMap: new Map(),
  });

  // Manual Payment Modal State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [lessonsCovered, setLessonsCovered] = useState('2');
  const [amountEtb, setAmountEtb] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const loadParentData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [notifList, userPrefs, bookingList, paymentList, taxMaps] = await Promise.all([
        notificationService.getNotificationsForUser(user.id),
        notificationService.getPreferences(user.id),
        bookingService.getBookingsForParent(user.id),
        paymentProvider.getPaymentsForParent(user.id),
        loadTaxonomyMaps(),
      ]);
      setNotifications(notifList);
      setPrefs(userPrefs);
      setBookings(bookingList);
      setPayments(paymentList);
      setTaxonomy(taxMaps);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadParentData();
  }, [loadParentData, dataVersion]);

  function setTab(nextTab: ParentMessagesTab) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'UNREAD') {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, notifFilter]);

  const billableBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.booking.status === 'ACTIVE' ||
          b.booking.status === 'ACCEPTED' ||
          b.booking.status === 'COMPLETED',
      ),
    [bookings],
  );

  const billingSummary = useMemo(() => {
    const totalAccruedEtb = billableBookings.reduce(
      (sum, item) => sum + item.booking.completedLessonsCount * item.booking.agreedRateEtb,
      0,
    );
    const totalSettledEtb = payments.reduce((sum, p) => sum + p.amountEtb, 0);
    const totalCompletedLessons = billableBookings.reduce(
      (sum, item) => sum + item.booking.completedLessonsCount,
      0,
    );
    return {
      totalAccruedEtb,
      totalSettledEtb,
      outstandingEtb: Math.max(0, totalAccruedEtb - totalSettledEtb),
      totalCompletedLessons,
    };
  }, [billableBookings, payments]);

  const bookingMap = useMemo(
    () => new Map(bookings.map((b) => [b.booking.id, b])),
    [bookings],
  );

  const bookingOptions = useMemo<SelectOption[]>(
    () =>
      billableBookings.map((item) => {
        const subjectName =
          taxonomy.subjectMap.get(item.booking.subjectId)?.name ?? item.booking.subjectId;
        return {
          value: item.booking.id,
          label: `${item.student.fullName} — ${subjectName} with ${item.tutor.fullName} (${item.booking.agreedRateEtb} ETB/hr)`,
        };
      }),
    [billableBookings, taxonomy.subjectMap],
  );

  async function handlePreferenceChange(
    key: 'email' | 'sms',
    checked: boolean,
  ) {
    if (!user) return;
    setSavingPrefs(true);
    setBanner(null);
    try {
      const updated = await notificationService.updatePreferences(user.id, {
        [key]: checked,
      });
      setPrefs(updated);
      setBanner({
        variant: 'success',
        text:
          key === 'sms'
            ? `Ethiopian SMS Gateway Alerts (+251) ${checked ? 'enabled' : 'disabled'}. SMS delivery activates in Backend Phase.`
            : `Email notification alerts ${checked ? 'enabled' : 'disabled'}.`,
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleMarkRead(notificationId: string) {
    await notificationService.markAsRead(notificationId);
    bumpDataVersion();
  }

  async function handleMarkAllRead() {
    if (!user) return;
    await notificationService.markAllAsRead(user.id);
    bumpDataVersion();
  }

  async function handleOpenNotification(notif: AppNotification) {
    if (!user) return;
    if (!notif.isRead) {
      await notificationService.markAsRead(notif.id);
      bumpDataVersion();
    }
    navigate(resolveNotificationRoute(notif, user.role));
  }

  function openLogPaymentModal() {
    const first = billableBookings[0] ?? null;
    const defaultLessons = first ? Math.max(1, first.booking.completedLessonsCount || 1) : 1;
    setSelectedBookingId(first?.booking.id ?? '');
    setLessonsCovered(String(defaultLessons));
    setAmountEtb(first ? String(defaultLessons * first.booking.agreedRateEtb) : '');
    setReferenceNote('');
    setPaymentError(null);
    setPaymentModalOpen(true);
  }

  function handleBookingChange(nextId: string) {
    setSelectedBookingId(nextId);
    const found = bookingMap.get(nextId);
    const count = Math.max(1, Number.parseInt(lessonsCovered, 10) || 1);
    if (found) {
      setAmountEtb(String(count * found.booking.agreedRateEtb));
    }
  }

  function handleLessonsChange(nextCountStr: string) {
    setLessonsCovered(nextCountStr);
    const found = bookingMap.get(selectedBookingId);
    const parsed = Number.parseInt(nextCountStr, 10);
    if (found && Number.isFinite(parsed) && parsed > 0) {
      setAmountEtb(String(parsed * found.booking.agreedRateEtb));
    }
  }

  async function handleSubmitManualPayment(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setPaymentError(null);
    setSavingPayment(true);
    try {
      const parsedAmount = Number.parseFloat(amountEtb);
      const parsedLessons = Number.parseInt(lessonsCovered, 10);
      await paymentProvider.recordManualConfirmation(
        user.id,
        selectedBookingId,
        parsedAmount,
        parsedLessons,
        referenceNote,
      );
      setPaymentModalOpen(false);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Logged offline payment of ${parsedAmount.toLocaleString()} ETB (${parsedLessons} lessons). Tutor notified and governance audit entry recorded.`,
      });
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to record manual payment.');
    } finally {
      setSavingPayment(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: ParentMessagesTab; label: string; badge?: number }> = [
    { key: 'messages', label: 'Messages (Parent Oversight CC)' },
    { key: 'notifications', label: 'Notifications & Preferences', badge: unreadCount },
    { key: 'billing', label: 'Billing & Offline Settlement' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Messages, Notifications &amp; Billing
            </h2>
            <Badge variant="parent" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Parent CC Oversight
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">
            Supervise tutor–student conversations, configure In-App / Email / +251 SMS preferences,
            and record manual ETB settlements.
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
        aria-label="Parent communication and billing sections"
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
                    selected ? 'bg-white/20 text-white' : 'bg-status-danger text-white',
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Messages (Parent Oversight CC) */}
      {activeTab === 'messages' && <SupervisedMessagingPanel />}

      {/* TAB 2: Notifications & Channel Preferences */}
      {activeTab === 'notifications' && (
        <div className="space-y-6">
          {loading ? (
            <SkeletonCard />
          ) : (
            <>
              {/* Channel Preferences Card */}
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Notification Delivery Channels (SRS Sec 3.9)</CardTitle>
                    <CardDescription>
                      Choose how you receive booking confirmations, progress reports, and child-safety
                      alerts.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4">
                    <Toggle
                      checked={prefs?.inApp ?? true}
                      onChange={() => {}}
                      disabled
                      label="In-App Notifications (Always Active)"
                      description="Instant header bell alerts and unread history inside the BrightPath parent portal."
                    />
                  </div>

                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4">
                    <Toggle
                      checked={prefs?.email ?? true}
                      disabled={savingPrefs}
                      onChange={(checked) => handlePreferenceChange('email', checked)}
                      label="Email Alerts"
                      description={`Send lesson summaries, booking confirmations, and progress report notices to ${user.email}.`}
                    />
                  </div>

                  <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info" icon={<Smartphone className="h-3 w-3" />}>
                        Ethiopia +251 SMS Gateway
                      </Badge>
                      <Badge variant="pending">SMS delivery activates in Backend Phase</Badge>
                    </div>
                    <Toggle
                      checked={prefs?.sms ?? false}
                      disabled={savingPrefs}
                      onChange={(checked) => handlePreferenceChange('sms', checked)}
                      label="Ethiopian SMS Gateway Alerts (+251)"
                      description={`Queue critical booking and attendance alerts to ${user.phone}. SMS delivery activates in Backend Phase.`}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Notification Feed */}
              <Card>
                <CardHeader className="flex-col sm:flex-row sm:items-center">
                  <div>
                    <CardTitle>Notification History</CardTitle>
                    <CardDescription>
                      {unreadCount} unread alert{unreadCount === 1 ? '' : 's'} across bookings,
                      lessons, and progress reports
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-border-subtle bg-surface-canvas p-0.5">
                      <button
                        type="button"
                        onClick={() => setNotifFilter('ALL')}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors',
                          notifFilter === 'ALL'
                            ? 'bg-brand-700 text-white'
                            : 'text-text-secondary hover:text-text-primary',
                        )}
                      >
                        All ({notifications.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotifFilter('UNREAD')}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors',
                          notifFilter === 'UNREAD'
                            ? 'bg-brand-700 text-white'
                            : 'text-text-secondary hover:text-text-primary',
                        )}
                      >
                        Unread Only ({unreadCount})
                      </button>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={unreadCount === 0}
                      leftIcon={<CheckCheck className="h-4 w-4" />}
                      onClick={handleMarkAllRead}
                    >
                      Mark all read
                    </Button>
                  </div>
                </CardHeader>

                <CardContent>
                  {filteredNotifications.length === 0 ? (
                    <EmptyState
                      icon={Bell}
                      title={
                        notifFilter === 'UNREAD'
                          ? 'No unread notifications'
                          : 'No notifications recorded yet'
                      }
                      description="Alerts appear automatically when tutors accept requests, schedule lessons, or publish progress reports."
                    />
                  ) : (
                    <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl overflow-hidden">
                      {filteredNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={cn(
                            'p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                            notif.isRead ? 'bg-surface-card' : 'bg-brand-50/70',
                          )}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={cn(
                                'mt-1.5 h-2.5 w-2.5 rounded-full shrink-0',
                                notif.isRead ? 'bg-slate-300' : 'bg-brand-700',
                              )}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p
                                  className={cn(
                                    'text-sm',
                                    notif.isRead
                                      ? 'font-medium text-text-primary'
                                      : 'font-bold text-brand-900',
                                  )}
                                >
                                  {notif.title}
                                </p>
                                <Badge variant="neutral" className="text-[10px]">
                                  {notif.channel}
                                </Badge>
                              </div>
                              <p className="text-xs text-text-secondary leading-relaxed">
                                {notif.body}
                              </p>
                              <p className="text-[11px] text-text-secondary">
                                {formatEatDateTime(notif.createdAt)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pl-5 sm:pl-0">
                            {!notif.isRead && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleMarkRead(notif.id)}
                              >
                                Mark read
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                              onClick={() => handleOpenNotification(notif)}
                            >
                              Open
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 3: Billing & Offline Settlement (PO-04) */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {loading ? (
            <SkeletonCard />
          ) : (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Completed Lessons Accrued
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary mt-1.5">
                    {billingSummary.totalAccruedEtb.toLocaleString()} ETB
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    Across {billingSummary.totalCompletedLessons} completed session(s)
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Logged Offline Settlements
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-status-verified mt-1.5">
                    {billingSummary.totalSettledEtb.toLocaleString()} ETB
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {payments.length} manual confirmation record(s)
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Unsettled Balance Estimate
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-brand-700 mt-1.5">
                    {billingSummary.outstandingEtb.toLocaleString()} ETB
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    Direct parent–tutor offline settlement (PO-04)
                  </p>
                </Card>
              </div>

              {/* Active Bookings Billing Breakdown + CTA */}
              <Card>
                <CardHeader className="flex-col sm:flex-row sm:items-center">
                  <div>
                    <CardTitle>Active &amp; Completed Engagements Billing Summary</CardTitle>
                    <CardDescription>
                      Calculated from completed lesson logs × agreed hourly ETB rate (PO-04).
                    </CardDescription>
                  </div>
                  <Button
                    leftIcon={<Plus className="h-4 w-4" />}
                    disabled={billableBookings.length === 0}
                    onClick={openLogPaymentModal}
                    className="shrink-0"
                  >
                    Log Manual / Offline Payment
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {billableBookings.length === 0 ? (
                    <EmptyState
                      icon={Banknote}
                      title="No active bookings to settle"
                      description="Once a verified tutor accepts your booking request, lesson billing totals appear here."
                    />
                  ) : (
                    billableBookings.map((item) => {
                      const subjectName =
                        taxonomy.subjectMap.get(item.booking.subjectId)?.name ??
                        item.booking.subjectId;
                      const bookingTotal =
                        item.booking.completedLessonsCount * item.booking.agreedRateEtb;
                      const settledForBooking = payments
                        .filter((p) => p.bookingId === item.booking.id)
                        .reduce((sum, p) => sum + p.amountEtb, 0);

                      return (
                        <div
                          key={item.booking.id}
                          className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-sm text-text-primary">
                                {item.student.fullName} — {subjectName}
                              </p>
                              <Badge variant="tutor">{item.tutor.fullName}</Badge>
                              <Badge
                                variant={
                                  item.booking.status === 'COMPLETED' ? 'neutral' : 'verified'
                                }
                              >
                                {item.booking.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-text-secondary">
                              {item.booking.completedLessonsCount} completed lesson(s) ×{' '}
                              {item.booking.agreedRateEtb.toLocaleString()} ETB ={' '}
                              <strong className="text-text-primary">
                                {bookingTotal.toLocaleString()} ETB
                              </strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-left sm:text-right">
                              <p className="text-xs text-text-secondary">Logged Paid</p>
                              <p className="font-display text-sm font-bold text-status-verified">
                                {settledForBooking.toLocaleString()} ETB
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Payment History */}
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Manual Payment Confirmation History</CardTitle>
                    <CardDescription>
                      Audit-logged CBE / bank transfer and cash receipts recorded via{' '}
                      <code>IPaymentProvider</code>
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  {payments.length === 0 ? (
                    <EmptyState
                      icon={Receipt}
                      title="No offline payment confirmations logged"
                      description='Click "Log Manual / Offline Payment" above to record a bank transfer or cash receipt.'
                    />
                  ) : (
                    <div className="space-y-3">
                      {payments.map((pay) => {
                        const b = bookingMap.get(pay.bookingId);
                        const subjectName = b
                          ? taxonomy.subjectMap.get(b.booking.subjectId)?.name ?? b.booking.subjectId
                          : pay.bookingId;

                        return (
                          <div
                            key={pay.id}
                            className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-base font-bold text-text-primary">
                                  {pay.amountEtb.toLocaleString()} ETB
                                </span>
                                <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                                  {pay.method}
                                </Badge>
                                <Badge variant="neutral">
                                  {pay.lessonsCovered} lesson{pay.lessonsCovered === 1 ? '' : 's'}
                                </Badge>
                              </div>
                              <p className="text-xs text-text-primary font-medium">
                                {b
                                  ? `${b.student.fullName} • ${subjectName} (${b.tutor.fullName})`
                                  : `Booking ${pay.bookingId}`}
                              </p>
                              <p className="text-xs text-text-secondary">
                                Ref: <span className="font-medium text-text-primary">{pay.referenceNote}</span> •{' '}
                                {formatEatDateTime(pay.confirmedAt)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Phase 2 Payment Gateway Adapter Preview Card */}
              <Card className="border-brand-700/20 bg-brand-50/40">
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <CreditCard className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <CardTitle>Phase 2 Payment Gateway Adapter Preview (PO-04)</CardTitle>
                      <CardDescription>
                        Active mode: <code>{paymentProvider.mode}</code>. BrightPath isolates
                        settlement behind <code>IPaymentProvider</code> for zero-rewrite gateway
                        activation.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2 text-xs font-semibold text-text-secondary opacity-75 cursor-not-allowed"
                    >
                      <span>Telebirr</span>
                      <Badge variant="pending" className="text-[10px]">
                        Phase 2 Adapter Ready
                      </Badge>
                    </button>
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2 text-xs font-semibold text-text-secondary opacity-75 cursor-not-allowed"
                    >
                      <span>Chapa</span>
                      <Badge variant="pending" className="text-[10px]">
                        Phase 2 Adapter Ready
                      </Badge>
                    </button>
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2 text-xs font-semibold text-text-secondary opacity-75 cursor-not-allowed"
                    >
                      <span>Bank Receipt Verification</span>
                      <Badge variant="neutral" className="text-[10px]">
                        Phase 2 OCR / Webhook
                      </Badge>
                    </button>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    During MVP, parents and tutors settle directly via CBE Mobile Transfer,
                    Telebirr personal transfer, or cash and log audit references above.
                  </p>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* Log Manual / Offline Payment Modal */}
      <Modal
        isOpen={paymentModalOpen}
        onClose={() => {
          if (!savingPayment) setPaymentModalOpen(false);
        }}
        size="md"
        title="Log Manual / Offline Payment (PO-04)"
        description="Record an offline CBE bank transfer, Telebirr direct transfer, or cash receipt for your tutor."
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingPayment}
              onClick={() => setPaymentModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="manual-payment-form" isLoading={savingPayment}>
              Confirm Offline Payment
            </Button>
          </>
        }
      >
        <form id="manual-payment-form" onSubmit={handleSubmitManualPayment} className="space-y-4">
          {paymentError && <Alert variant="danger">{paymentError}</Alert>}

          <Select
            label="Select Booking"
            value={selectedBookingId}
            onChange={(e) => handleBookingChange(e.target.value)}
            options={bookingOptions}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Lessons Covered"
              type="number"
              min={1}
              max={50}
              value={lessonsCovered}
              onChange={(e) => handleLessonsChange(e.target.value)}
              required
            />
            <Input
              label="Amount (ETB)"
              type="number"
              min={1}
              value={amountEtb}
              onChange={(e) => setAmountEtb(e.target.value)}
              leftAddon="ETB"
              required
            />
          </div>

          <Input
            label="Bank / Cash Reference Note"
            placeholder="e.g., CBE Mobile Transfer Ref #FT2612041 or Cash Receipt"
            value={referenceNote}
            onChange={(e) => setReferenceNote(e.target.value)}
            helperText="Shared with your tutor and stored in the platform governance audit trail."
            required
          />
        </form>
      </Modal>
    </div>
  );
}
