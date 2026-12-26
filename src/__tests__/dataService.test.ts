import { describe, it, expect, beforeEach, jest } from '@jest/globals';

jest.mock('../services/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: {},
}));

jest.mock('../services/storage', () => {
  const store: Record<string, string> = {};
  return {
    SafeStorage: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => { store[k] = v; }),
      removeItem: jest.fn(async (k: string) => { delete store[k]; }),
    },
  };
});

import { DataService } from '../services/dataService';
import { getLocalDateString } from '../utils/date';

describe('DataService validations & offline queue', () => {
  beforeEach(async () => {
    await DataService.clearLocalData();
  });

  it('rejeita email inválido ao salvar usuário', async () => {
    await expect(
      DataService.saveUser({ id: 'u1', nome: 'Leo', email: 'email-invalido' })
    ).rejects.toThrow('Email inválido');
  });

  it('rejeita registro com data futura', async () => {
    const future = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
    await expect(
      DataService.saveRecord({
        usuario_id: 'u1',
        musica_id: 'm1',
        data: future,
        humor: 'Feliz',
      })
    ).rejects.toThrow('Data no futuro não permitida');
  });

  it('salva registro offline na fila e bloqueia duplicata no mesmo dia', async () => {
    const today = getLocalDateString();
    const saved = await DataService.saveRecord({
      usuario_id: 'u1',
      musica_id: 'm1',
      data: today,
      humor: 'Feliz',
    });
    expect(saved.id).toMatch(/^rec_/);

    const queue = await DataService.getOfflineQueue();
    expect(queue.length).toBe(1);

    await expect(
      DataService.saveRecord({
        usuario_id: 'u1',
        musica_id: 'm2',
        data: today,
        humor: 'Relaxado',
      })
    ).rejects.toThrow('apenas 1 registro por dia');
  });
});
