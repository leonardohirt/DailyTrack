import { describe, it, expect } from '@jest/globals';
import {
  calculateMoodStats,
  calculateGenreStats,
  buildMonthCalendar,
  getMonthlyComparison,
  getTopSongs,
} from '../utils/stats';
import { DailyRecord } from '../types';

const sampleRecords: DailyRecord[] = [
  {
    id: '1',
    usuario_id: 'u1',
    musica_id: 'm1',
    data: '2026-12-01',
    humor: 'Feliz',
    musica: { id: 'm1', titulo: 'A', artista: 'X', genero: 'Rock' },
  },
  {
    id: '2',
    usuario_id: 'u1',
    musica_id: 'm2',
    data: '2026-12-02',
    humor: 'Feliz',
    musica: { id: 'm2', titulo: 'B', artista: 'Y', genero: 'Pop' },
  },
  {
    id: '3',
    usuario_id: 'u1',
    musica_id: 'm3',
    data: '2026-12-03',
    humor: 'Relaxado',
    musica: { id: 'm3', titulo: 'C', artista: 'Z' },
  },
];

describe('stats utils', () => {
  it('calcula distribuição de humores ordenada', () => {
    const moods = calculateMoodStats(sampleRecords);
    expect(moods[0]).toEqual({ humor: 'Feliz', count: 2, percentage: 67 });
    expect(moods[1]).toEqual({ humor: 'Relaxado', count: 1, percentage: 33 });
  });

  it('calcula gêneros com fallback para Geral', () => {
    const genres = calculateGenreStats(sampleRecords);
    expect(genres.length).toBe(3);
    expect(genres.some(g => g.genero === 'Geral' && g.count === 1)).toBe(true);
  });

  it('gera calendário mensal marcando dias com registro', () => {
    const cal = buildMonthCalendar(sampleRecords, 2026, 11); // Dezembro 2026
    expect(cal.days.length).toBe(31);
    expect(cal.days[0].hasRecord).toBe(true);
    expect(cal.days[1].hasRecord).toBe(true);
    expect(cal.days[10].hasRecord).toBe(false);
  });

  it('compara mês atual com mês anterior', () => {
    const comp = getMonthlyComparison(sampleRecords, new Date(2026, 11, 10));
    expect(comp).toEqual({ currentMonthCount: 3, previousMonthCount: 0, delta: 3 });
  });

  it('retorna músicas mais registradas', () => {
    const songs = getTopSongs(sampleRecords);
    expect(songs.length).toBe(3);
    expect(songs[0].count).toBe(1);
  });
});
