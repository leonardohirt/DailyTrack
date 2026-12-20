import { describe, it, expect } from '@jest/globals';
import { calculateStreak } from '../utils/streak';
import { DailyRecord } from '../types';

const makeRecord = (dateStr: string, id = `rec_${dateStr}`): DailyRecord => ({
  id,
  usuario_id: 'u1',
  musica_id: 'm1',
  data: dateStr,
  humor: 'Feliz',
});

const formatUtcDate = (offsetDays: number): string => {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays));
  return d.toISOString().split('T')[0];
};

describe('calculateStreak', () => {
  it('retorna zeros quando não há registros', () => {
    expect(calculateStreak([])).toEqual({ currentStreak: 0, bestStreak: 0, totalDays: 0 });
  });

  it('conta 1 dia quando há registro apenas hoje', () => {
    const res = calculateStreak([makeRecord(formatUtcDate(0))]);
    expect(res).toEqual({ currentStreak: 1, bestStreak: 1, totalDays: 1 });
  });

  it('calcula dias consecutivos corretamente', () => {
    const records = [
      makeRecord(formatUtcDate(0)),
      makeRecord(formatUtcDate(-1)),
      makeRecord(formatUtcDate(-2)),
    ];
    expect(calculateStreak(records)).toEqual({ currentStreak: 3, bestStreak: 3, totalDays: 3 });
  });

  it('deduplica múltiplos registros na mesma data', () => {
    const today = formatUtcDate(0);
    const yesterday = formatUtcDate(-1);
    const records = [
      makeRecord(today, 'r1'),
      makeRecord(today, 'r2'),
      makeRecord(yesterday, 'r3'),
    ];
    expect(calculateStreak(records)).toEqual({ currentStreak: 2, bestStreak: 2, totalDays: 2 });
  });

  it('zera streak atual se último registro foi há mais de 1 dia, mantendo bestStreak', () => {
    const records = [
      makeRecord(formatUtcDate(-3)),
      makeRecord(formatUtcDate(-4)),
      makeRecord(formatUtcDate(-5)),
      makeRecord(formatUtcDate(-6)),
    ];
    expect(calculateStreak(records)).toEqual({ currentStreak: 0, bestStreak: 4, totalDays: 4 });
  });

  it('preserva streak quando o dia de ontem foi protegido com Streak Freeze', () => {
    const records = [
      makeRecord(formatUtcDate(0)),
      makeRecord(formatUtcDate(-2)),
      makeRecord(formatUtcDate(-3)),
    ];
    const frozen = [formatUtcDate(-1)];
    expect(calculateStreak(records, new Date(), frozen)).toEqual({
      currentStreak: 3,
      bestStreak: 3,
      totalDays: 3,
    });
  });
});
