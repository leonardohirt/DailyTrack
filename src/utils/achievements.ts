import { DailyRecord, StreakStats } from '../types';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progressLabel: string;
}

/**
 * Calcula conquistas desbloqueadas com base nos registros e estatísticas de streak.
 */
export function calculateAchievements(
  records: DailyRecord[],
  streak: StreakStats,
  lang: 'pt' | 'en' = 'pt'
): Achievement[] {
  const uniqueGenres = new Set(
    records.map(r => r.musica?.genero?.trim()).filter((g): g is string => Boolean(g))
  );
  const uniqueMoods = new Set(records.map(r => r.humor));
  const withCommentCount = records.filter(r => r.comentario && r.comentario.trim().length > 0).length;
  const en = lang === 'en';

  return [
    {
      id: 'first_track',
      title: en ? 'First Step' : 'Primeiro Passo',
      description: en ? 'Logged your first song' : 'Registrou sua primeira música',
      icon: 'musical-note-outline',
      unlocked: streak.totalDays >= 1,
      progressLabel: en ? `${Math.min(streak.totalDays, 1)} of 1 day` : `${Math.min(streak.totalDays, 1)} de 1 dia`,
    },
    {
      id: 'week_streak',
      title: en ? 'Perfect Week' : 'Semana Perfeita',
      description: en ? 'Reached 7 days in a row' : 'Alcançou 7 dias seguidos',
      icon: 'flame-outline',
      unlocked: streak.bestStreak >= 7,
      progressLabel: en ? `${Math.min(streak.bestStreak, 7)} of 7 days` : `${Math.min(streak.bestStreak, 7)} de 7 dias`,
    },
    {
      id: 'iron_streak',
      title: en ? 'Iron Consistency' : 'Constância de Ferro',
      description: en ? 'Reached 14 days in a row' : 'Alcançou 14 dias seguidos',
      icon: 'trophy-outline',
      unlocked: streak.bestStreak >= 14,
      progressLabel: en ? `${Math.min(streak.bestStreak, 14)} of 14 days` : `${Math.min(streak.bestStreak, 14)} de 14 dias`,
    },
    {
      id: 'month_streak',
      title: en ? 'Unbreakable Month' : 'Mês Inabalável',
      description: en ? 'Reached 30 days in a row' : 'Alcançou 30 dias seguidos',
      icon: 'ribbon-outline',
      unlocked: streak.bestStreak >= 30,
      progressLabel: en ? `${Math.min(streak.bestStreak, 30)} of 30 days` : `${Math.min(streak.bestStreak, 30)} de 30 dias`,
    },
    {
      id: 'hundred_streak',
      title: en ? 'Centurion' : 'Centenário',
      description: en ? 'Reached 100 days in a row' : 'Alcançou 100 dias seguidos',
      icon: 'star-outline',
      unlocked: streak.bestStreak >= 100,
      progressLabel: en ? `${Math.min(streak.bestStreak, 100)} of 100 days` : `${Math.min(streak.bestStreak, 100)} de 100 dias`,
    },
    {
      id: 'year_streak',
      title: en ? 'Annual Legend' : 'Lenda Anual',
      description: en ? 'Reached 365 days in a row' : 'Alcançou 365 dias seguidos',
      icon: 'diamond-outline',
      unlocked: streak.bestStreak >= 365,
      progressLabel: en ? `${Math.min(streak.bestStreak, 365)} of 365 days` : `${Math.min(streak.bestStreak, 365)} de 365 dias`,
    },
    {
      id: 'month_total',
      title: en ? 'Musical Month' : 'Mês Musical',
      description: en ? '30 days saved in diary' : '30 dias salvos no diário',
      icon: 'calendar-outline',
      unlocked: streak.totalDays >= 30,
      progressLabel: en ? `${Math.min(streak.totalDays, 30)} of 30 days` : `${Math.min(streak.totalDays, 30)} de 30 dias`,
    },
    {
      id: 'fifty_total',
      title: en ? 'Collector' : 'Colecionador',
      description: en ? '50 total songs logged' : '50 músicas registradas no total',
      icon: 'disc-outline',
      unlocked: streak.totalDays >= 50,
      progressLabel: en ? `${Math.min(streak.totalDays, 50)} of 50 songs` : `${Math.min(streak.totalDays, 50)} de 50 músicas`,
    },
    {
      id: 'genre_explorer',
      title: en ? 'Sound Explorer' : 'Explorador de Sons',
      description: en ? '3 or more different genres' : '3 ou mais gêneros diferentes',
      icon: 'compass-outline',
      unlocked: uniqueGenres.size >= 3,
      progressLabel: en ? `${Math.min(uniqueGenres.size, 3)} of 3 genres` : `${Math.min(uniqueGenres.size, 3)} de 3 gêneros`,
    },
    {
      id: 'eclectic',
      title: en ? 'Eclectic' : 'Eclético',
      description: en ? '5 or more different genres' : '5 ou mais gêneros diferentes',
      icon: 'planet-outline',
      unlocked: uniqueGenres.size >= 5,
      progressLabel: en ? `${Math.min(uniqueGenres.size, 5)} of 5 genres` : `${Math.min(uniqueGenres.size, 5)} de 5 gêneros`,
    },
    {
      id: 'mood_variety',
      title: en ? 'Multifaceted' : 'Multifacetado',
      description: en ? '3 or more moods logged' : '3 ou mais humores registrados',
      icon: 'sparkles-outline',
      unlocked: uniqueMoods.size >= 3,
      progressLabel: en ? `${Math.min(uniqueMoods.size, 3)} of 3 moods` : `${Math.min(uniqueMoods.size, 3)} de 3 humores`,
    },
    {
      id: 'poet',
      title: en ? 'Living Diary' : 'Diário Vivo',
      description: en ? '5 entries with written notes' : '5 registros com reflexão escrita',
      icon: 'create-outline',
      unlocked: withCommentCount >= 5,
      progressLabel: en ? `${Math.min(withCommentCount, 5)} of 5 notes` : `${Math.min(withCommentCount, 5)} de 5 reflexões`,
    },
  ];
}
