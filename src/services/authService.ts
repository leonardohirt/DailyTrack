import { supabase, isSupabaseConfigured } from './supabase';
import { DataService } from './dataService';
import { SafeSecureStorage } from './storage';
import { User } from '../types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_USER_KEY = '@dailytrack_session_user';

export class AuthService {
  static validateCredentials(email: string, password: string, nome?: string): void {
    if (nome !== undefined && !nome.trim()) {
      throw new Error('Informe seu nome para criar a conta.');
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      throw new Error('Informe um e-mail válido.');
    }
    if (!password || password.length < 8) {
      throw new Error('A senha deve ter pelo menos 8 caracteres.');
    }
  }

  static async signIn(email: string, password: string): Promise<User> {
    this.validateCredentials(email, password);
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase não configurado.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.user) {
      const msg = error?.message?.toLowerCase() || '';
      if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
        throw new Error('E-mail ou senha incorretos. Verifique seus dados e tente novamente.');
      }
      throw new Error(error?.message || 'E-mail ou senha incorretos.');
    }

    const user: User = {
      id: data.user.id,
      nome: (data.user.user_metadata?.nome as string) || email.split('@')[0],
      email: data.user.email || email.trim(),
    };

    await SafeSecureStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    await DataService.saveUser(user).catch(() => {});
    return user;
  }

  static async signUp(nome: string, email: string, password: string): Promise<User> {
    this.validateCredentials(email, password, nome);
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase não configurado.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { nome: nome.trim() },
      },
    });

    if (error || !data.user) {
      throw new Error(error?.message || 'Não foi possível criar a conta.');
    }

    const user: User = {
      id: data.user.id,
      nome: nome.trim(),
      email: data.user.email || email.trim(),
    };

    await SafeSecureStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    await SafeSecureStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    await DataService.saveUser(user).catch(() => {});
    return user;
  }

  static async signOut(): Promise<void> {
    if (isSupabaseConfigured()) {
      await supabase.auth.signOut().catch(() => {});
    }
    await SafeSecureStorage.removeItem(SESSION_USER_KEY);
    await DataService.clearLocalData();
  }

  static async resetPassword(email: string): Promise<void> {
    if (!EMAIL_REGEX.test(email.trim())) {
      throw new Error('Informe um e-mail válido para recuperar a senha.');
    }
    if (!isSupabaseConfigured()) {
      throw new Error('Serviço indisponível no momento.');
    }
    const redirectTo =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'dailytrack://reset-password';

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      throw new Error(error.message || 'Não foi possível enviar o e-mail de recuperação.');
    }
  }

  static async handleRecoveryUrl(url: string): Promise<boolean> {
    if (!url || !isSupabaseConfigured()) return false;
    const fragment = url.includes('#') ? url.split('#')[1] : url.split('?')[1];
    if (!fragment) return false;
    const params = new URLSearchParams(fragment);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const type = params.get('type');
    if ((type === 'recovery' || url.includes('reset-password')) && accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return !error;
    }
    return false;
  }

  static async updatePassword(newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 8) {
      throw new Error('A nova senha deve ter pelo menos 8 caracteres.');
    }
    if (!isSupabaseConfigured()) {
      throw new Error('Serviço indisponível no momento.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(error.message || 'Não foi possível atualizar a senha.');
    }
  }

  static async getActiveSessionUser(): Promise<User | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data } = await supabase.auth.getSession();
        const authUser = data.session?.user;
        if (authUser) {
          const u: User = {
            id: authUser.id,
            nome: (authUser.user_metadata?.nome as string) || authUser.email?.split('@')[0] || 'Usuário',
            email: authUser.email || '',
          };
          await SafeSecureStorage.setItem(SESSION_USER_KEY, JSON.stringify(u));
          return u;
        }
      } catch {
        // fallback to local session
      }
    }
    const raw = await SafeSecureStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
}
