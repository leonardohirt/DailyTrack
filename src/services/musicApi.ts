import { SpotifyService } from './spotifyService';

export interface PublicMusicResult {
  titulo: string;
  artista: string;
  album?: string;
  genero: string;
  capa_url: string;
  preview_url?: string;
  spotify_id?: string;
  external_url?: string;
}

const searchCache = new Map<string, PublicMusicResult[]>();

/**
 * Busca faixas musicais e capas em alta definição.
 * Se o Spotify estiver conectado, prioriza a API do Spotify com fallback automático para a API pública do iTunes.
 */
export async function searchPublicMusics(query: string): Promise<PublicMusicResult[]> {
  if (!query || !query.trim()) return [];
  const cacheKey = query.trim().toLowerCase();
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey)!;
  }

  try {
    if (await SpotifyService.isConnected()) {
      const spotifyResults = await SpotifyService.searchTracks(query);
      if (spotifyResults.length > 0) {
        searchCache.set(cacheKey, spotifyResults);
        return spotifyResults;
      }
    }
  } catch {
    // Fallback silencioso para iTunes
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const encoded = encodeURIComponent(query.trim());
    const response = await fetch(
      `https://itunes.apple.com/search?term=${encoded}&entity=song&limit=12&country=BR`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error('Falha na resposta da API pública');
    }

    const data = await response.json();
    if (!data.results || !Array.isArray(data.results)) {
      return [];
    }

    const mapped: PublicMusicResult[] = data.results.map((item: any) => {
      const highResArtwork = item.artworkUrl100
        ? item.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg')
        : 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';

      return {
        titulo: item.trackName || 'Faixa sem título',
        artista: item.artistName || 'Artista desconhecido',
        genero: item.primaryGenreName || 'Geral',
        capa_url: highResArtwork,
        preview_url: item.previewUrl,
      };
    });
    searchCache.set(cacheKey, mapped);
    return mapped;
  } catch (error) {
    clearTimeout(timeoutId);
    console.warn('Erro ao consultar API pública de música:', error);
    return [];
  }
}
