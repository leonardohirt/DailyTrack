import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  FlatList,
  Image,
  TextInput,
  Modal,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Share,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DataService } from './src/services/dataService';
import { DailyRecord, Music, User } from './src/types';
import { calculateStreak } from './src/utils/streak';
import { searchPublicMusics, PublicMusicResult } from './src/services/musicApi';
import { NotificationService } from './src/services/notificationService';

// PALETA DE CORES INSPIRADA NO ÍCONE DO DAILYTRACK
const THEME = {
  bg: '#0e0b10',
  surface: '#1c1520',
  surfaceCard: '#241a2a',
  border: '#38283f',
  primary: '#e63946',
  primaryHover: '#ff4d5a',
  primaryGlow: 'rgba(230, 57, 70, 0.20)',
  accentCream: '#fcf4ec',
  textMain: '#ffffff',
  textMuted: '#a89aa8',
  textSub: '#706072',
  streakOrange: '#f97316',
};

const MOODS = ['Feliz', 'Eufórico', 'Reflexivo', 'Nostálgico', 'Triste', 'Relaxado'] as const;
const MOOD_EMOJIS: Record<string, string> = {
  Feliz: '😊',
  Eufórico: '🤩',
  Reflexivo: '🌌',
  Nostálgico: '📻',
  Triste: '🌧️',
  Relaxado: '☕',
};

export default function App() {
  const [currentTab, setCurrentTab] = useState<'feed' | 'mural' | 'profile'>('feed');
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [musics, setMusics] = useState<Music[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Estados dos Modais
  const [recordModalVisible, setRecordModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DailyRecord | null>(null);
  const [musicModalVisible, setMusicModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  // Formulário de Registro
  const [selectedMusicId, setSelectedMusicId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedMood, setSelectedMood] = useState<typeof MOODS[number]>('Feliz');
  const [comment, setComment] = useState<string>('');

  // Formulário de Música e Busca Pública
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [musicGenre, setMusicGenre] = useState('');
  const [musicCover, setMusicCover] = useState('');
  const [apiSearchQuery, setApiSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<PublicMusicResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);

  // Formulário de Perfil (Edição)
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [isReminderOn, setIsReminderOn] = useState(false);

  // Busca Geral e Filtro Combinatório por Múltiplos Gêneros
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [u, m, r, rem] = await Promise.all([
        DataService.getCurrentUser(),
        DataService.getMusics(),
        DataService.getRecords(),
        NotificationService.isReminderEnabled(),
      ]);
      setCurrentUser(u);
      setProfileName(u?.nome || '');
      setProfileEmail(u?.email || '');
      setMusics(m);
      setRecords(r);
      setIsReminderOn(rem);
      if (m.length > 0 && !selectedMusicId) {
        setSelectedMusicId(m[0].id);
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const streak = calculateStreak(records);
  const todayStr = new Date().toISOString().split('T')[0];
  const hasRegisteredToday = records.some(r => r.data === todayStr);

  // Extrair lista de gêneros existentes únicos para os filtros combinatórios
  const availableGenres = Array.from(
    new Set(
      records
        .map(r => r.musica?.genero)
        .filter((g): g is string => Boolean(g && g.trim().length > 0))
    )
  );

  const toggleGenreFilter = (genre: string) => {
    if (selectedGenres.includes(genre)) {
      setSelectedGenres(selectedGenres.filter(g => g !== genre));
    } else {
      setSelectedGenres([...selectedGenres, genre]);
    }
  };

  // Buscar música via API Pública em tempo real
  const handleSearchMusicApi = async (query: string) => {
    setApiSearchQuery(query);
    if (!query.trim() || query.length < 2) {
      setApiSearchResults([]);
      return;
    }
    setIsSearchingApi(true);
    try {
      const results = await searchPublicMusics(query);
      setApiSearchResults(results);
    } finally {
      setIsSearchingApi(false);
    }
  };

  const handleSelectApiMusic = (item: PublicMusicResult) => {
    setMusicTitle(item.titulo);
    setMusicArtist(item.artista);
    setMusicGenre(item.genero);
    setMusicCover(item.capa_url);
    setApiSearchResults([]);
  };

  // Abertura para novo registro com verificação prévia
  const handleOpenNewRecord = () => {
    if (hasRegisteredToday) {
      Alert.alert(
        'Música de Hoje Já Registrada! 🎵',
        'Você já registrou a sua música de hoje. Cada dia conta apenas uma vez para o streak!\n\nVocê pode editar o seu registro atual pela lista ou voltar amanhã para continuar sua sequência.'
      );
      return;
    }

    if (musics.length === 0) {
      Alert.alert(
        'Nenhuma Música Cadastrada',
        'Você precisa cadastrar ao menos uma música no catálogo antes de registrar o seu dia. Vamos cadastrar agora?',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Cadastrar Música', onPress: () => setMusicModalVisible(true) },
        ]
      );
      return;
    }

    setEditingRecord(null);
    setSelectedDate(todayStr);
    setSelectedMood('Feliz');
    setComment('');
    if (musics.length > 0) setSelectedMusicId(musics[0].id);
    setRecordModalVisible(true);
  };

  // Abertura para editar registro existente
  const handleOpenEditRecord = (rec: DailyRecord) => {
    setEditingRecord(rec);
    setSelectedDate(rec.data);
    setSelectedMood(rec.humor);
    setComment(rec.comentario || '');
    setSelectedMusicId(rec.musica_id);
    setRecordModalVisible(true);
  };

  // Salvar Registro com validações de negócio
  const handleSaveRecord = async () => {
    if (!selectedMusicId) {
      Alert.alert('Validação', 'Por favor, selecione uma música para o seu dia.');
      return;
    }

    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      Alert.alert('Validação', 'Informe uma data válida no formato AAAA-MM-DD.');
      return;
    }

    // REGRA DE VALIDAÇÃO: Bloqueio de data futura
    if (selectedDate > todayStr) {
      Alert.alert('Data Inválida', 'Data no futuro não permitida! O registro diário só pode ser feito para o dia de hoje ou dias anteriores.');
      return;
    }

    // REGRA DE VALIDAÇÃO: Bloqueio de segundo registro na mesma data
    const duplicate = records.find(r => r.data === selectedDate && r.id !== editingRecord?.id);
    if (duplicate) {
      Alert.alert(
        'Limite Diário Atingido',
        selectedDate === todayStr
          ? 'Você já registrou a música de hoje! É permitido apenas 1 registro por dia para manter o seu streak. Volte amanhã!'
          : `Você já possui um registro feito na data ${selectedDate}. Cada dia conta apenas uma vez para a sequência musical.`
      );
      return;
    }

    try {
      await DataService.saveRecord({
        id: editingRecord?.id,
        usuario_id: currentUser?.id || 'b007e197-ed43-4128-b923-f86395207654',
        musica_id: selectedMusicId,
        data: selectedDate,
        humor: selectedMood,
        comentario: comment,
      });

      setRecordModalVisible(false);
      await loadData();
      Alert.alert(
        'Sucesso',
        editingRecord
          ? 'Registro atualizado com sucesso!'
          : 'Música do dia registrada com sucesso! Seu streak diário está ativo. 🔥'
      );
    } catch (e: any) {
      Alert.alert('Aviso de Validação', e.message || 'Erro ao salvar registro.');
    }
  };

  // Excluir Registro
  const handleDeleteRecord = (record: DailyRecord) => {
    Alert.alert(
      'Confirmar Exclusão',
      `Deseja realmente remover o registro de ${record.data}? Se esse for o registro que mantém o seu streak de hoje, a sequência poderá ser impactada.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await DataService.deleteRecord(record.id);
            await loadData();
          },
        },
      ]
    );
  };

  // Salvar Nova Música com validação
  const handleSaveMusic = async () => {
    if (!musicTitle.trim()) {
      Alert.alert('Campo Obrigatório', 'Música sem título: O título da música é obrigatório.');
      return;
    }
    if (!musicArtist.trim()) {
      Alert.alert('Campo Obrigatório', 'Música sem artista: O nome do artista/banda é obrigatório.');
      return;
    }

    try {
      const created = await DataService.createMusic({
        titulo: musicTitle.trim(),
        artista: musicArtist.trim(),
        genero: musicGenre.trim() || 'Geral',
        capa_url: musicCover.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
      });

      setMusicTitle('');
      setMusicArtist('');
      setMusicGenre('');
      setMusicCover('');
      setApiSearchQuery('');
      setApiSearchResults([]);
      setMusicModalVisible(false);
      await loadData();
      setSelectedMusicId(created.id);
      Alert.alert('Sucesso', 'Música cadastrada com sucesso no catálogo!');
    } catch (e: any) {
      Alert.alert('Erro ao Salvar Música', e.message || 'Falha ao cadastrar música.');
    }
  };

  // Compartilhamento do Card do Dia (Instagram Stories / Redes Sociais)
  const handleShareRecord = async (record: DailyRecord) => {
    try {
      const emoji = MOOD_EMOJIS[record.humor] || '🎵';
      const commentPart = record.comentario ? `\n"${record.comentario}"` : '';
      const message = `🎵 Minha Música do Dia no DailyTrack!\n\n` +
        `📀 ${record.musica?.titulo} — ${record.musica?.artista}\n` +
        `Mood: ${emoji} ${record.humor}\n` +
        `📅 Data: ${record.data}\n` +
        `🔥 Streak ativo: ${streak.currentStreak} dias consecutivos!${commentPart}\n\n` +
        `#DailyTrack #MusicaDoDia #MusicDiary`;

      await Share.share({
        message,
        title: `DailyTrack: ${record.musica?.titulo}`,
      });
    } catch (error: any) {
      Alert.alert('Compartilhamento', error.message || 'Não foi possível compartilhar.');
    }
  };

  // Alternar Notificação Diária
  const handleToggleReminder = async () => {
    const updated = await NotificationService.toggleReminder();
    setIsReminderOn(updated);
  };

  // Salvar Edição de Perfil com validação de email
  const handleSaveProfile = async () => {
    if (!profileName.trim()) {
      Alert.alert('Validação', 'O nome do usuário não pode ficar em branco.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(profileEmail.trim())) {
      Alert.alert('Email Inválido', 'Por favor, informe um endereço de email em formato válido (ex: nome@email.com).');
      return;
    }

    try {
      if (!currentUser) return;
      const updated = await DataService.saveUser({
        ...currentUser,
        nome: profileName.trim(),
        email: profileEmail.trim(),
      });
      setCurrentUser(updated);
      setProfileModalVisible(false);
      Alert.alert('Perfil Atualizado', 'Seus dados foram atualizados com sucesso!');
    } catch (e: any) {
      Alert.alert('Erro de Validação de Email', e.message || 'Falha ao atualizar perfil.');
    }
  };

  // Filtro combinatório: busca por texto + múltiplos gêneros simultâneos
  const filteredRecords = records.filter(r => {
    // 1. Filtro por múltiplos gêneros selecionados
    if (selectedGenres.length > 0) {
      const musicGenre = r.musica?.genero || '';
      if (!selectedGenres.includes(musicGenre)) {
        return false;
      }
    }

    // 2. Filtro por texto
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const titleMatch = r.musica?.titulo.toLowerCase().includes(q);
    const artistMatch = r.musica?.artista.toLowerCase().includes(q);
    const moodMatch = r.humor.toLowerCase().includes(q);
    const genreMatch = r.musica?.genero?.toLowerCase().includes(q);
    return titleMatch || artistMatch || moodMatch || genreMatch;
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={THEME.bg} />

      {/* HEADER PRINCIPAL */}
      <View style={styles.header}>
        <View>
          <View style={styles.headerBrandRow}>
            <Ionicons name="calendar" size={20} color={THEME.primary} />
            <Text style={styles.headerTitle}>DailyTrack</Text>
          </View>
          <Text style={styles.headerSubtitle}>1 música por dia • Seu streak diário</Text>
        </View>

        {/* BADGE DE STREAK EM DESTAQUE */}
        <View style={styles.streakBadge}>
          <Text style={styles.streakFire}>{streak.currentStreak > 0 ? '🔥' : '❄️'}</Text>
          <View>
            <Text style={styles.streakNumber}>{streak.currentStreak} {streak.currentStreak === 1 ? 'dia' : 'dias'}</Text>
            <Text style={styles.streakLabel}>Recorde: {streak.bestStreak} {streak.bestStreak === 1 ? 'dia' : 'dias'}</Text>
          </View>
        </View>
      </View>

      {/* CONTEÚDO CONFORME A TAB ATIVA */}
      {currentTab === 'feed' && (
        <View style={styles.tabContent}>
          {/* BARRA DE PESQUISA */}
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={THEME.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por música, artista ou humor..."
              placeholderTextColor={THEME.textSub}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={THEME.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* FILTRO COMBINATÓRIO POR MÚLTIPLOS GÊNEROS */}
          {availableGenres.length > 0 && (
            <View style={styles.genreFilterContainer}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genreScroll}>
                <TouchableOpacity
                  style={[styles.genrePill, selectedGenres.length === 0 && styles.genrePillActive]}
                  onPress={() => setSelectedGenres([])}
                >
                  <Text style={[styles.genrePillText, selectedGenres.length === 0 && styles.genrePillTextActive]}>
                    Todos os Gêneros
                  </Text>
                </TouchableOpacity>

                {availableGenres.map(g => {
                  const isSelected = selectedGenres.includes(g);
                  return (
                    <TouchableOpacity
                      key={g}
                      style={[styles.genrePill, isSelected && styles.genrePillActive]}
                      onPress={() => toggleGenreFilter(g)}
                    >
                      <Ionicons
                        name={isSelected ? "checkbox" : "square-outline"}
                        size={14}
                        color={isSelected ? "#fff" : THEME.textMuted}
                      />
                      <Text style={[styles.genrePillText, isSelected && styles.genrePillTextActive]}>
                        {g}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* LISTA DE REGISTROS (FEED) */}
          <FlatList
            data={filteredRecords}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="musical-notes" size={40} color={THEME.primary} />
                </View>
                <Text style={styles.emptyText}>
                  {searchQuery || selectedGenres.length > 0 ? 'Nenhum resultado para os filtros' : 'Nenhum registro ainda'}
                </Text>
                <Text style={styles.emptySubtext}>
                  {searchQuery || selectedGenres.length > 0
                    ? `Nenhuma música encontrada com os filtros selecionados. Tente limpar ou redefinir.`
                    : 'Cadastre sua primeira música com a API e registre o seu dia para começar seu streak!'}
                </Text>
                {!searchQuery && selectedGenres.length === 0 && (
                  <TouchableOpacity
                    style={styles.emptyButton}
                    onPress={() => setMusicModalVisible(true)}
                  >
                    <Ionicons name="add-circle" size={20} color="#fff" />
                    <Text style={styles.emptyButtonText}>Cadastrar Primeira Música</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                  style={styles.cardImage}
                />
                <View style={styles.cardBody}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardDate}>{item.data}</Text>
                    <View style={styles.moodChip}>
                      <Text style={styles.moodEmoji}>{MOOD_EMOJIS[item.humor] || '🎵'}</Text>
                      <Text style={styles.moodText}>{item.humor}</Text>
                    </View>
                  </View>

                  <Text style={styles.musicTitle} numberOfLines={1}>
                    {item.musica?.titulo || 'Música Desconhecida'}
                  </Text>
                  <Text style={styles.musicArtist} numberOfLines={1}>
                    {item.musica?.artista || 'Artista Desconhecido'} {item.musica?.genero ? `• ${item.musica.genero}` : ''}
                  </Text>

                  {item.comentario ? (
                    <Text style={styles.cardComment} numberOfLines={2}>
                      "{item.comentario}"
                    </Text>
                  ) : null}

                  {/* AÇÕES: COMPARTILHAR (STORY), EDITAR E EXCLUIR */}
                  <View style={styles.cardActions}>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleShareRecord(item)}>
                      <Ionicons name="share-social-outline" size={15} color="#38bdf8" />
                      <Text style={[styles.actionBtnText, { color: '#38bdf8' }]}>Story</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleOpenEditRecord(item)}>
                      <Ionicons name="pencil-outline" size={15} color={THEME.primary} />
                      <Text style={styles.actionBtnText}>Editar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteRecord(item)}>
                      <Ionicons name="trash-outline" size={15} color="#94a3b8" />
                      <Text style={[styles.actionBtnText, { color: '#94a3b8' }]}>Excluir</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          />
        </View>
      )}

      {currentTab === 'mural' && (
        <View style={styles.tabContent}>
          <Text style={styles.sectionHeader}>Mural Visual de Capas (1 por dia)</Text>
          <FlatList
            data={records}
            numColumns={3}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.muralGrid}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="grid-outline" size={48} color={THEME.textSub} />
                <Text style={styles.emptyText}>Mural Vazio</Text>
                <Text style={styles.emptySubtext}>Suas capas diárias aparecerão aqui conforme você for registrando suas músicas.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.muralItem} onPress={() => handleOpenEditRecord(item)}>
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                  style={styles.muralImage}
                />
                <View style={styles.muralOverlay}>
                  <Text style={styles.muralDate}>{item.data.substring(5)}</Text>
                  <Text style={styles.muralMood}>{MOOD_EMOJIS[item.humor]}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {currentTab === 'profile' && (
        <ScrollView style={styles.tabContent}>
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {currentUser?.nome ? currentUser.nome.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
            <Text style={styles.profileName}>{currentUser?.nome || 'Usuário'}</Text>
            <Text style={styles.profileEmail}>{currentUser?.email || 'email@diariomusical.app'}</Text>

            <TouchableOpacity style={styles.editProfilePill} onPress={() => setProfileModalVisible(true)}>
              <Ionicons name="create-outline" size={14} color={THEME.primary} />
              <Text style={styles.editProfilePillText}>Editar Perfil e Email</Text>
            </TouchableOpacity>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{streak.totalDays}</Text>
                <Text style={styles.statLabel}>Dias Gravados</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: THEME.primary }]}>{streak.currentStreak}</Text>
                <Text style={styles.statLabel}>Streak Atual</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: '#ffb703' }]}>{streak.bestStreak}</Text>
                <Text style={styles.statLabel}>Recorde Pessoal</Text>
              </View>
            </View>
          </View>

          {/* CARD DE NOTIFICAÇÕES E LEMBRETE DIÁRIO */}
          <View style={styles.sectionCard}>
            <View style={styles.reminderHeader}>
              <View style={styles.reminderInfo}>
                <Ionicons name="notifications" size={20} color={isReminderOn ? THEME.primary : THEME.textSub} />
                <Text style={styles.sectionTitle}>Lembrete Diário (20:00)</Text>
              </View>
              <TouchableOpacity
                style={[styles.toggleBtn, isReminderOn && styles.toggleBtnActive]}
                onPress={handleToggleReminder}
              >
                <Text style={[styles.toggleBtnText, isReminderOn && styles.toggleBtnTextActive]}>
                  {isReminderOn ? 'Ativado' : 'Desativado'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.sectionDesc}>
              Receba um alerta amigável todas as noites para não esquecer de registrar sua faixa do dia e proteger seu streak.
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Regras de Negócio do Streak</Text>
            <Text style={styles.sectionDesc}>
              • O streak conta apenas por <Text style={{ fontWeight: 'bold', color: THEME.accentCream }}>dia</Text>.{'\n'}
              • Apenas <Text style={{ fontWeight: 'bold', color: THEME.accentCream }}>1 música por dia</Text> é permitida por usuário.{'\n'}
              • Dias consecutivos somam; um dia sem registrar reseta a sequência atual.{'\n'}
              • Seu maior streak já alcançado fica sempre salvo como <Text style={{ fontWeight: 'bold', color: THEME.accentCream }}>Recorde Pessoal</Text>.
            </Text>
            <TouchableOpacity style={styles.outlineButton} onPress={() => setMusicModalVisible(true)}>
              <Ionicons name="add-circle-outline" size={18} color={THEME.primary} />
              <Text style={styles.outlineButtonText}>Buscar Músicas na API Pública</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* BOTÃO FLUTUANTE DE NOVO REGISTRO */}
      {currentTab === 'feed' && (
        <TouchableOpacity style={styles.fab} onPress={handleOpenNewRecord}>
          <Ionicons name="add" size={28} color="#fff" />
        </TouchableOpacity>
      )}

      {/* BOTTOM NAVIGATION BAR */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setCurrentTab('feed')}
        >
          <Ionicons
            name={currentTab === 'feed' ? 'calendar' : 'calendar-outline'}
            size={22}
            color={currentTab === 'feed' ? THEME.primary : THEME.textSub}
          />
          <Text style={[styles.navText, currentTab === 'feed' && styles.navTextActive]}>Diário</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setCurrentTab('mural')}
        >
          <Ionicons
            name={currentTab === 'mural' ? 'grid' : 'grid-outline'}
            size={22}
            color={currentTab === 'mural' ? THEME.primary : THEME.textSub}
          />
          <Text style={[styles.navText, currentTab === 'mural' && styles.navTextActive]}>Mural</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setCurrentTab('profile')}
        >
          <Ionicons
            name={currentTab === 'profile' ? 'person' : 'person-outline'}
            size={22}
            color={currentTab === 'profile' ? THEME.primary : THEME.textSub}
          />
          <Text style={[styles.navText, currentTab === 'profile' && styles.navTextActive]}>Perfil</Text>
        </TouchableOpacity>
      </View>

      {/* MODAL: NOVO / EDITAR REGISTRO DIÁRIO */}
      <Modal visible={recordModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingRecord ? 'Editar Registro' : 'Registrar Música do Dia'}
              </Text>
              <TouchableOpacity onPress={() => setRecordModalVisible(false)}>
                <Ionicons name="close" size={24} color={THEME.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Data do Registro (AAAA-MM-DD):</Text>
              <TextInput
                style={styles.textInput}
                value={selectedDate}
                onChangeText={setSelectedDate}
                placeholder="Ex: 2026-11-29"
                placeholderTextColor={THEME.textSub}
              />

              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Música Escolhida:</Text>
                <TouchableOpacity onPress={() => setMusicModalVisible(true)}>
                  <Text style={styles.linkText}>+ Buscar na API</Text>
                </TouchableOpacity>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.musicSelectorScroll}>
                {musics.map(m => {
                  const isSelected = m.id === selectedMusicId;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.musicChip, isSelected && styles.musicChipSelected]}
                      onPress={() => setSelectedMusicId(m.id)}
                    >
                      <Image source={{ uri: m.capa_url }} style={styles.musicChipCover} />
                      <View>
                        <Text style={[styles.musicChipTitle, isSelected && styles.musicChipTextSelected]} numberOfLines={1}>
                          {m.titulo}
                        </Text>
                        <Text style={styles.musicChipArtist} numberOfLines={1}>{m.artista}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLabel}>Como essa música define seu dia? (Humor)</Text>
              <View style={styles.moodGrid}>
                {MOODS.map(m => {
                  const isSelected = selectedMood === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.moodOption, isSelected && styles.moodOptionSelected]}
                      onPress={() => setSelectedMood(m)}
                    >
                      <Text style={styles.moodOptionEmoji}>{MOOD_EMOJIS[m]}</Text>
                      <Text style={[styles.moodOptionText, isSelected && styles.moodOptionTextSelected]}>{m}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Comentário / Reflexão:</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={comment}
                onChangeText={setComment}
                placeholder="Por que você escolheu essa música hoje? O que sentiu ao ouvir?"
                placeholderTextColor={THEME.textSub}
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity style={styles.primaryButton} onPress={handleSaveRecord}>
                <Text style={styles.primaryButtonText}>
                  {editingRecord ? 'Atualizar Registro' : 'Salvar Música de Hoje'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL: BUSCA NA API PÚBLICA DE MÚSICA & CADASTRO */}
      <Modal visible={musicModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Buscar Música Online (API Pública)</Text>
              <TouchableOpacity onPress={() => setMusicModalVisible(false)}>
                <Ionicons name="close" size={24} color={THEME.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* CAMPO DE BUSCA NA API */}
              <Text style={styles.inputLabel}>Pesquisar por Título ou Artista:</Text>
              <View style={styles.apiSearchBar}>
                <Ionicons name="cloud-search-outline" size={18} color={THEME.primary} />
                <TextInput
                  style={styles.apiSearchInput}
                  placeholder="Ex: Coldplay, Queen, Alok, Matuê..."
                  placeholderTextColor={THEME.textSub}
                  value={apiSearchQuery}
                  onChangeText={handleSearchMusicApi}
                />
                {isSearchingApi && <ActivityIndicator size="small" color={THEME.primary} />}
              </View>

              {/* RESULTADOS DA API PÚBLICA */}
              {apiSearchResults.length > 0 && (
                <View style={styles.apiResultsBox}>
                  <Text style={styles.apiResultsHeader}>Toque para preencher automaticamente:</Text>
                  {apiSearchResults.map((res, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles.apiResultItem}
                      onPress={() => handleSelectApiMusic(res)}
                    >
                      <Image source={{ uri: res.capa_url }} style={styles.apiResultImage} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.apiResultTitle} numberOfLines={1}>{res.titulo}</Text>
                        <Text style={styles.apiResultArtist} numberOfLines={1}>{res.artista} • {res.genero}</Text>
                      </View>
                      <Ionicons name="download-outline" size={18} color={THEME.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={[styles.inputLabel, { marginTop: 16 }]}>Título da Música *</Text>
              <TextInput
                style={styles.textInput}
                value={musicTitle}
                onChangeText={setMusicTitle}
                placeholder="Ex: Hotel California"
                placeholderTextColor={THEME.textSub}
              />

              <Text style={styles.inputLabel}>Artista / Banda *</Text>
              <TextInput
                style={styles.textInput}
                value={musicArtist}
                onChangeText={setMusicArtist}
                placeholder="Ex: Eagles"
                placeholderTextColor={THEME.textSub}
              />

              <Text style={styles.inputLabel}>Gênero Musical</Text>
              <TextInput
                style={styles.textInput}
                value={musicGenre}
                onChangeText={setMusicGenre}
                placeholder="Ex: Classic Rock"
                placeholderTextColor={THEME.textSub}
              />

              <Text style={styles.inputLabel}>URL da Capa do Álbum (HD)</Text>
              <TextInput
                style={styles.textInput}
                value={musicCover}
                onChangeText={setMusicCover}
                placeholder="https://..."
                placeholderTextColor={THEME.textSub}
              />

              {musicCover ? (
                <View style={styles.coverPreviewContainer}>
                  <Text style={styles.coverPreviewLabel}>Pré-visualização da Capa:</Text>
                  <Image source={{ uri: musicCover }} style={styles.coverPreviewImage} />
                </View>
              ) : null}

              <TouchableOpacity style={styles.primaryButton} onPress={handleSaveMusic}>
                <Text style={styles.primaryButtonText}>Salvar Música no Catálogo</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL: EDITAR PERFIL E EMAIL */}
      <Modal visible={profileModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Dados do Usuário</Text>
              <TouchableOpacity onPress={() => setProfileModalVisible(false)}>
                <Ionicons name="close" size={24} color={THEME.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Nome Completo *</Text>
              <TextInput
                style={styles.textInput}
                value={profileName}
                onChangeText={setProfileName}
                placeholder="Seu nome"
                placeholderTextColor={THEME.textSub}
              />

              <Text style={styles.inputLabel}>Endereço de Email (Único) *</Text>
              <TextInput
                style={styles.textInput}
                value={profileEmail}
                onChangeText={setProfileEmail}
                placeholder="exemplo@email.com"
                placeholderTextColor={THEME.textSub}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <TouchableOpacity style={styles.primaryButton} onPress={handleSaveProfile}>
                <Text style={styles.primaryButtonText}>Salvar Alterações</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: THEME.textMain,
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 2,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surfaceCard,
    borderWidth: 1.5,
    borderColor: THEME.primary,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 6,
  },
  streakFire: {
    fontSize: 18,
  },
  streakNumber: {
    color: THEME.primary,
    fontSize: 13,
    fontWeight: 'bold',
  },
  streakLabel: {
    color: THEME.textMuted,
    fontSize: 10,
  },
  tabContent: {
    flex: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surfaceCard,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 42,
    color: THEME.textMain,
    fontSize: 14,
  },
  genreFilterContainer: {
    marginBottom: 8,
  },
  genreScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  genrePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surfaceCard,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 6,
  },
  genrePillActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  genrePillText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  genrePillTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 85,
    paddingTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: THEME.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: THEME.primary,
  },
  emptyText: {
    color: THEME.accentCream,
    fontSize: 17,
    fontWeight: 'bold',
  },
  emptySubtext: {
    color: THEME.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 30,
    lineHeight: 18,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.primary,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    marginTop: 20,
    gap: 8,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  emptyButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  card: {
    flexDirection: 'row',
    backgroundColor: THEME.surfaceCard,
    borderRadius: 14,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  cardImage: {
    width: 100,
    height: '100%',
    minHeight: 110,
  },
  cardBody: {
    flex: 1,
    padding: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardDate: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 4,
  },
  moodEmoji: {
    fontSize: 12,
  },
  moodText: {
    color: THEME.accentCream,
    fontSize: 11,
    fontWeight: '600',
  },
  musicTitle: {
    color: THEME.textMain,
    fontSize: 15,
    fontWeight: 'bold',
  },
  musicArtist: {
    color: THEME.primary,
    fontSize: 13,
    marginTop: 2,
    fontWeight: '500',
  },
  cardComment: {
    color: THEME.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 6,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
    gap: 16,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtnText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeader: {
    color: THEME.textMain,
    fontSize: 18,
    fontWeight: 'bold',
    marginHorizontal: 16,
    marginVertical: 14,
  },
  muralGrid: {
    paddingHorizontal: 12,
    paddingBottom: 85,
  },
  muralItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 4,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: THEME.surfaceCard,
    borderWidth: 1,
    borderColor: THEME.border,
    position: 'relative',
  },
  muralImage: {
    width: '100%',
    height: '100%',
  },
  muralOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(14, 11, 16, 0.82)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  muralDate: {
    color: THEME.textMain,
    fontSize: 10,
    fontWeight: '600',
  },
  muralMood: {
    fontSize: 10,
  },
  profileCard: {
    backgroundColor: THEME.surfaceCard,
    margin: 16,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 2,
    borderColor: THEME.accentCream,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  profileName: {
    color: THEME.textMain,
    fontSize: 18,
    fontWeight: 'bold',
  },
  profileEmail: {
    color: THEME.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  editProfilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    marginTop: 10,
    gap: 4,
  },
  editProfilePillText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    width: '100%',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 16,
  },
  statBox: {
    alignItems: 'center',
  },
  statValue: {
    color: THEME.textMain,
    fontSize: 20,
    fontWeight: 'bold',
  },
  statLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: THEME.surfaceCard,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  reminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  reminderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toggleBtn: {
    backgroundColor: THEME.surface,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  toggleBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  toggleBtnText: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  toggleBtnTextActive: {
    color: '#ffffff',
  },
  sectionTitle: {
    color: THEME.textMain,
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionDesc: {
    color: THEME.textMuted,
    fontSize: 13,
    marginTop: 6,
    lineHeight: 20,
  },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 16,
    backgroundColor: THEME.primaryGlow,
    gap: 8,
  },
  outlineButtonText: {
    color: THEME.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 80,
    backgroundColor: THEME.primary,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  navItem: {
    alignItems: 'center',
  },
  navText: {
    color: THEME.textSub,
    fontSize: 11,
    marginTop: 2,
  },
  navTextActive: {
    color: THEME.primary,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: THEME.surfaceCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: THEME.border,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    color: THEME.textMain,
    fontSize: 18,
    fontWeight: 'bold',
  },
  inputLabel: {
    color: THEME.accentCream,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  linkText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  apiSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1.5,
    borderColor: THEME.primary,
    gap: 8,
  },
  apiSearchInput: {
    flex: 1,
    color: THEME.textMain,
    fontSize: 14,
  },
  apiResultsBox: {
    backgroundColor: THEME.surface,
    borderRadius: 12,
    marginTop: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: THEME.border,
    maxHeight: 180,
  },
  apiResultsHeader: {
    color: THEME.textSub,
    fontSize: 11,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  apiResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    gap: 8,
  },
  apiResultImage: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  apiResultTitle: {
    color: THEME.textMain,
    fontSize: 13,
    fontWeight: 'bold',
  },
  apiResultArtist: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  coverPreviewContainer: {
    marginTop: 10,
    alignItems: 'center',
  },
  coverPreviewLabel: {
    color: THEME.textMuted,
    fontSize: 11,
    marginBottom: 6,
  },
  coverPreviewImage: {
    width: 90,
    height: 90,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  textInput: {
    backgroundColor: THEME.bg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: THEME.textMain,
    fontSize: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  textArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  musicSelectorScroll: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  musicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.bg,
    padding: 8,
    borderRadius: 12,
    marginRight: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    maxWidth: 180,
    gap: 8,
  },
  musicChipSelected: {
    borderColor: THEME.primary,
    backgroundColor: 'rgba(230, 57, 70, 0.15)',
  },
  musicChipCover: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  musicChipTitle: {
    color: THEME.textMain,
    fontSize: 12,
    fontWeight: 'bold',
  },
  musicChipArtist: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  musicChipTextSelected: {
    color: THEME.primary,
  },
  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  moodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.bg,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 6,
  },
  moodOptionSelected: {
    backgroundColor: 'rgba(230, 57, 70, 0.2)',
    borderColor: THEME.primary,
  },
  moodOptionEmoji: {
    fontSize: 14,
  },
  moodOptionText: {
    color: THEME.textMuted,
    fontSize: 12,
  },
  moodOptionTextSelected: {
    color: THEME.primary,
    fontWeight: 'bold',
  },
  primaryButton: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 10,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
