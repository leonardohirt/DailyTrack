export interface User {
  id: string;
  nome: string;
  email: string;
  avatar_url?: string;
  created_at?: string;
}

export interface Music {
  id: string;
  titulo: string;
  artista: string;
  genero?: string;
  capa_url?: string;
  created_at?: string;
}

export interface DailyRecord {
  id: string;
  usuario_id: string;
  musica_id: string;
  data: string; // YYYY-MM-DD
  humor: 'Feliz' | 'Eufórico' | 'Reflexivo' | 'Nostálgico' | 'Triste' | 'Relaxado';
  comentario?: string;
  avaliacao?: number;
  tags?: string[];
  created_at?: string;
  // Campos populados/join
  musica?: Music;
  usuario?: User;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  totalDays: number;
}
