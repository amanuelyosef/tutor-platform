import type { AppNotification, NotificationPreferences } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface INotificationService {
  getNotificationsForUser(userId: string): Promise<AppNotification[]>;
  getUnreadCount(userId: string): Promise<number>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(userId: string): Promise<void>;
  getPreferences(userId: string): Promise<NotificationPreferences>;
  updatePreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreferences, 'userId'>>,
  ): Promise<NotificationPreferences>;
}

/**
 * Resolves the target portal route when a user clicks a notification in the header bell or feed.
 */
export function resolveNotificationRoute(notification: AppNotification, role: UserRole): string {
  switch (notification.type) {
    case 'TUTOR_VERIFIED':
    case 'TUTOR_REJECTED':
      return role === 'TUTOR' ? '/tutor/profile' : '/admin/verifications';
    case 'TUTOR_VERIFICATION_PENDING':
      return role === 'ADMIN' ? '/admin/verifications' : '/tutor/profile';
    case 'NEW_BOOKING_REQUEST':
      if (role === 'TUTOR') return '/tutor/requests';
      if (role === 'PARENT') return '/parent/bookings';
      return '/admin/bookings';
    case 'BOOKING_ACCEPTED':
    case 'BOOKING_REJECTED':
    case 'BOOKING_CANCELLED':
    case 'BOOKING_COMPLETED':
      if (role === 'PARENT') return '/parent/bookings';
      if (role === 'TUTOR') return '/tutor/requests';
      return '/admin/bookings';
    case 'LESSON_SCHEDULED':
    case 'LESSON_COMPLETED':
    case 'LESSON_CANCELLED':
    case 'LESSON_NO_SHOW':
      if (role === 'PARENT') return '/parent/bookings';
      if (role === 'TUTOR') return '/tutor/schedule';
      if (role === 'STUDENT') return '/student/schedule';
      return '/admin/bookings';
    case 'NEW_PROGRESS_REPORT':
      if (role === 'PARENT') return '/parent/progress';
      if (role === 'STUDENT') return '/student/progress';
      return '/tutor/reports';
    case 'NEW_VERIFIED_FEEDBACK':
      if (role === 'TUTOR') return '/tutor/performance';
      if (role === 'PARENT') return '/parent/progress';
      return '/admin/ranking';
    case 'FEEDBACK_FLAGGED':
      return role === 'ADMIN' ? '/admin/ranking' : '/tutor/performance';
    case 'SAFETY_REPORT_FILED':
    case 'SAFETY_REPORT_UPDATED':
      if (role === 'ADMIN') return '/admin/safety';
      if (role === 'PARENT') return '/parent/messages?tab=notifications';
      if (role === 'TUTOR') return '/tutor/messages';
      return '/student/materials';
    case 'NEW_MESSAGE':
      if (role === 'PARENT') return '/parent/messages?tab=messages';
      if (role === 'TUTOR') return '/tutor/messages';
      if (role === 'STUDENT') return '/student/materials?tab=messages';
      return '/admin/safety';
    case 'NEW_LEARNING_MATERIAL':
      if (role === 'STUDENT') return '/student/materials?tab=materials';
      if (role === 'TUTOR') return '/tutor/messages?tab=materials';
      return '/parent/messages?tab=messages';
    case 'MANUAL_PAYMENT_CONFIRMED':
      if (role === 'PARENT') return '/parent/messages?tab=billing';
      if (role === 'TUTOR') return '/tutor/messages';
      return '/admin/safety';
    default:
      if (role === 'PARENT') return '/parent/messages?tab=notifications';
      if (role === 'TUTOR') return '/tutor/messages';
      if (role === 'STUDENT') return '/student/materials';
      return '/admin/safety';
  }
}
