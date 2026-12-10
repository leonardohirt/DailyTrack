import { describe, it, expect } from '@jest/globals';
import { calculateAchievements } from '../utils/achievements';
import { DailyRecord } from '../types';

describe('calculateAchievements', () => {
  it('bloqueia todas as conquistas quando não há registros', () => {
    const badges = calculateAchievements([], { currentStreak: 0, bestStreak: 0, totalDays: 0 });
    expect(badges.every(b => !b.unlocked)).toBe(true);
  });

  it('desbloqueia conquistas de primeiro passo, gêneros, humores e semana perfeita', () => {
    const records: DailyRecord[] = [
      { id: '1', usuario_id: 'u1', musica_id: 'm1', data: '2026-12-01', humor: 'Feliz', musica: { id: 'm1', titulo: 'A', artista: 'X', genero: 'Rock' } },
      { id: '2', usuario_id: 'u1', musica_id: 'm2', data: '2026-12-02', humor: 'Eufórico', musica: { id: 'm2', titulo: 'B', artista: 'Y', genero: 'Pop' } },
      { id: '3', usuario_id: 'u1', musica_id: 'm3', data: '2026-12-03', humor: 'Relaxado', musica: { id: 'm3', titulo: 'C', artista: 'Z', genero: 'Jazz' } },
    ];
    const badges = calculateAchievements(records, { currentStreak: 7, bestStreak: 7, totalDays: 7 });
    const unlockedIds = badges.filter(b => b.unlocked).map(b => b.id);

    expect(unlockedIds).toContain('first_track');
    expect(unlockedIds).toContain('week_streak');
    expect(unlockedIds).toContain('genre_explorer');
    expect(unlockedIds).toContain('mood_variety');
    expect(unlockedIds).not.toContain('month_total');
  });
});
