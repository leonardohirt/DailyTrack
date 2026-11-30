import { SafeStorage } from './storage';
import { Alert } from 'react-native';

const NOTIF_KEY = '@dailytrack_reminder_enabled';
const NOTIF_TIME_KEY = '@dailytrack_reminder_time';

export class NotificationService {
  /**
   * Verifica se o lembrete diário está ativado
   */
  static async isReminderEnabled(): Promise<boolean> {
    const val = await SafeStorage.getItem(NOTIF_KEY);
    return val === 'true';
  }

  /**
   * Obtém o horário configurado do lembrete (padrão 20:00)
   */
  static async getReminderTime(): Promise<string> {
    const val = await SafeStorage.getItem(NOTIF_TIME_KEY);
    return val || '20:00';
  }

  /**
   * Ativa ou desativa o lembrete diário
   */
  static async toggleReminder(): Promise<boolean> {
    const current = await this.isReminderEnabled();
    const nextState = !current;
    await SafeStorage.setItem(NOTIF_KEY, nextState ? 'true' : 'false');
    
    if (nextState) {
      Alert.alert(
        'Lembrete Diário Ativado! 🔔',
        'Notificação diária configurada para as 20:00! O DailyTrack vai te lembrar de registrar a sua música do dia e manter a sua sequência (streak).'
      );
    } else {
      Alert.alert(
        'Lembrete Desativado',
        'Os lembretes diários foram desativados.'
      );
    }

    return nextState;
  }
}
