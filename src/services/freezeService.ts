import { SafeStorage } from './storage';
import { getLocalDateString } from '../utils/date';

const getFreezeKey = (userId: string) => `@dailytrack_freeze_dates_${userId}`;

export class FreezeService {
  static async getFrozenDates(userId: string): Promise<string[]> {
    if (!userId) return [];
    const raw = await SafeStorage.getItem(getFreezeKey(userId));
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  static async canUseFreezeThisMonth(userId: string, now: Date = new Date()): Promise<boolean> {
    const dates = await this.getFrozenDates(userId);
    const monthPrefix = getLocalDateString(now).slice(0, 7); // YYYY-MM
    return !dates.some(d => d.startsWith(monthPrefix));
  }

  static async useFreezeForYesterday(userId: string, now: Date = new Date()): Promise<string[]> {
    const canUse = await this.canUseFreezeThisMonth(userId, now);
    if (!canUse) {
      throw new Error('Você já utilizou o seu Streak Freeze gratuito deste mês.');
    }
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);
    const dates = await this.getFrozenDates(userId);
    if (!dates.includes(yesterdayStr)) {
      const updated = [...dates, yesterdayStr];
      await SafeStorage.setItem(getFreezeKey(userId), JSON.stringify(updated));
      return updated;
    }
    return dates;
  }
}
