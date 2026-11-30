import { SafeStorage } from './storage';
import { DailyRecord, Music, User } from '../types';
import { supabase, isSupabaseConfigured } from './supabase';

const STORAGE_KEYS = {
  USER: '@dailytrack_user',
  MUSICS: '@dailytrack_musics',
  RECORDS: '@dailytrack_records',
};

// Dados padrão iniciais (Seed)
const INITIAL_USER: User = {
  id: 'b007e197-ed43-4128-b923-f86395207654',
  nome: 'Leonardo Hirt Moraes',
  email: 'leonardo@diariomusical.app',
};

const INITIAL_MUSICS: Music[] = [
  {
    id: 'msc_01',
    titulo: 'Bohemian Rhapsody',
    artista: 'Queen',
    genero: 'Rock Clássico',
    capa_url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: 'msc_02',
    titulo: 'Comfortably Numb',
    artista: 'Pink Floyd',
    genero: 'Progressive Rock',
    capa_url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: 'msc_03',
    titulo: 'Starboy',
    artista: 'The Weeknd',
    genero: 'R&B / Pop',
    capa_url: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: 'msc_04',
    titulo: 'O Sol',
    artista: 'Vitor Kley',
    genero: 'Pop Brasileiro',
    capa_url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&auto=format&fit=crop&q=60',
  },
];

const generateInitialRecords = (): DailyRecord[] => {
  const records: DailyRecord[] = [];
  const now = new Date();
  
  const sampleData = [
    { offset: 0, music: INITIAL_MUSICS[0], humor: 'Eufórico' as const, note: 'Dia produtivo terminando a entrega do app!' },
    { offset: 1, music: INITIAL_MUSICS[1], humor: 'Reflexivo' as const, note: 'Voltando no fim da tarde, solo incrível.' },
    { offset: 2, music: INITIAL_MUSICS[2], humor: 'Feliz' as const, note: 'Energia alta no treino.' },
    { offset: 3, music: INITIAL_MUSICS[3], humor: 'Relaxado' as const, note: 'Domingo de sol e tranquilidade.' },
    { offset: 4, music: INITIAL_MUSICS[0], humor: 'Nostálgico' as const, note: 'Lembrando de bons momentos ouvindo rock.' },
  ];

  sampleData.forEach((item, index) => {
    const d = new Date(now);
    d.setDate(d.getDate() - item.offset);
    const dateStr = d.toISOString().split('T')[0];
    records.push({
      id: `rec_${index + 1}`,
      usuario_id: INITIAL_USER.id,
      musica_id: item.music.id,
      data: dateStr,
      humor: item.humor,
      comentario: item.note,
      musica: item.music,
      usuario: INITIAL_USER,
    });
  });

  return records;
};

export class DataService {
  static async getCurrentUser(): Promise<User> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('users').select('*').limit(1).maybeSingle();
        if (data && !error) return data;
      } catch (e) {
        console.warn('Erro ao carregar usuário no Supabase:', e);
      }
    }

    const local = await SafeStorage.getItem(STORAGE_KEYS.USER);
    if (local) return JSON.parse(local);

    await SafeStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(INITIAL_USER));
    return INITIAL_USER;
  }

  static async saveUser(user: User): Promise<User> {
    // Validação de formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(user.email.trim())) {
      throw new Error('Email inválido. Informe um formato válido (ex: seu.nome@dominio.com).');
    }

    if (isSupabaseConfigured()) {
      try {
        // Validação de duplicidade de email para outro id
        const { data: existingUser } = await supabase
          .from('users')
          .select('id, email')
          .eq('email', user.email.trim())
          .maybeSingle();

        if (existingUser && existingUser.id !== user.id) {
          throw new Error('Este email já está sendo utilizado por outro usuário cadastrado.');
        }

        const { data, error } = await supabase.from('users').upsert(user).select().single();
        if (error) {
          if (error.code === '23505') {
            throw new Error('Este email já está cadastrado no sistema.');
          }
          throw error;
        }
        if (data) user = data;
      } catch (e: any) {
        if (e.message && e.message.includes('email')) throw e;
        console.warn('Erro ao salvar usuário no Supabase:', e);
      }
    }

    await SafeStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    return user;
  }

  static async getMusics(): Promise<Music[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('musics').select('*').order('titulo', { ascending: true });
        if (data && !error && data.length > 0) return data;
      } catch (e) {
        console.warn('Erro ao carregar músicas do Supabase:', e);
      }
    }

    const local = await SafeStorage.getItem(STORAGE_KEYS.MUSICS);
    if (local) return JSON.parse(local);

    await SafeStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(INITIAL_MUSICS));
    return INITIAL_MUSICS;
  }

  static async createMusic(music: Omit<Music, 'id'>): Promise<Music> {
    if (!music.titulo || !music.titulo.trim()) {
      throw new Error('O título da música é obrigatório.');
    }
    if (!music.artista || !music.artista.trim()) {
      throw new Error('O nome do artista é obrigatório.');
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('musics').insert(music).select().single();
        if (error) throw error;
        if (data) return data;
      } catch (e) {
        console.warn('Falha ao inserir música no Supabase:', e);
      }
    }

    const newMusic: Music = {
      ...music,
      id: `msc_${Date.now()}`,
      created_at: new Date().toISOString(),
    };

    const musics = await this.getMusics();
    const updated = [newMusic, ...musics];
    await SafeStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(updated));
    return newMusic;
  }

  static async getRecords(): Promise<DailyRecord[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('records')
          .select('*, musica:musics(*), usuario:users(*)')
          .order('data', { ascending: false });
        if (data && !error && data.length > 0) return data;
      } catch (e) {
        console.warn('Erro ao carregar registros do Supabase:', e);
      }
    }

    const local = await SafeStorage.getItem(STORAGE_KEYS.RECORDS);
    if (local) return JSON.parse(local);

    const initial = generateInitialRecords();
    await SafeStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(initial));
    return initial;
  }

  static async saveRecord(recordData: Omit<DailyRecord, 'id'> & { id?: string }): Promise<DailyRecord> {
    const records = await this.getRecords();

    // REGRA DE NEGÓCIO: Data não pode ser futura
    const todayStr = new Date().toISOString().split('T')[0];
    if (recordData.data > todayStr) {
      throw new Error('Data no futuro não permitida! O registro diário só pode ser feito para o dia atual ou dias anteriores.');
    }

    // REGRA DE NEGÓCIO: Exatamente 1 registro por dia por usuário (bloqueio de segunda música)
    const existing = records.find(r => r.data === recordData.data && r.id !== recordData.id);
    if (existing) {
      if (recordData.data === todayStr) {
        throw new Error('Você já registrou a música de hoje! É permitido apenas 1 registro por dia para manter o seu streak. Volte amanhã ou edite o registro de hoje.');
      } else {
        throw new Error(`Você já possui uma música registrada para o dia ${recordData.data}. Só é permitido 1 registro por dia.`);
      }
    }

    const musics = await this.getMusics();
    const musicItem = musics.find(m => m.id === recordData.musica_id);
    const user = await this.getCurrentUser();

    if (isSupabaseConfigured()) {
      try {
        const isUuid = recordData.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordData.id);
        const { data, error } = await supabase
          .from('records')
          .upsert({
            ...(isUuid ? { id: recordData.id } : {}),
            usuario_id: user.id,
            musica_id: recordData.musica_id,
            data: recordData.data,
            humor: recordData.humor,
            comentario: recordData.comentario,
          })
          .select('*, musica:musics(*)')
          .single();

        if (error) {
          // Erro de restrição única (unique_user_daily_record)
          if (error.code === '23505') {
            throw new Error('Você já registrou a música de hoje. É permitido apenas 1 registro por dia.');
          }
          throw error;
        }
        if (data) return data;
      } catch (e: any) {
        if (e.message && e.message.includes('registrou a música')) throw e;
        console.warn('Erro ao persistir registro no Supabase:', e);
      }
    }

    const recordToSave: DailyRecord = {
      ...recordData,
      id: recordData.id || `rec_${Date.now()}`,
      musica: musicItem,
      usuario: user,
      created_at: recordData.created_at || new Date().toISOString(),
    };

    let updated: DailyRecord[];
    if (recordData.id) {
      updated = records.map(r => (r.id === recordData.id ? recordToSave : r));
    } else {
      updated = [recordToSave, ...records];
    }

    updated.sort((a, b) => (b.data > a.data ? 1 : -1));
    await SafeStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
    return recordToSave;
  }

  static async deleteRecord(recordId: string): Promise<void> {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('records').delete().eq('id', recordId);
      } catch (e) {
        console.warn('Erro ao deletar no Supabase:', e);
      }
    }

    const records = await this.getRecords();
    const filtered = records.filter(r => r.id !== recordId);
    await SafeStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(filtered));
  }
}
