import { DailyRecord, StreakStats } from '../types';

/**
 * Normaliza uma string de data YYYY-MM-DD para objeto Date em UTC meia-noite
 */
const parseDateOnly = (dateStr: string): number => {
  const parts = dateStr.split('-');
  return Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calcula o streak atual e o maior streak histórico a partir de uma lista de registros
 */
export function calculateStreak(records: DailyRecord[]): StreakStats {
  if (!records || records.length === 0) {
    return { currentStreak: 0, bestStreak: 0, totalDays: 0 };
  }

  // Obter datas únicas ordenadas de forma decrescente
  const uniqueDates = Array.from(new Set(records.map(r => r.data)))
    .map(parseDateOnly)
    .sort((a, b) => b - a); // Mais recente primeiro

  if (uniqueDates.length === 0) {
    return { currentStreak: 0, bestStreak: 0, totalDays: 0 };
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayUtc = todayUtc - ONE_DAY_MS;

  // Streak atual:
  let currentStreak = 0;
  const mostRecent = uniqueDates[0];

  // O streak está ativo se o registro mais recente foi hoje ou ontem
  if (mostRecent === todayUtc || mostRecent === yesterdayUtc) {
    currentStreak = 1;
    let expectedPrevious = mostRecent - ONE_DAY_MS;

    for (let i = 1; i < uniqueDates.length; i++) {
      if (uniqueDates[i] === expectedPrevious) {
        currentStreak++;
        expectedPrevious -= ONE_DAY_MS;
      } else {
        break;
      }
    }
  }

  // Maior streak histórico (bestStreak)
  // Ordenar em ordem crescente para contar sequências
  const ascending = [...uniqueDates].sort((a, b) => a - b);
  let bestStreak = 1;
  let runningStreak = 1;

  for (let i = 1; i < ascending.length; i++) {
    if (ascending[i] - ascending[i - 1] === ONE_DAY_MS) {
      runningStreak++;
      if (runningStreak > bestStreak) {
        bestStreak = runningStreak;
      }
    } else {
      runningStreak = 1;
    }
  }

  return {
    currentStreak,
    bestStreak,
    totalDays: uniqueDates.length,
  };
}
