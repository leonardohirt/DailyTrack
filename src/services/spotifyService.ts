import * as AuthSession from 'expo-auth-session';
import { SafeSecureStorage } from './storage';
import { PublicMusicResult } from './musicApi';

const SPOTIFY_TOKEN_KEY = '@dailytrack_spotify_tokens';
const SPOTIFY_CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID || '';

const DISCOVERY = {
  authorizationEndpoint: 'https://accounts.spotify.com/authorize',
  tokenEndpoint: 'https://accounts.spotify.com/api/token',
};

interface SpotifyTokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
}

export class SpotifyService {
  static isConfigured(): boolean {
    return Boolean(SPOTIFY_CLIENT_ID && SPOTIFY_CLIENT_ID.trim().length > 10);
  }

  static async getTokens(): Promise<SpotifyTokens | null> {
    const raw = await SafeSecureStorage.getItem(SPOTIFY_TOKEN_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  static async isConnected(): Promise<boolean> {
    const tokens = await this.getTokens();
    return Boolean(tokens?.access_token);
  }

  static async disconnect(): Promise<void> {
    await SafeSecureStorage.removeItem(SPOTIFY_TOKEN_KEY);
  }

  static async connectWithPKCE(): Promise<boolean> {
    if (!this.isConfigured()) {
      throw new Error(
        'EXPO_PUBLIC_SPOTIFY_CLIENT_ID não configurado no .env. O app continua funcionando normalmente via iTunes e cadastro manual.'
      );
    }

    const redirectUri = AuthSession.makeRedirectUri({ scheme: 'dailytrack' });
    const request = new AuthSession.AuthRequest({
      clientId: SPOTIFY_CLIENT_ID,
      scopes: ['user-read-email'],
      usePKCE: true,
      redirectUri,
    });

    const result = await request.promptAsync(DISCOVERY);
    if (result.type !== 'success' || !result.params?.code) {
      return false;
    }

    const tokenResponse = await AuthSession.exchangeCodeAsync(
      {
        clientId: SPOTIFY_CLIENT_ID,
        code: result.params.code,
        redirectUri,
        extraParams: request.codeVerifier ? { code_verifier: request.codeVerifier } : undefined,
      },
      DISCOVERY
    );

    const expiresIn = tokenResponse.expiresIn ?? 3600;
    const tokens: SpotifyTokens = {
      access_token: tokenResponse.accessToken,
      refresh_token: tokenResponse.refreshToken,
      expires_at: Date.now() + expiresIn * 1000,
    };

    await SafeSecureStorage.setItem(SPOTIFY_TOKEN_KEY, JSON.stringify(tokens));
    return true;
  }

  private static async getValidAccessToken(): Promise<string | null> {
    const tokens = await this.getTokens();
    if (!tokens) return null;

    // Renova se faltar menos de 60s para expirar
    if (Date.now() < tokens.expires_at - 60000) {
      return tokens.access_token;
    }

    if (!tokens.refresh_token || !this.isConfigured()) {
      await this.disconnect();
      return null;
    }

    try {
      const refreshed = await AuthSession.refreshAsync(
        {
          clientId: SPOTIFY_CLIENT_ID,
          refreshToken: tokens.refresh_token,
        },
        DISCOVERY
      );
      const expiresIn = refreshed.expiresIn ?? 3600;
      const updated: SpotifyTokens = {
        access_token: refreshed.accessToken,
        refresh_token: refreshed.refreshToken || tokens.refresh_token,
        expires_at: Date.now() + expiresIn * 1000,
      };
      await SafeSecureStorage.setItem(SPOTIFY_TOKEN_KEY, JSON.stringify(updated));
      return updated.access_token;
    } catch {
      await this.disconnect();
      return null;
    }
  }

  static async searchTracks(query: string): Promise<PublicMusicResult[]> {
    if (!query || !query.trim()) return [];
    const token = await this.getValidAccessToken();
    if (!token) return [];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const encoded = encodeURIComponent(query.trim());
      const res = await fetch(
        `https://api.spotify.com/v1/search?q=${encoded}&type=track&limit=12`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }
      );
      clearTimeout(timeoutId);

      if (!res.ok) return [];
      const data = await res.json();
      const items = data?.tracks?.items;
      if (!Array.isArray(items)) return [];

      return items.map((track: any) => ({
        titulo: track.name || 'Faixa sem título',
        artista: Array.isArray(track.artists)
          ? track.artists.map((a: any) => a.name).join(', ')
          : 'Artista desconhecido',
        album: track.album?.name,
        genero: 'Spotify',
        capa_url:
          track.album?.images?.[0]?.url ||
          'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
        preview_url: track.preview_url || undefined,
        spotify_id: track.id,
        external_url: track.external_urls?.spotify,
      }));
    } catch {
      clearTimeout(timeoutId);
      return [];
    }
  }
}
