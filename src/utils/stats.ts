import { DailyRecord } from '../types';

export interface MoodStat {
  humor: DailyRecord['humor'];
  count: number;
  percentage: number;
}

export interface GenreStat {
  genero: string;
  count: number;
  percentage: number;
}

export interface CalendarDayCell {
  day: number;
  dateStr: string;
  hasRecord: boolean;
  record?: DailyRecord;
}

/**
 * Calcula distribuição de humores ordenada do mais frequente para o menos frequente.
 */
export function calculateMoodStats(records: DailyRecord[]): MoodStat[] {
  if (!records || records.length === 0) return [];
  const counts = new Map<DailyRecord['humor'], number>();
  for (const r of records) {
    counts.set(r.humor, (counts.get(r.humor) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([humor, count]) => ({
      humor,
      count,
      percentage: Math.round((count / records.length) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Calcula distribuição de gêneros musicais ordenada do mais frequente para o menos frequente.
 */
export function calculateGenreStats(records: DailyRecord[]): GenreStat[] {
  if (!records || records.length === 0) return [];
  const counts = new Map<string, number>();
  for (const r of records) {
    const genero = r.musica?.genero?.trim() || 'Geral';
    counts.set(genero, (counts.get(genero) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([genero, count]) => ({
      genero,
      count,
      percentage: Math.round((count / records.length) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Gera a matriz de dias do mês (1..último dia) com indicação de quais dias possuem registro.
 */
export function buildMonthCalendar(
  records: DailyRecord[],
  year: number,
  monthZeroIndexed: number
): { leadingEmptyDays: number; days: CalendarDayCell[] } {
  const firstDayOfWeek = new Date(year, monthZeroIndexed, 1).getDay(); // 0 = Dom
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();

  const recordByDate = new Map<string, DailyRecord>();
  for (const r of records) {
    if (!recordByDate.has(r.data)) {
      recordByDate.set(r.data, r);
    }
  }

  const mm = String(monthZeroIndexed + 1).padStart(2, '0');
  const days: CalendarDayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, '0');
    const dateStr = `${year}-${mm}-${dd}`;
    const record = recordByDate.get(dateStr);
    days.push({
      day: d,
      dateStr,
      hasRecord: Boolean(record),
      record,
    });
  }

  return { leadingEmptyDays: firstDayOfWeek, days };
}
