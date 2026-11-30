import { SafeStorage } from './storage';
import { DailyRecord, Music, User } from '../types';
import { supabase, isSupabaseConfigured } from './supabase';

const STORAGE_KEYS = {
  USER: '@dailytrack_user',
  MUSICS: '@dailytrack_musics',
  RECORDS: '@dailytrack_records',
};

// Usuário padrão
const INITIAL_USER: User = {
  id: 'b007e197-ed43-4128-b923-f86395207654',
  nome: 'Leonardo Hirt Moraes',
  email: 'leonardo@diariomusical.app',
};

export class DataService {
  /**
   * Limpa todo o cache local e reseta os dados
   */
  static async clearLocalData(): Promise<void> {
    await SafeStorage.removeItem(STORAGE_KEYS.MUSICS);
    await SafeStorage.removeItem(STORAGE_KEYS.RECORDS);
  }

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
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(user.email.trim())) {
      throw new Error('Email inválido. Informe um formato válido (ex: seu.nome@dominio.com).');
    }

    if (isSupabaseConfigured()) {
      try {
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
        const { data, error } = await supabase.from('musics').select('*').order('created_at', { ascending: false });
        if (data && !error) {
          await SafeStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(data));
          return data;
        }
      } catch (e) {
        console.warn('Erro ao carregar músicas do Supabase:', e);
      }
    }

    const local = await SafeStorage.getItem(STORAGE_KEYS.MUSICS);
    if (local) return JSON.parse(local);
    return [];
  }

  static async createMusic(music: Omit<Music, 'id'>): Promise<Music> {
    if (!music.titulo || !music.titulo.trim()) {
      throw new Error('O título da música é obrigatório.');
    }
    if (!music.artista || !music.artista.trim()) {
      throw new Error('O nome do artista é obrigatório.');
    }

    let createdMusic: Music | null = null;

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('musics')
          .insert({
            titulo: music.titulo.trim(),
            artista: music.artista.trim(),
            genero: music.genero?.trim() || 'Geral',
            capa_url: music.capa_url?.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60',
          })
          .select()
          .single();

        if (error) throw error;
        if (data) createdMusic = data;
      } catch (e) {
        console.warn('Falha ao inserir música no Supabase:', e);
      }
    }

    if (!createdMusic) {
      createdMusic = {
        ...music,
        id: `msc_${Date.now()}`,
        created_at: new Date().toISOString(),
      };
    }

    const musics = await this.getMusics();
    const updated = [createdMusic, ...musics.filter(m => m.id !== createdMusic!.id)];
    await SafeStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(updated));
    return createdMusic;
  }

  static async getRecords(): Promise<DailyRecord[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('records')
          .select('*, musica:musics(*), usuario:users(*)')
          .order('data', { ascending: false });

        if (data && !error) {
          await SafeStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(data));
          return data;
        }
      } catch (e) {
        console.warn('Erro ao carregar registros do Supabase:', e);
      }
    }

    const local = await SafeStorage.getItem(STORAGE_KEYS.RECORDS);
    if (local) return JSON.parse(local);
    return [];
  }

  static async saveRecord(recordData: Omit<DailyRecord, 'id'> & { id?: string }): Promise<DailyRecord> {
    const records = await this.getRecords();

    // REGRA DE NEGÓCIO: Data não pode ser futura
    const todayStr = new Date().toISOString().split('T')[0];
    if (recordData.data > todayStr) {
      throw new Error('Data no futuro não permitida! O registro diário só pode ser feito para o dia atual ou dias anteriores.');
    }

    // REGRA DE NEGÓCIO: Apenas 1 registro por dia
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

    let savedRecord: DailyRecord | null = null;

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
          .select('*, musica:musics(*), usuario:users(*)')
          .single();

        if (error) {
          if (error.code === '23505') {
            throw new Error('Você já registrou a música de hoje. É permitido apenas 1 registro por dia.');
          }
          throw error;
        }
        if (data) savedRecord = data;
      } catch (e: any) {
        if (e.message && e.message.includes('registrou a música')) throw e;
        console.warn('Erro ao persistir registro no Supabase:', e);
      }
    }

    if (!savedRecord) {
      savedRecord = {
        ...recordData,
        id: recordData.id || `rec_${Date.now()}`,
        musica: musicItem,
        usuario: user,
        created_at: recordData.created_at || new Date().toISOString(),
      };
    }

    let updated: DailyRecord[];
    if (recordData.id) {
      updated = records.map(r => (r.id === recordData.id ? savedRecord! : r));
    } else {
      updated = [savedRecord, ...records.filter(r => r.id !== savedRecord!.id)];
    }

    updated.sort((a, b) => (b.data > a.data ? 1 : -1));
    await SafeStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
    return savedRecord;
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
