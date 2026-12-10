import { DailyRecord, StreakStats } from '../types';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
}

/**
 * Calcula conquistas desbloqueadas com base nos registros e estatísticas de streak.
 */
export function calculateAchievements(records: DailyRecord[], streak: StreakStats): Achievement[] {
  const uniqueGenres = new Set(
    records.map(r => r.musica?.genero?.trim()).filter((g): g is string => Boolean(g))
  );
  const uniqueMoods = new Set(records.map(r => r.humor));
  const withCommentCount = records.filter(r => r.comentario && r.comentario.trim().length > 0).length;

  return [
    {
      id: 'first_track',
      title: 'Primeiro Passo',
      description: 'Registrou sua primeira música',
      icon: 'musical-note-outline',
      unlocked: streak.totalDays >= 1,
    },
    {
      id: 'week_streak',
      title: 'Semana Perfeita',
      description: 'Alcançou 7 dias seguidos',
      icon: 'flame-outline',
      unlocked: streak.bestStreak >= 7,
    },
    {
      id: 'iron_streak',
      title: 'Constância de Ferro',
      description: 'Alcançou 14 dias seguidos',
      icon: 'trophy-outline',
      unlocked: streak.bestStreak >= 14,
    },
    {
      id: 'month_streak',
      title: 'Mês Inabalável',
      description: 'Alcançou 30 dias seguidos',
      icon: 'ribbon-outline',
      unlocked: streak.bestStreak >= 30,
    },
    {
      id: 'hundred_streak',
      title: 'Centenário',
      description: 'Alcançou 100 dias seguidos',
      icon: 'star-outline',
      unlocked: streak.bestStreak >= 100,
    },
    {
      id: 'year_streak',
      title: 'Lenda Anual',
      description: 'Alcançou 365 dias seguidos',
      icon: 'diamond-outline',
      unlocked: streak.bestStreak >= 365,
    },
    {
      id: 'month_total',
      title: 'Mês Musical',
      description: '30 dias salvos no diário',
      icon: 'calendar-outline',
      unlocked: streak.totalDays >= 30,
    },
    {
      id: 'fifty_total',
      title: 'Colecionador',
      description: '50 músicas registradas no total',
      icon: 'disc-outline',
      unlocked: streak.totalDays >= 50,
    },
    {
      id: 'genre_explorer',
      title: 'Explorador de Sons',
      description: '3 ou mais gêneros diferentes',
      icon: 'compass-outline',
      unlocked: uniqueGenres.size >= 3,
    },
    {
      id: 'eclectic',
      title: 'Eclético',
      description: '5 ou mais gêneros diferentes',
      icon: 'planet-outline',
      unlocked: uniqueGenres.size >= 5,
    },
    {
      id: 'mood_variety',
      title: 'Multifacetado',
      description: '3 ou mais humores registrados',
      icon: 'sparkles-outline',
      unlocked: uniqueMoods.size >= 3,
    },
    {
      id: 'poet',
      title: 'Diário Vivo',
      description: '5 registros com reflexão escrita',
      icon: 'create-outline',
      unlocked: withCommentCount >= 5,
    },
  ];
}
