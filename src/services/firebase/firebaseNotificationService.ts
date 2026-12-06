import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { assertFirebaseDb, firebaseDb } from '@/lib/firebase';
import type { INotificationService } from '@/services/interfaces/notificationService';
import type { AppNotification, NotificationPreferences } from '@/types/domain';
import { stripUndefined, toAppNotification } from './firebaseHelpers';

function defaultPreferences(userId: string): NotificationPreferences {
  return {
    userId,
    inApp: true,
    email: true,
    sms: false,
  };
}

/**
 * Real-time `onSnapshot` listener for live header bell & feed updates in Firebase mode.
 */
export function subscribeToUserNotifications(
  userId: string,
  onUpdate: (notifications: AppNotification[]) => void,
): () => void {
  if (!firebaseDb) {
    return () => undefined;
  }

  const q = query(collection(firebaseDb, 'notifications'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => toAppNotification(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(items);
    },
    () => {
      // Ignore transient snapshot errors on sign-out
    },
  );
}

export const firebaseNotificationService: INotificationService = {
  async getNotificationsForUser(userId: string): Promise<AppNotification[]> {
    const db = assertFirebaseDb();
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', userId)),
    );
    return snap.docs
      .map((d) => toAppNotification(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getUnreadCount(userId: string): Promise<number> {
    const db = assertFirebaseDb();
    const snap = await getDocs(
      query(
        collection(db, 'notifications'),
        where('userId', '==', userId),
        where('isRead', '==', false),
      ),
    );
    return snap.size;
  },

  async markAsRead(notificationId: string): Promise<void> {
    const db = assertFirebaseDb();
    const ref = doc(db, 'notifications', notificationId);
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data().isRead === true) {
      return;
    }
    await updateDoc(ref, { isRead: true });
  },

  async markAllAsRead(userId: string): Promise<void> {
    const db = assertFirebaseDb();
    const snap = await getDocs(
      query(
        collection(db, 'notifications'),
        where('userId', '==', userId),
        where('isRead', '==', false),
      ),
    );
    if (snap.empty) return;

    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.update(d.ref, { isRead: true });
    }
    await batch.commit();
  },

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const db = assertFirebaseDb();
    const snap = await getDoc(doc(db, 'notification_preferences', userId));
    if (!snap.exists()) {
      return defaultPreferences(userId);
    }
    const d = snap.data();
    return {
      userId,
      inApp: d.inApp ?? true,
      email: d.email ?? true,
      sms: d.sms ?? false,
    };
  },

  async updatePreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreferences, 'userId'>>,
  ): Promise<NotificationPreferences> {
    const db = assertFirebaseDb();
    const current = await this.getPreferences(userId);
    const updated: NotificationPreferences = {
      userId,
      inApp: patch.inApp ?? current.inApp,
      email: patch.email ?? current.email,
      sms: patch.sms ?? current.sms,
    };

    await setDoc(doc(db, 'notification_preferences', userId), stripUndefined({ ...updated }));
    return updated;
  },
};
