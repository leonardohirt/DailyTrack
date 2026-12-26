import { SafeStorage } from './storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const NOTIF_KEY = '@dailytrack_reminder_enabled';
const NOTIF_TIME_KEY = '@dailytrack_reminder_time';
const NOTIF_ID_KEY = '@dailytrack_reminder_id';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export class NotificationService {
  static async isReminderEnabled(): Promise<boolean> {
    const val = await SafeStorage.getItem(NOTIF_KEY);
    return val === 'true';
  }

  static async getReminderTime(): Promise<string> {
    const val = await SafeStorage.getItem(NOTIF_TIME_KEY);
    return val || '20:00';
  }

  static async setReminderTime(timeStr: string): Promise<void> {
    await SafeStorage.setItem(NOTIF_TIME_KEY, timeStr);
    const enabled = await this.isReminderEnabled();
    if (enabled) {
      const [h, m] = timeStr.split(':').map(n => parseInt(n, 10));
      await this.scheduleDailyNativeNotification(h || 20, m || 0);
    }
  }

  private static async scheduleDailyNativeNotification(hour = 20, minute = 0): Promise<string | null> {
    if (Platform.OS === 'web') return null;

    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        return null;
      }

      const oldId = await SafeStorage.getItem(NOTIF_ID_KEY);
      if (oldId) {
        await Notifications.cancelScheduledNotificationAsync(oldId).catch(() => {});
      }

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'DailyTrack',
          body: 'Qual música marcou o seu dia hoje? Registre agora para manter seu streak!',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
        },
      });

      await SafeStorage.setItem(NOTIF_ID_KEY, id);
      return id;
    } catch (e) {
      console.warn('Agendamento nativo indisponível neste ambiente:', e);
      return null;
    }
  }

  private static async cancelDailyNativeNotification(): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      const oldId = await SafeStorage.getItem(NOTIF_ID_KEY);
      if (oldId) {
        await Notifications.cancelScheduledNotificationAsync(oldId).catch(() => {});
        await SafeStorage.removeItem(NOTIF_ID_KEY);
      }
    } catch (e) {
      console.warn('Erro ao cancelar notificação:', e);
    }
  }

  static async toggleReminder(): Promise<boolean> {
    const current = await this.isReminderEnabled();
    const nextState = !current;

    if (nextState) {
      const timeStr = await this.getReminderTime();
      const [h, m] = timeStr.split(':').map(n => parseInt(n, 10));
      const scheduledId = await this.scheduleDailyNativeNotification(h || 20, m || 0);
      if (Platform.OS !== 'web' && !scheduledId) {
        await SafeStorage.setItem(NOTIF_KEY, 'false');
        return false;
      }
      await SafeStorage.setItem(NOTIF_KEY, 'true');
      return true;
    } else {
      await SafeStorage.setItem(NOTIF_KEY, 'false');
      await this.cancelDailyNativeNotification();
      return false;
    }
  }

  static async skipTodayReminderIfLogged(): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      const enabled = await this.isReminderEnabled();
      if (!enabled) return;
      await this.cancelDailyNativeNotification();
      const timeStr = await this.getReminderTime();
      const [h, m] = timeStr.split(':').map(n => parseInt(n, 10));
      await this.scheduleDailyNativeNotification(h || 20, m || 0);
    } catch {
      // ignore
    }
  }
}
