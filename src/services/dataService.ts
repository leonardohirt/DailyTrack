import { SafeStorage } from './storage';
import { DailyRecord, Music, User } from '../types';
import { supabase, isSupabaseConfigured } from './supabase';
import { getLocalDateString } from '../utils/date';

const STORAGE_KEYS = {
  USER: '@dailytrack_user',
  MUSICS: '@dailytrack_musics',
  RECORDS: '@dailytrack_records',
  OFFLINE_QUEUE: '@dailytrack_offline_queue',
};

// Usuário local padrão (sem dados pessoais reais)
const INITIAL_USER: User = {
  id: '00000000-0000-0000-0000-000000000000',
  nome: 'Usuário Local',
  email: 'local@dailytrack.app',
};

const isSafeHttpsUrl = (url?: string): boolean => {
  if (!url) return true;
  return url.trim().startsWith('https://');
};

let cachedUserMemory: User | null = null;

export class DataService {
  /**
   * Limpa todo o cache local e reseta os dados
   */
  static async clearLocalData(): Promise<void> {
    cachedUserMemory = null;
    await SafeStorage.removeItem(STORAGE_KEYS.MUSICS);
    await SafeStorage.removeItem(STORAGE_KEYS.RECORDS);
    await SafeStorage.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
  }

  static async deleteAccountData(userId: string): Promise<void> {
    if (isSupabaseConfigured() && userId) {
      try {
        await supabase.from('records').delete().eq('usuario_id', userId);
        await supabase.from('users').delete().eq('id', userId);
      } catch (e) {
        console.warn('Erro ao excluir dados da conta no Supabase:', e);
      }
    }
    await SafeStorage.removeItem('@dailytrack_session_user');
    await SafeStorage.removeItem(STORAGE_KEYS.USER);
    await this.clearLocalData();
  }

  static async getCurrentUser(): Promise<User> {
    const sessionRaw = await SafeStorage.getItem('@dailytrack_session_user');
    let sessionUser: User | null = null;
    if (sessionRaw) {
      try {
        sessionUser = JSON.parse(sessionRaw);
      } catch {
        // ignore parse error
      }
    }

    if (isSupabaseConfigured()) {
      try {
        if (sessionUser?.email) {
          const { data: byEmail } = await supabase
            .from('users')
            .select('*')
            .eq('email', sessionUser.email.trim())
            .maybeSingle();
          if (byEmail) return byEmail;
          return sessionUser;
        }
        const { data: authData } = await supabase.auth.getSession();
        if (authData.session?.user) {
          const authUser = authData.session.user;
          return {
            id: authUser.id,
            nome: (authUser.user_metadata?.nome as string) || authUser.email?.split('@')[0] || 'Usuário',
            email: authUser.email || '',
          };
        }
        const { data, error } = await supabase.from('users').select('*').limit(1).maybeSingle();
        if (data && !error) {
        return data.map((u: any) => ({ ...u, email: '' }));
      }
      } catch (e) {
        console.warn('Erro ao carregar usuário no Supabase:', e);
      }
    }

    if (sessionUser) return sessionUser;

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
    await SafeStorage.setItem('@dailytrack_session_user', JSON.stringify(user));
    return user;
  }

  static async getMusics(): Promise<Music[]> {
    const user = await this.getCurrentUser();
    const localRaw = await SafeStorage.getItem(STORAGE_KEYS.MUSICS);
    const localMusics: Music[] = localRaw ? JSON.parse(localRaw) : [];

    if (isSupabaseConfigured()) {
      try {
        // Busca apenas músicas vinculadas aos registros do usuário logado
        const { data: userRecords } = await supabase
          .from('records')
          .select('musica:musics(*)')
          .eq('usuario_id', user.id);

        if (userRecords) {
          const fromRecords = userRecords
            .map((r: any) => r.musica)
            .filter((m: Music | null): m is Music => Boolean(m));
          const mergedMap = new Map<string, Music>();
          for (const m of [...fromRecords, ...localMusics]) {
            mergedMap.set(m.id, m);
          }
          const merged = Array.from(mergedMap.values());
          await SafeStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(merged));
          return merged;
        }
      } catch (e) {
        console.warn('Erro ao carregar músicas do Supabase:', e);
      }
    }

    return localMusics;
  }

  static async createMusic(music: Omit<Music, 'id'>): Promise<Music> {
    if (!music.titulo || !music.titulo.trim()) {
      throw new Error('O título da música é obrigatório.');
    }
    if (!isSafeHttpsUrl(music.capa_url)) {
      throw new Error('A URL da capa deve usar protocolo seguro (https://).');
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

  static async getOfflineQueue(): Promise<Array<Omit<DailyRecord, 'id'> & { id?: string }>> {
    const raw = await SafeStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  static async syncOfflineQueue(): Promise<number> {
    if (!isSupabaseConfigured()) return 0;
    const queue = await this.getOfflineQueue();
    if (queue.length === 0) return 0;

    const remaining: Array<Omit<DailyRecord, 'id'> & { id?: string }> = [];
    let syncedCount = 0;

    for (const item of queue) {
      try {
        const isUuid = item.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id);
        const { error } = await supabase
          .from('records')
          .upsert({
            ...(isUuid ? { id: item.id } : {}),
            usuario_id: item.usuario_id,
            musica_id: item.musica_id,
            data: item.data,
            humor: item.humor,
            comentario: item.comentario,
          });
        if (error && error.code !== '23505' && error.code !== '23503') {
          remaining.push(item);
        } else {
          syncedCount++;
        }
      } catch {
        remaining.push(item);
      }
    }

    await SafeStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(remaining));
    return syncedCount;
  }

  static async getRecords(): Promise<DailyRecord[]> {
    const user = await this.getCurrentUser();
    if (isSupabaseConfigured()) {
      try {
        await this.syncOfflineQueue();
        const { data, error } = await supabase
          .from('records')
          .select('*, musica:musics(*), usuario:users(*)')
          .eq('usuario_id', user.id)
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
    if (local) {
      const parsed: DailyRecord[] = JSON.parse(local);
      return parsed.filter(r => r.usuario_id === user.id);
    }
    return [];
  }

  static async saveRecord(recordData: Omit<DailyRecord, 'id'> & { id?: string }): Promise<DailyRecord> {
    const records = await this.getRecords();

    // REGRA DE NEGÓCIO: Data não pode ser futura (fuso local do usuário)
    const todayStr = getLocalDateString();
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
        // Garante que o usuário exista na tabela pública `users` antes de inserir em `records` (FK)
        let effectiveUserId = user.id;
        const { data: existingByEmail } = await supabase
          .from('users')
          .select('id')
          .eq('email', user.email.trim())
          .maybeSingle();

        if (existingByEmail?.id) {
          effectiveUserId = existingByEmail.id;
        } else {
          await supabase.from('users').insert({
            id: user.id,
            nome: user.nome,
            email: user.email.trim(),
          });
        }

        const isUuid = recordData.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordData.id);
        const { data, error } = await supabase
          .from('records')
          .upsert({
            ...(isUuid ? { id: recordData.id } : {}),
            usuario_id: effectiveUserId,
            musica_id: recordData.musica_id,
            data: recordData.data,
            humor: recordData.humor,
            comentario: recordData.comentario,
            avaliacao: recordData.avaliacao ?? null,
            tags: recordData.tags ?? null,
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
        usuario_id: user.id,
        id: recordData.id || `rec_${Date.now()}`,
        musica: musicItem,
        usuario: user,
        created_at: recordData.created_at || new Date().toISOString(),
      };
      const queue = await this.getOfflineQueue();
      const filteredQueue = queue.filter(q => q.data !== recordData.data);
      filteredQueue.push({ ...recordData, usuario_id: user.id });
      await SafeStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(filteredQueue));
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

  static async searchUsers(query: string): Promise<User[]> {
    if (!query || !query.trim() || !isSupabaseConfigured()) return [];
    try {
      const term = `%${query.trim()}%`;
      const { data, error } = await supabase
        .from('users')
        .select('id, nome, avatar_url, created_at')
        .ilike('nome', term)
        .limit(20);
      if (data && !error) {
        return data.map((u: any) => ({ ...u, email: '' }));
      }
    } catch (e) {
      console.warn('Erro ao buscar usuários:', e);
    }
    return [];
  }

  static async getUserPublicRecords(userId: string): Promise<DailyRecord[]> {
    if (!userId || !isSupabaseConfigured()) return [];
    try {
      const { data, error } = await supabase
        .from('records')
        .select('*, musica:musics(*)')
        .eq('usuario_id', userId)
        .order('data', { ascending: false });
      if (data && !error) {
        return data.map((u: any) => ({ ...u, email: '' }));
      }
    } catch (e) {
      console.warn('Erro ao carregar mural público:', e);
    }
    return [];
  }
}
