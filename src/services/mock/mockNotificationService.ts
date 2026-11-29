import type { INotificationService } from '@/services/interfaces/notificationService';
import type { AppNotification, NotificationPreferences } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

function defaultPreferences(userId: string): NotificationPreferences {
  return {
    userId,
    inApp: true,
    email: true,
    sms: false,
  };
}

export const mockNotificationService: INotificationService = {
  async getNotificationsForUser(userId: string): Promise<AppNotification[]> {
    const state = loadMockState();
    return state.notifications
      .filter((n) => n.userId === userId)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((n) => ({ ...n }));
  },

  async getUnreadCount(userId: string): Promise<number> {
    const state = loadMockState();
    return state.notifications.filter((n) => n.userId === userId && !n.isRead).length;
  },

  async markAsRead(notificationId: string): Promise<void> {
    const state = loadMockState();
    const target = state.notifications.find((n) => n.id === notificationId);
    if (!target) {
      return;
    }
    if (!target.isRead) {
      target.isRead = true;
      saveMockState(state);
    }
  },

  async markAllAsRead(userId: string): Promise<void> {
    const state = loadMockState();
    let changed = false;
    for (const notif of state.notifications) {
      if (notif.userId === userId && !notif.isRead) {
        notif.isRead = true;
        changed = true;
      }
    }
    if (changed) {
      saveMockState(state);
    }
  },

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const state = loadMockState();
    const existing = state.notificationPreferences.find((p) => p.userId === userId);
    return existing ? { ...existing } : defaultPreferences(userId);
  },

  async updatePreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreferences, 'userId'>>,
  ): Promise<NotificationPreferences> {
    const state = loadMockState();
    const idx = state.notificationPreferences.findIndex((p) => p.userId === userId);
    const current = idx >= 0 ? state.notificationPreferences[idx] : defaultPreferences(userId);

    const updated: NotificationPreferences = {
      userId,
      inApp: patch.inApp ?? current.inApp,
      email: patch.email ?? current.email,
      sms: patch.sms ?? current.sms,
    };

    if (idx >= 0) {
      state.notificationPreferences[idx] = updated;
    } else {
      state.notificationPreferences.push(updated);
    }

    saveMockState(state);
    return { ...updated };
  },
};
