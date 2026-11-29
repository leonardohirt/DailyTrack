import AsyncStorage from '@react-native-async-storage/async-storage';
import { DailyRecord, Music, User } from '../types';
import { supabase, isSupabaseConfigured } from './supabase';

const STORAGE_KEYS = {
  USER: '@dailytrack_user',
  MUSICS: '@dailytrack_musics',
  RECORDS: '@dailytrack_records',
};

// Dados padrão iniciais (Seed)
const INITIAL_USER: User = {
  id: 'usr_default_01',
  nome: 'Leonardo Hirt',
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

// Gera registros para os últimos 5 dias para demonstrar o streak ativo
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
  /**
   * Obtém o usuário atual
   */
  static async getCurrentUser(): Promise<User> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('users').select('*').limit(1).maybeSingle();
        if (data && !error) return data;
      } catch (e) {
        console.warn('Erro ao carregar usuário no Supabase, usando local:', e);
      }
    }

    const local = await AsyncStorage.getItem(STORAGE_KEYS.USER);
    if (local) return JSON.parse(local);

    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(INITIAL_USER));
    return INITIAL_USER;
  }

  /**
   * Atualiza ou cadastra usuário
   */
  static async saveUser(user: User): Promise<User> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('users').upsert(user).select().single();
        if (error) throw error;
        if (data) user = data;
      } catch (e) {
        console.warn('Erro ao salvar usuário no Supabase:', e);
      }
    }
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    return user;
  }

  /**
   * Obtém a lista de músicas
   */
  static async getMusics(): Promise<Music[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('musics').select('*').order('titulo', { ascending: true });
        if (data && !error && data.length > 0) return data;
      } catch (e) {
        console.warn('Erro ao carregar músicas do Supabase:', e);
      }
    }

    const local = await AsyncStorage.getItem(STORAGE_KEYS.MUSICS);
    if (local) return JSON.parse(local);

    await AsyncStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(INITIAL_MUSICS));
    return INITIAL_MUSICS;
  }

  /**
   * Salva uma nova música
   */
  static async createMusic(music: Omit<Music, 'id'>): Promise<Music> {
    const newMusic: Music = {
      ...music,
      id: `msc_${Date.now()}`,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('musics').insert(music).select().single();
        if (error) throw error;
        if (data) return data;
      } catch (e) {
        console.warn('Falha ao inserir música no Supabase:', e);
      }
    }

    const musics = await this.getMusics();
    const updated = [newMusic, ...musics];
    await AsyncStorage.setItem(STORAGE_KEYS.MUSICS, JSON.stringify(updated));
    return newMusic;
  }

  /**
   * Obtém os registros diários (com joins de música)
   */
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

    const local = await AsyncStorage.getItem(STORAGE_KEYS.RECORDS);
    if (local) return JSON.parse(local);

    const initial = generateInitialRecords();
    await AsyncStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(initial));
    return initial;
  }

  /**
   * Salva ou atualiza um registro diário
   */
  static async saveRecord(recordData: Omit<DailyRecord, 'id'> & { id?: string }): Promise<DailyRecord> {
    const records = await this.getRecords();

    // Validação 1: Data futura
    const todayStr = new Date().toISOString().split('T')[0];
    if (recordData.data > todayStr) {
      throw new Error('Não é permitido criar registros em datas futuras.');
    }

    // Validação 2: Registro duplicado no mesmo dia para o mesmo usuário
    const existing = records.find(r => r.data === recordData.data && r.id !== recordData.id);
    if (existing) {
      throw new Error(`Já existe um registro para o dia ${recordData.data}. Edite o registro existente.`);
    }

    const musics = await this.getMusics();
    const musicItem = musics.find(m => m.id === recordData.musica_id);
    const user = await this.getCurrentUser();

    const recordToSave: DailyRecord = {
      ...recordData,
      id: recordData.id || `rec_${Date.now()}`,
      musica: musicItem,
      usuario: user,
      created_at: recordData.created_at || new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('records')
          .upsert({
            id: recordToSave.id.startsWith('rec_') ? undefined : recordToSave.id,
            usuario_id: recordToSave.usuario_id,
            musica_id: recordToSave.musica_id,
            data: recordToSave.data,
            humor: recordToSave.humor,
            comentario: recordToSave.comentario,
          })
          .select('*, musica:musics(*)')
          .single();

        if (error) throw error;
        if (data) return data;
      } catch (e) {
        console.warn('Erro ao persistir registro no Supabase:', e);
      }
    }

    let updated: DailyRecord[];
    if (recordData.id) {
      updated = records.map(r => (r.id === recordData.id ? recordToSave : r));
    } else {
      updated = [recordToSave, ...records];
    }

    // Ordena decrescente por data
    updated.sort((a, b) => (b.data > a.data ? 1 : -1));
    await AsyncStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
    return recordToSave;
  }

  /**
   * Exclui um registro
   */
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
    await AsyncStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(filtered));
  }
}
