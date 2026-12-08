import { describe, it, expect, jest } from '@jest/globals';

jest.mock('../services/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: {},
}));

import { AuthService } from '../services/authService';

describe('AuthService validations', () => {
  it('rejeita nome vazio no cadastro', () => {
    expect(() => AuthService.validateCredentials('leo@teste.com', '123456', '   ')).toThrow(
      'Informe seu nome'
    );
  });

  it('rejeita e-mail inválido', () => {
    expect(() => AuthService.validateCredentials('invalido', '123456')).toThrow(
      'Informe um e-mail válido'
    );
  });

  it('rejeita senha com menos de 6 caracteres', () => {
    expect(() => AuthService.validateCredentials('leo@teste.com', '123')).toThrow(
      'pelo menos 6 caracteres'
    );
  });

  it('aceita credenciais válidas', () => {
    expect(() => AuthService.validateCredentials('leo@teste.com', '123456', 'Leo')).not.toThrow();
  });
});
