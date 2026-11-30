export interface PublicMusicResult {
  titulo: string;
  artista: string;
  genero: string;
  capa_url: string;
  preview_url?: string;
}

/**
 * Busca faixas musicais e capas em alta definição diretamente via API pública
 * (Sem necessidade de tokens complexos ou OAuth, aberta e instantânea)
 */
export async function searchPublicMusics(query: string): Promise<PublicMusicResult[]> {
  if (!query || !query.trim()) return [];

  try {
    const encoded = encodeURIComponent(query.trim());
    const response = await fetch(
      `https://itunes.apple.com/search?term=${encoded}&entity=song&limit=12&country=BR`
    );

    if (!response.ok) {
      throw new Error('Falha na resposta da API pública');
    }

    const data = await response.json();
    if (!data.results || !Array.isArray(data.results)) {
      return [];
    }

    return data.results.map((item: any) => {
      // Obter capa em alta resolução (600x600 em vez de 100x100)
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
  } catch (error) {
    console.warn('Erro ao consultar API pública de música:', error);
    return [];
  }
}
