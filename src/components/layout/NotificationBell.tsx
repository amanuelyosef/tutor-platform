import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { DATA_PROVIDER } from '@/lib/firebase';
import { notificationService } from '@/services';
import { subscribeToUserNotifications } from '@/services/firebase/firebaseNotificationService';
import { resolveNotificationRoute } from '@/services/interfaces/notificationService';
import type { AppNotification } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ts));
}

function getAllNotificationsPath(role: UserRole): string {
  switch (role) {
    case 'PARENT':
      return '/parent/messages?tab=notifications';
    case 'TUTOR':
      return '/tutor/messages';
    case 'STUDENT':
      return '/student/materials';
    case 'ADMIN':
      return '/admin/safety';
  }
}

export function NotificationBell() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    const items = await notificationService.getNotificationsForUser(user.id);
    setNotifications(items);
  }, [user]);

  useEffect(() => {
    if (DATA_PROVIDER === 'firebase' && user) {
      return subscribeToUserNotifications(user.id, setNotifications);
    }
    loadNotifications();
    return undefined;
  }, [loadNotifications, dataVersion, user]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!user) {
    return null;
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const recentItems = notifications.slice(0, 8);
  const footerLink = getAllNotificationsPath(user.role);

  async function handleNotificationClick(notification: AppNotification) {
    if (!user) return;
    if (!notification.isRead) {
      await notificationService.markAsRead(notification.id);
      bumpDataVersion();
    }
    setOpen(false);
    navigate(resolveNotificationRoute(notification, user.role));
  }

  async function handleMarkAllRead() {
    if (!user || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await notificationService.markAllAsRead(user.id);
      bumpDataVersion();
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-card text-text-secondary hover:bg-surface-canvas hover:text-text-primary transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-status-danger px-1 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 top-12 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border-subtle bg-surface-card shadow-xl z-40 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border-subtle bg-surface-canvas/70">
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-sm font-bold text-text-primary">Notifications</p>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-status-danger">
                  {unreadCount} new
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0 || markingAll}
              onClick={handleMarkAllRead}
              className={cn(
                'inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer',
                unreadCount === 0
                  ? 'text-slate-400 cursor-not-allowed'
                  : 'text-brand-700 hover:text-brand-900',
              )}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          </div>

          {/* Notification List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
            {recentItems.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-text-secondary">
                  You&apos;re all caught up! New booking, lesson, and safety alerts appear here.
                </p>
              </div>
            ) : (
              recentItems.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => handleNotificationClick(notif)}
                  className={cn(
                    'w-full text-left px-4 py-3 transition-colors flex items-start gap-2.5 cursor-pointer',
                    notif.isRead
                      ? 'bg-surface-card hover:bg-surface-canvas/70'
                      : 'bg-brand-50/70 hover:bg-brand-100/50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-1.5 h-2 w-2 rounded-full shrink-0',
                      notif.isRead ? 'bg-slate-300' : 'bg-brand-700',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          'text-xs leading-snug',
                          notif.isRead
                            ? 'font-medium text-text-primary'
                            : 'font-bold text-brand-900',
                        )}
                      >
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-text-secondary whitespace-nowrap shrink-0 mt-0.5">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5 line-clamp-2 leading-relaxed">
                      {notif.body}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-border-subtle bg-surface-canvas/60 px-4 py-2.5">
            <Link
              to={footerLink}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between text-xs font-semibold text-brand-700 hover:text-brand-900"
            >
              <span>
                {user.role === 'PARENT'
                  ? 'Open Notification Center & Preferences'
                  : user.role === 'ADMIN'
                    ? 'Open Safeguarding & Governance'
                    : 'Open Messages & Updates'}
              </span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
