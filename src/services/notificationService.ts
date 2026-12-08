import { SafeStorage } from './storage';
import { Alert, Platform } from 'react-native';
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
    await SafeStorage.setItem(NOTIF_KEY, nextState ? 'true' : 'false');

    if (nextState) {
      const scheduledId = await this.scheduleDailyNativeNotification(20, 0);
      Alert.alert(
        'Lembrete Diário Ativado',
        scheduledId
          ? 'Notificação diária agendada para as 20:00! O DailyTrack vai te lembrar de registrar sua música do dia.'
          : 'Lembrete salvo para as 20:00. Em builds nativos (APK), a notificação será disparada automaticamente.'
      );
    } else {
      await this.cancelDailyNativeNotification();
      Alert.alert('Lembrete Desativado', 'Os lembretes diários foram desativados.');
    }

    return nextState;
  }
}
