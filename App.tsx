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

const PALETTE = {
  bg: '#0c0a0d',
  surface: '#141116',
  surfaceElevated: '#1c1720',
  border: '#29232e',
  borderSubtle: '#1f1a23',
  primary: '#d93845',
  primarySoft: '#2d1519',
  cream: '#f7f5f8',
  textSecondary: '#9e96a3',
  textMuted: '#6b6370',
  accentStreak: '#ea580c',
};

const MOODS = ['Feliz', 'Eufórico', 'Reflexivo', 'Nostálgico', 'Triste', 'Relaxado'] as const;

const MOOD_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Feliz: 'sunny-outline',
  Eufórico: 'flash-outline',
  Reflexivo: 'moon-outline',
  Nostálgico: 'hourglass-outline',
  Triste: 'cloud-outline',
  Relaxado: 'cafe-outline',
};

export default function App() {
  const [currentTab, setCurrentTab] = useState<'feed' | 'mural' | 'profile'>('feed');
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [musics, setMusics] = useState<Music[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Modais
  const [recordModalVisible, setRecordModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DailyRecord | null>(null);
  const [musicModalVisible, setMusicModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  // Formulário de Registro Diário
  const [selectedMusicId, setSelectedMusicId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedMood, setSelectedMood] = useState<typeof MOODS[number]>('Reflexivo');
  const [comment, setComment] = useState<string>('');

  // Busca Online na API Pública
  const [apiSearchQuery, setApiSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<PublicMusicResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);

  // Formulário Manual de Música (caso queira digitar)
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [musicGenre, setMusicGenre] = useState('');
  const [musicCover, setMusicCover] = useState('');

  // Perfil
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [isReminderOn, setIsReminderOn] = useState(false);

  // Filtros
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

  // Cadastrar e vincular imediatamente ao formulário de registro
  const handleSelectApiMusic = async (item: PublicMusicResult) => {
    try {
      const created = await DataService.createMusic({
        titulo: item.titulo,
        artista: item.artista,
        genero: item.genero,
        capa_url: item.capa_url,
      });

      const updatedMusics = await DataService.getMusics();
      setMusics(updatedMusics);
      setSelectedMusicId(created.id);
      setApiSearchQuery('');
      setApiSearchResults([]);
      setMusicModalVisible(false);

      // Abre automaticamente o modal de registrar o dia com a música recém-adicionada
      if (!editingRecord) {
        setSelectedDate(todayStr);
        setRecordModalVisible(true);
      }
    } catch (e: any) {
      Alert.alert('Atenção', e.message || 'Erro ao processar música.');
    }
  };

  const handleOpenNewRecord = () => {
    if (hasRegisteredToday) {
      Alert.alert(
        'Registro de Hoje Concluído',
        'Você já escolheu a sua música de hoje. Cada dia conta uma única vez para a sua linha do tempo. Deseja editar a entrada existente?',
        [
          { text: 'Agora não', style: 'cancel' },
          {
            text: 'Editar Entrada',
            onPress: () => {
              const todayRec = records.find(r => r.data === todayStr);
              if (todayRec) handleOpenEditRecord(todayRec);
            },
          },
        ]
      );
      return;
    }

    if (musics.length === 0) {
      // Se não há música cadastrada, abre direto a busca online
      setMusicModalVisible(true);
      return;
    }

    setEditingRecord(null);
    setSelectedDate(todayStr);
    setSelectedMood('Reflexivo');
    setComment('');
    if (musics.length > 0) setSelectedMusicId(musics[0].id);
    setRecordModalVisible(true);
  };

  const handleOpenEditRecord = (rec: DailyRecord) => {
    setEditingRecord(rec);
    setSelectedDate(rec.data);
    setSelectedMood(rec.humor);
    setComment(rec.comentario || '');
    setSelectedMusicId(rec.musica_id);
    setRecordModalVisible(true);
  };

  const handleSaveRecord = async () => {
    if (!selectedMusicId) {
      Alert.alert('Atenção', 'Selecione uma faixa para vincular ao registro.');
      return;
    }

    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      Alert.alert('Formato Inválido', 'A data deve seguir o formato AAAA-MM-DD.');
      return;
    }

    if (selectedDate > todayStr) {
      Alert.alert('Data Futura', 'O diário reflete o momento presente ou passado. Datas futuras não são permitidas.');
      return;
    }

    const duplicate = records.find(r => r.data === selectedDate && r.id !== editingRecord?.id);
    if (duplicate) {
      Alert.alert(
        'Data Já Preenchida',
        selectedDate === todayStr
          ? 'Você já tem uma música registrada para hoje. Edite a entrada atual pela lista.'
          : `Já existe um registro em ${selectedDate}. Cada dia aceita apenas uma faixa.`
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
      Alert.alert('Música do Dia Registrada!', 'Sua entrada foi salva com sucesso no Diário e no Mural Visual.');
    } catch (e: any) {
      Alert.alert('Erro ao Salvar', e.message || 'Não foi possível salvar o registro.');
    }
  };

  const handleDeleteRecord = (record: DailyRecord) => {
    Alert.alert(
      'Remover Registro',
      `Excluir o registro de ${record.data}? Caso esta entrada faça parte da sua sequência ininterrupta, o cálculo do streak poderá ser reajustado.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            await DataService.deleteRecord(record.id);
            await loadData();
          },
        },
      ]
    );
  };

  const handleSaveManualMusic = async () => {
    if (!musicTitle.trim()) {
      Alert.alert('Campo Obrigatório', 'Informe o título da faixa.');
      return;
    }
    if (!musicArtist.trim()) {
      Alert.alert('Campo Obrigatório', 'Informe o nome do artista ou banda.');
      return;
    }

    try {
      const created = await DataService.createMusic({
        titulo: musicTitle.trim(),
        artista: musicArtist.trim(),
        genero: musicGenre.trim() || 'Outro',
        capa_url: musicCover.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
      });

      setMusicTitle('');
      setMusicArtist('');
      setMusicGenre('');
      setMusicCover('');
      const updatedMusics = await DataService.getMusics();
      setMusics(updatedMusics);
      setSelectedMusicId(created.id);
      setMusicModalVisible(false);
      setRecordModalVisible(true);
    } catch (e: any) {
      Alert.alert('Erro ao Cadastrar', e.message || 'Falha ao salvar faixa.');
    }
  };

  const handleShareRecord = async (record: DailyRecord) => {
    try {
      const commentPart = record.comentario ? `\n"${record.comentario}"\n` : '';
      const message = `${record.musica?.titulo} — ${record.musica?.artista}\n` +
        `Data: ${record.data} • Humor: ${record.humor}\n` +
        `${commentPart}\n` +
        `Registrado no DailyTrack (Sequência: ${streak.currentStreak} dias)`;

      await Share.share({
        message,
        title: `${record.musica?.titulo} no DailyTrack`,
      });
    } catch (error: any) {
      Alert.alert('Compartilhamento', error.message || 'Erro ao compartilhar.');
    }
  };

  const handleToggleReminder = async () => {
    const updated = await NotificationService.toggleReminder();
    setIsReminderOn(updated);
  };

  const handleSaveProfile = async () => {
    if (!profileName.trim()) {
      Alert.alert('Campo Obrigatório', 'O nome não pode estar vazio.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(profileEmail.trim())) {
      Alert.alert('Email Inválido', 'Insira um endereço de e-mail no formato nome@dominio.com.');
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
    } catch (e: any) {
      Alert.alert('Erro ao Atualizar', e.message || 'Falha ao atualizar dados de usuário.');
    }
  };

  const filteredRecords = records.filter(r => {
    if (selectedGenres.length > 0) {
      const musicGenre = r.musica?.genero || '';
      if (!selectedGenres.includes(musicGenre)) return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.musica?.titulo.toLowerCase().includes(q) ||
      r.musica?.artista.toLowerCase().includes(q) ||
      r.humor.toLowerCase().includes(q) ||
      (r.musica?.genero && r.musica.genero.toLowerCase().includes(q))
    );
  });

  const formatDisplayDate = (isoDate: string) => {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const day = parseInt(parts[2], 10);
    const month = months[parseInt(parts[1], 10) - 1];
    return `${day} ${month} ${parts[0]}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PALETTE.bg} />

      {/* CABEÇALHO EDITORIAL */}
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text style={styles.brandTitle}>DailyTrack</Text>
          <Text style={styles.brandSubtitle}>
            {hasRegisteredToday ? 'Música de hoje registrada' : 'Nenhuma música registrada hoje'}
          </Text>
        </View>

        {/* METRICA DE STREAK */}
        <View style={styles.streakIndicator}>
          <View style={[styles.streakDot, hasRegisteredToday && { backgroundColor: '#10b981' }]} />
          <View>
            <Text style={styles.streakValue}>{streak.currentStreak}d</Text>
            <Text style={styles.streakSub}>seq. atual</Text>
          </View>
        </View>
      </View>

      {/* ABA 1: DIÁRIO (FEED) */}
      {currentTab === 'feed' && (
        <View style={styles.tabContent}>
          {/* BARRA DE PESQUISA */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={16} color={PALETTE.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por faixa, artista ou reflexão..."
              placeholderTextColor={PALETTE.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={16} color={PALETTE.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* FILTRO DE GÊNEROS */}
          {availableGenres.length > 0 && (
            <View style={styles.genresRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genresContent}>
                <TouchableOpacity
                  style={[styles.genreChip, selectedGenres.length === 0 && styles.genreChipSelected]}
                  onPress={() => setSelectedGenres([])}
                >
                  <Text style={[styles.genreChipText, selectedGenres.length === 0 && styles.genreChipTextSelected]}>
                    Todos
                  </Text>
                </TouchableOpacity>

                {availableGenres.map(g => {
                  const isSelected = selectedGenres.includes(g);
                  return (
                    <TouchableOpacity
                      key={g}
                      style={[styles.genreChip, isSelected && styles.genreChipSelected]}
                      onPress={() => toggleGenreFilter(g)}
                    >
                      <Text style={[styles.genreChipText, isSelected && styles.genreChipTextSelected]}>
                        {g}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* FEED */}
          <FlatList
            data={filteredRecords}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.feedScroll}
            ListEmptyComponent={
              <View style={styles.emptyFeed}>
                <Ionicons name="disc-outline" size={38} color={PALETTE.textMuted} />
                <Text style={styles.emptyTitle}>
                  {searchQuery || selectedGenres.length > 0 ? 'Nenhuma entrada encontrada' : 'Nenhuma música registrada ainda'}
                </Text>
                <Text style={styles.emptyDesc}>
                  {searchQuery || selectedGenres.length > 0
                    ? 'Tente ajustar os filtros ou redefinir a busca.'
                    : 'Pesquise uma música online e registre o seu dia para começar o seu histórico.'}
                </Text>
                {!searchQuery && selectedGenres.length === 0 && (
                  <TouchableOpacity
                    style={styles.actionButtonPrimary}
                    onPress={handleOpenNewRecord}
                  >
                    <Ionicons name="add" size={18} color="#fff" />
                    <Text style={styles.actionButtonPrimaryText}>Registrar música de hoje</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.feedEntry}>
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                  style={styles.coverThumbnail}
                />

                <View style={styles.entryDetails}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryDate}>{formatDisplayDate(item.data)}</Text>
                    <View style={styles.moodBadge}>
                      <Ionicons
                        name={MOOD_ICONS[item.humor] || 'ellipse-outline'}
                        size={11}
                        color={PALETTE.textSecondary}
                      />
                      <Text style={styles.moodLabel}>{item.humor}</Text>
                    </View>
                  </View>

                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {item.musica?.titulo || 'Música sem título'}
                  </Text>
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {item.musica?.artista} {item.musica?.genero ? `— ${item.musica.genero}` : ''}
                  </Text>

                  {item.comentario ? (
                    <Text style={styles.entryComment} numberOfLines={3}>
                      {item.comentario}
                    </Text>
                  ) : null}

                  <View style={styles.entryActions}>
                    <TouchableOpacity
                      style={styles.textAction}
                      onPress={() => handleShareRecord(item)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Ionicons name="share-outline" size={13} color={PALETTE.textSecondary} />
                      <Text style={styles.textActionLabel}>Compartilhar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.textAction}
                      onPress={() => handleOpenEditRecord(item)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Ionicons name="pencil-outline" size={13} color={PALETTE.textSecondary} />
                      <Text style={styles.textActionLabel}>Editar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.textAction}
                      onPress={() => handleDeleteRecord(item)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Ionicons name="trash-outline" size={13} color={PALETTE.textMuted} />
                      <Text style={[styles.textActionLabel, { color: PALETTE.textMuted }]}>Excluir</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          />
        </View>
      )}

      {/* ABA 2: MURAL VISUAL */}
      {currentTab === 'mural' && (
        <View style={styles.tabContent}>
          <View style={styles.subHeader}>
            <Text style={styles.subHeaderTitle}>Mural Visual</Text>
            <Text style={styles.subHeaderDesc}>
              {records.length} {records.length === 1 ? 'capa diária registrada' : 'capas diárias registradas'}
            </Text>
          </View>

          <FlatList
            data={records}
            numColumns={3}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.muralGrid}
            ListEmptyComponent={
              <View style={styles.emptyFeed}>
                <Ionicons name="grid-outline" size={32} color={PALETTE.textMuted} />
                <Text style={styles.emptyTitle}>O mural está vazio</Text>
                <Text style={styles.emptyDesc}>Assim que você registrar sua primeira música do dia, a capa do álbum aparecerá aqui.</Text>
                <TouchableOpacity
                  style={[styles.actionButtonPrimary, { marginTop: 16 }]}
                  onPress={handleOpenNewRecord}
                >
                  <Text style={styles.actionButtonPrimaryText}>Registrar música do dia</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.muralTile}
                onPress={() => handleOpenEditRecord(item)}
                activeOpacity={0.8}
              >
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                  style={styles.muralImage}
                />
                <View style={styles.muralMeta}>
                  <Text style={styles.muralDateText}>{item.data.slice(5)}</Text>
                  <Ionicons name={MOOD_ICONS[item.humor] || 'ellipse-outline'} size={10} color="#fff" />
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {/* ABA 3: PERFIL */}
      {currentTab === 'profile' && (
        <ScrollView style={styles.tabContent} contentContainerStyle={styles.profileContainer}>
          <View style={styles.profileIdentity}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarInitial}>
                {currentUser?.nome ? currentUser.nome.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
            <View style={styles.profileIdentityTexts}>
              <Text style={styles.profileUserName}>{currentUser?.nome || 'Usuário'}</Text>
              <Text style={styles.profileUserEmail}>{currentUser?.email || 'email@diariomusical.app'}</Text>
            </View>
            <TouchableOpacity
              style={styles.profileEditButton}
              onPress={() => setProfileModalVisible(true)}
            >
              <Text style={styles.profileEditButtonText}>Editar</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statsPanel}>
            <View style={styles.statMetric}>
              <Text style={styles.statNumber}>{streak.totalDays}</Text>
              <Text style={styles.statDescription}>Dias salvos</Text>
            </View>
            <View style={styles.statMetricDivider} />
            <View style={styles.statMetric}>
              <Text style={[styles.statNumber, { color: PALETTE.primary }]}>{streak.currentStreak}d</Text>
              <Text style={styles.statDescription}>Sequência ativa</Text>
            </View>
            <View style={styles.statMetricDivider} />
            <View style={styles.statMetric}>
              <Text style={styles.statNumber}>{streak.bestStreak}d</Text>
              <Text style={styles.statDescription}>Melhor marca</Text>
            </View>
          </View>

          <View style={styles.preferenceRow}>
            <View style={styles.preferenceTextGroup}>
              <Text style={styles.preferenceLabel}>Lembrete noturno</Text>
              <Text style={styles.preferenceSub}>Alerta diário às 20:00 para manter a consistência da sequência.</Text>
            </View>
            <TouchableOpacity
              style={[styles.switchButton, isReminderOn && styles.switchButtonActive]}
              onPress={handleToggleReminder}
            >
              <View style={[styles.switchThumb, isReminderOn && styles.switchThumbActive]} />
            </TouchableOpacity>
          </View>

          <View style={styles.catalogSection}>
            <Text style={styles.catalogTitle}>Catálogo Musical</Text>
            <Text style={styles.catalogDesc}>
              {musics.length} {musics.length === 1 ? 'faixa cadastrada' : 'faixas cadastradas'} no seu acervo pessoal.
            </Text>
            <TouchableOpacity
              style={styles.catalogAddButton}
              onPress={() => setMusicModalVisible(true)}
            >
              <Ionicons name="search" size={15} color={PALETTE.cream} />
              <Text style={styles.catalogAddButtonText}>Buscar faixas online na API</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* BOTÃO FIXO DE NOVO REGISTRO */}
      {currentTab === 'feed' && (
        <TouchableOpacity
          style={styles.floatingAction}
          onPress={handleOpenNewRecord}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color="#ffffff" />
          <Text style={styles.floatingActionText}>Registrar hoje</Text>
        </TouchableOpacity>
      )}

      {/* NAVEGAÇÃO INFERIOR */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabBarItem} onPress={() => setCurrentTab('feed')}>
          <Ionicons
            name={currentTab === 'feed' ? 'book' : 'book-outline'}
            size={19}
            color={currentTab === 'feed' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'feed' && styles.tabBarLabelActive]}>
            Diário
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabBarItem} onPress={() => setCurrentTab('mural')}>
          <Ionicons
            name={currentTab === 'mural' ? 'grid' : 'grid-outline'}
            size={19}
            color={currentTab === 'mural' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'mural' && styles.tabBarLabelActive]}>
            Mural
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabBarItem} onPress={() => setCurrentTab('profile')}>
          <Ionicons
            name={currentTab === 'profile' ? 'person' : 'person-outline'}
            size={19}
            color={currentTab === 'profile' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'profile' && styles.tabBarLabelActive]}>
            Perfil
          </Text>
        </TouchableOpacity>
      </View>

      {/* MODAL: REGISTRAR DIA */}
      <Modal visible={recordModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>
                {editingRecord ? 'Editar Registro' : 'Registrar Música do Dia'}
              </Text>
              <TouchableOpacity onPress={() => setRecordModalVisible(false)}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              <Text style={styles.fieldLabel}>Data do Registro (AAAA-MM-DD)</Text>
              <TextInput
                style={styles.inputField}
                value={selectedDate}
                onChangeText={setSelectedDate}
                placeholder="AAAA-MM-DD"
                placeholderTextColor={PALETTE.textMuted}
              />

              <View style={styles.fieldLabelRow}>
                <Text style={styles.fieldLabel}>Faixa Escolhida</Text>
                <TouchableOpacity onPress={() => setMusicModalVisible(true)}>
                  <Text style={styles.fieldLink}>+ Buscar outra online</Text>
                </TouchableOpacity>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerTrackScroll}>
                {musics.map(m => {
                  const isSelected = m.id === selectedMusicId;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.pickerTrackItem, isSelected && styles.pickerTrackItemSelected]}
                      onPress={() => setSelectedMusicId(m.id)}
                    >
                      <Image source={{ uri: m.capa_url }} style={styles.pickerTrackThumb} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.pickerTrackTitle, isSelected && { color: PALETTE.cream }]} numberOfLines={1}>
                          {m.titulo}
                        </Text>
                        <Text style={styles.pickerTrackArtist} numberOfLines={1}>
                          {m.artista}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.fieldLabel}>Humor da Escuta</Text>
              <View style={styles.moodSelectorGrid}>
                {MOODS.map(m => {
                  const isSelected = selectedMood === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.moodSelectorItem, isSelected && styles.moodSelectorItemSelected]}
                      onPress={() => setSelectedMood(m)}
                    >
                      <Ionicons
                        name={MOOD_ICONS[m]}
                        size={14}
                        color={isSelected ? '#ffffff' : PALETTE.textSecondary}
                      />
                      <Text style={[styles.moodSelectorText, isSelected && styles.moodSelectorTextSelected]}>
                        {m}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Comentário / Reflexão (Opcional)</Text>
              <TextInput
                style={[styles.inputField, styles.inputFieldMultiline]}
                value={comment}
                onChangeText={setComment}
                placeholder="Por que essa faixa marcou seu dia hoje?"
                placeholderTextColor={PALETTE.textMuted}
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity style={styles.buttonSubmit} onPress={handleSaveRecord}>
                <Text style={styles.buttonSubmitText}>
                  {editingRecord ? 'Atualizar entrada' : 'Salvar no diário'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL: BUSCA ONLINE DE MÚSICA NA API */}
      <Modal visible={musicModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>Buscar Música Online (API)</Text>
              <TouchableOpacity onPress={() => setMusicModalVisible(false)}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
              <Text style={styles.fieldLabel}>Digite o nome da música ou artista:</Text>
              <View style={styles.apiSearchField}>
                <Ionicons name="search" size={16} color={PALETTE.textMuted} />
                <TextInput
                  style={styles.apiSearchInput}
                  placeholder="Ex: Coldplay, Matuê, Henrique e Juliano..."
                  placeholderTextColor={PALETTE.textMuted}
                  value={apiSearchQuery}
                  onChangeText={handleSearchMusicApi}
                  autoCorrect={false}
                />
                {isSearchingApi && <ActivityIndicator size="small" color={PALETTE.primary} />}
              </View>

              {apiSearchResults.length > 0 && (
                <View style={styles.apiResultContainer}>
                  <Text style={styles.apiResultNotice}>Toque para selecionar e registrar:</Text>
                  {apiSearchResults.map((res, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.apiResultRow}
                      onPress={() => handleSelectApiMusic(res)}
                    >
                      <Image source={{ uri: res.capa_url }} style={styles.apiResultThumb} />
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.apiResultSong} numberOfLines={1}>{res.titulo}</Text>
                        <Text style={styles.apiResultMeta} numberOfLines={1}>{res.artista} • {res.genero}</Text>
                      </View>
                      <Text style={styles.apiSelectBadge}>Selecionar</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={[styles.fieldLabel, { marginTop: 20 }]}>Ou cadastre manualmente:</Text>
              <TextInput
                style={styles.inputField}
                value={musicTitle}
                onChangeText={setMusicTitle}
                placeholder="Título da música *"
                placeholderTextColor={PALETTE.textMuted}
              />
              <TextInput
                style={[styles.inputField, { marginTop: 8 }]}
                value={musicArtist}
                onChangeText={setMusicArtist}
                placeholder="Artista / Banda *"
                placeholderTextColor={PALETTE.textMuted}
              />
              <TextInput
                style={[styles.inputField, { marginTop: 8 }]}
                value={musicGenre}
                onChangeText={setMusicGenre}
                placeholder="Gênero (opcional)"
                placeholderTextColor={PALETTE.textMuted}
              />
              <TextInput
                style={[styles.inputField, { marginTop: 8 }]}
                value={musicCover}
                onChangeText={setMusicCover}
                placeholder="URL da Capa (opcional)"
                placeholderTextColor={PALETTE.textMuted}
              />

              <TouchableOpacity style={[styles.buttonSubmit, { marginTop: 14 }]} onPress={handleSaveManualMusic}>
                <Text style={styles.buttonSubmitText}>Salvar música manual</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL: EDITAR PERFIL */}
      <Modal visible={profileModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>Dados do Usuário</Text>
              <TouchableOpacity onPress={() => setProfileModalVisible(false)}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
              <Text style={styles.fieldLabel}>Nome *</Text>
              <TextInput
                style={styles.inputField}
                value={profileName}
                onChangeText={setProfileName}
                placeholder="Seu nome"
                placeholderTextColor={PALETTE.textMuted}
              />

              <Text style={styles.fieldLabel}>E-mail *</Text>
              <TextInput
                style={styles.inputField}
                value={profileEmail}
                onChangeText={setProfileEmail}
                placeholder="nome@dominio.com"
                placeholderTextColor={PALETTE.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <TouchableOpacity style={styles.buttonSubmit} onPress={handleSaveProfile}>
                <Text style={styles.buttonSubmitText}>Salvar alterações</Text>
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
    backgroundColor: PALETTE.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.border,
  },
  headerMeta: {
    gap: 2,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: PALETTE.cream,
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 12,
    color: PALETTE.textMuted,
    fontWeight: '400',
  },
  streakIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: PALETTE.surface,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  streakDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PALETTE.accentStreak,
  },
  streakValue: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.cream,
    lineHeight: 15,
  },
  streakSub: {
    fontSize: 9,
    color: PALETTE.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tabContent: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.surface,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: PALETTE.cream,
    fontSize: 13,
  },
  genresRow: {
    marginBottom: 6,
  },
  genresContent: {
    paddingHorizontal: 16,
    gap: 6,
  },
  genreChip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  genreChipSelected: {
    backgroundColor: PALETTE.primarySoft,
    borderColor: PALETTE.primary,
  },
  genreChipText: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  genreChipTextSelected: {
    color: PALETTE.cream,
    fontWeight: '600',
  },
  feedScroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 90,
  },
  emptyFeed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 28,
  },
  emptyTitle: {
    color: PALETTE.cream,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 14,
    letterSpacing: -0.3,
  },
  emptyDesc: {
    color: PALETTE.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  actionButtonPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginTop: 18,
    gap: 6,
  },
  actionButtonPrimaryText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  feedEntry: {
    flexDirection: 'row',
    backgroundColor: PALETTE.surface,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    overflow: 'hidden',
  },
  coverThumbnail: {
    width: 95,
    height: '100%',
    minHeight: 115,
    backgroundColor: PALETTE.surfaceElevated,
  },
  entryDetails: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  entryDate: {
    color: PALETTE.textMuted,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  moodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    backgroundColor: PALETTE.surfaceElevated,
  },
  moodLabel: {
    color: PALETTE.textSecondary,
    fontSize: 10,
    fontWeight: '500',
  },
  trackTitle: {
    color: PALETTE.cream,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  trackArtist: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  entryComment: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 16,
    fontStyle: 'italic',
  },
  entryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 16,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textActionLabel: {
    fontSize: 11,
    color: PALETTE.textSecondary,
    fontWeight: '500',
  },
  subHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
  },
  subHeaderTitle: {
    color: PALETTE.cream,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subHeaderDesc: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  muralGrid: {
    paddingHorizontal: 16,
    paddingBottom: 85,
  },
  muralTile: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 4,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: PALETTE.surface,
    position: 'relative',
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  muralImage: {
    width: '100%',
    height: '100%',
  },
  muralMeta: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(12, 10, 13, 0.85)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  muralDateText: {
    color: PALETTE.cream,
    fontSize: 9,
    fontWeight: '600',
  },
  profileContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
    gap: 20,
  },
  profileIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.border,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PALETTE.primarySoft,
    borderWidth: 1,
    borderColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarInitial: {
    color: PALETTE.cream,
    fontSize: 18,
    fontWeight: '700',
  },
  profileIdentityTexts: {
    flex: 1,
  },
  profileUserName: {
    color: PALETTE.cream,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  profileUserEmail: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  profileEditButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  profileEditButtonText: {
    color: PALETTE.cream,
    fontSize: 12,
    fontWeight: '500',
  },
  statsPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: PALETTE.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  statMetric: {
    flex: 1,
    alignItems: 'center',
  },
  statMetricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: PALETTE.border,
  },
  statNumber: {
    color: PALETTE.cream,
    fontSize: 18,
    fontWeight: '700',
  },
  statDescription: {
    color: PALETTE.textMuted,
    fontSize: 10,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  preferenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: PALETTE.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    gap: 16,
  },
  preferenceTextGroup: {
    flex: 1,
  },
  preferenceLabel: {
    color: PALETTE.cream,
    fontSize: 13,
    fontWeight: '600',
  },
  preferenceSub: {
    color: PALETTE.textMuted,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  switchButton: {
    width: 38,
    height: 22,
    borderRadius: 11,
    backgroundColor: PALETTE.surfaceElevated,
    padding: 2,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  switchButtonActive: {
    backgroundColor: PALETTE.primary,
    borderColor: PALETTE.primary,
  },
  switchThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: PALETTE.textSecondary,
  },
  switchThumbActive: {
    backgroundColor: '#ffffff',
    alignSelf: 'flex-end',
  },
  catalogSection: {
    backgroundColor: PALETTE.surface,
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  catalogTitle: {
    color: PALETTE.cream,
    fontSize: 14,
    fontWeight: '600',
  },
  catalogDesc: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 4,
  },
  catalogAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.surfaceElevated,
    borderRadius: 6,
    paddingVertical: 10,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  catalogAddButtonText: {
    color: PALETTE.cream,
    fontSize: 12,
    fontWeight: '500',
  },
  floatingAction: {
    position: 'absolute',
    bottom: 74,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 24,
    gap: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 6,
  },
  floatingActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  tabBar: {
    height: 58,
    flexDirection: 'row',
    backgroundColor: PALETTE.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PALETTE.border,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabBarItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    width: 60,
  },
  tabBarLabel: {
    color: PALETTE.textMuted,
    fontSize: 10,
    marginTop: 3,
    fontWeight: '500',
  },
  tabBarLabelActive: {
    color: PALETTE.cream,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: PALETTE.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.borderSubtle,
  },
  modalHeading: {
    color: PALETTE.cream,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  fieldLabel: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 12,
    marginBottom: 6,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  fieldLink: {
    color: PALETTE.primary,
    fontSize: 11,
    fontWeight: '600',
  },
  inputField: {
    backgroundColor: PALETTE.bg,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: PALETTE.cream,
    fontSize: 13,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  inputFieldMultiline: {
    minHeight: 65,
    textAlignVertical: 'top',
  },
  pickerTrackScroll: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  pickerTrackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.bg,
    padding: 6,
    borderRadius: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    maxWidth: 160,
    gap: 8,
  },
  pickerTrackItemSelected: {
    borderColor: PALETTE.primary,
    backgroundColor: PALETTE.primarySoft,
  },
  pickerTrackThumb: {
    width: 32,
    height: 32,
    borderRadius: 4,
    backgroundColor: PALETTE.surfaceElevated,
  },
  pickerTrackTitle: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  pickerTrackArtist: {
    color: PALETTE.textMuted,
    fontSize: 10,
  },
  moodSelectorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  moodSelectorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.bg,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    gap: 5,
  },
  moodSelectorItemSelected: {
    backgroundColor: PALETTE.primarySoft,
    borderColor: PALETTE.primary,
  },
  moodSelectorText: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  moodSelectorTextSelected: {
    color: PALETTE.cream,
    fontWeight: '600',
  },
  buttonSubmit: {
    backgroundColor: PALETTE.primary,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonSubmitText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  apiSearchField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.bg,
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 40,
    borderWidth: 1,
    borderColor: PALETTE.border,
    gap: 8,
  },
  apiSearchInput: {
    flex: 1,
    color: PALETTE.cream,
    fontSize: 13,
  },
  apiResultContainer: {
    backgroundColor: PALETTE.bg,
    borderRadius: 6,
    marginTop: 8,
    padding: 6,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    maxHeight: 180,
  },
  apiResultNotice: {
    color: PALETTE.textMuted,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  apiResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.borderSubtle,
    gap: 8,
  },
  apiResultThumb: {
    width: 32,
    height: 32,
    borderRadius: 4,
    backgroundColor: PALETTE.surfaceElevated,
  },
  apiResultSong: {
    color: PALETTE.cream,
    fontSize: 12,
    fontWeight: '600',
  },
  apiResultMeta: {
    color: PALETTE.textMuted,
    fontSize: 10,
  },
  apiSelectBadge: {
    color: PALETTE.primary,
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 6,
  },
});
