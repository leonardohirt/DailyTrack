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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DataService } from './src/services/dataService';
import { DailyRecord, Music, User } from './src/types';
import { calculateStreak } from './src/utils/streak';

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

  // Formulário de Música
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [musicGenre, setMusicGenre] = useState('');
  const [musicCover, setMusicCover] = useState('');

  // Formulário de Perfil (Edição)
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');

  // Busca e Filtros
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [u, m, r] = await Promise.all([
        DataService.getCurrentUser(),
        DataService.getMusics(),
        DataService.getRecords(),
      ]);
      setCurrentUser(u);
      setProfileName(u?.nome || '');
      setProfileEmail(u?.email || '');
      setMusics(m);
      setRecords(r);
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
        capa_url: musicCover.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60',
      });

      setMusicTitle('');
      setMusicArtist('');
      setMusicGenre('');
      setMusicCover('');
      setMusicModalVisible(false);
      await loadData();
      setSelectedMusicId(created.id);
      Alert.alert('Sucesso', 'Música cadastrada com sucesso no catálogo!');
    } catch (e: any) {
      Alert.alert('Erro ao Salvar Música', e.message || 'Falha ao cadastrar música.');
    }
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

  // Filtro de registros
  const filteredRecords = records.filter(r => {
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
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* HEADER PRINCIPAL */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>DailyTrack 🎵</Text>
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
            <Ionicons name="search" size={18} color="#94a3b8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por música, artista ou humor..."
              placeholderTextColor="#64748b"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#94a3b8" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* LISTA DE REGISTROS (FEED) */}
          <FlatList
            data={filteredRecords}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="musical-notes-outline" size={56} color="#475569" />
                <Text style={styles.emptyText}>
                  {searchQuery ? 'Nenhum resultado para a busca' : 'Nenhum registro ainda'}
                </Text>
                <Text style={styles.emptySubtext}>
                  {searchQuery
                    ? `Nenhuma música encontrada contendo "${searchQuery}".`
                    : 'Cadastre sua primeira música e registre o seu dia para começar seu streak!'}
                </Text>
                {!searchQuery && (
                  <TouchableOpacity
                    style={styles.emptyButton}
                    onPress={() => setMusicModalVisible(true)}
                  >
                    <Ionicons name="add-circle-outline" size={18} color="#0f172a" />
                    <Text style={styles.emptyButtonText}>Cadastrar Primeira Música</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60' }}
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

                  {/* AÇÕES (EDITAR / EXCLUIR) */}
                  <View style={styles.cardActions}>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleOpenEditRecord(item)}>
                      <Ionicons name="pencil-outline" size={16} color="#38bdf8" />
                      <Text style={styles.actionBtnText}>Editar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteRecord(item)}>
                      <Ionicons name="trash-outline" size={16} color="#f43f5e" />
                      <Text style={[styles.actionBtnText, { color: '#f43f5e' }]}>Excluir</Text>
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
                <Ionicons name="grid-outline" size={48} color="#475569" />
                <Text style={styles.emptyText}>Mural Vazio</Text>
                <Text style={styles.emptySubtext}>Suas capas diárias aparecerão aqui conforme você for registrando suas músicas.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.muralItem} onPress={() => handleOpenEditRecord(item)}>
                <Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60' }}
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
              <Ionicons name="create-outline" size={14} color="#38bdf8" />
              <Text style={styles.editProfilePillText}>Editar Perfil e Email</Text>
            </TouchableOpacity>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{streak.totalDays}</Text>
                <Text style={styles.statLabel}>Dias Gravados</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: '#f97316' }]}>{streak.currentStreak}</Text>
                <Text style={styles.statLabel}>Streak Atual</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: '#38bdf8' }]}>{streak.bestStreak}</Text>
                <Text style={styles.statLabel}>Recorde Pessoal</Text>
              </View>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Regras de Negócio do Streak</Text>
            <Text style={styles.sectionDesc}>
              • O streak conta apenas por <Text style={{ fontWeight: 'bold', color: '#f8fafc' }}>dia</Text>.{'\n'}
              • Apenas <Text style={{ fontWeight: 'bold', color: '#f8fafc' }}>1 música por dia</Text> é permitida por usuário.{'\n'}
              • Dias consecutivos somam; um dia sem registrar reseta a sequência atual.{'\n'}
              • Seu maior streak já alcançado fica sempre salvo como <Text style={{ fontWeight: 'bold', color: '#f8fafc' }}>Recorde Pessoal</Text>.
            </Text>
            <TouchableOpacity style={styles.outlineButton} onPress={() => setMusicModalVisible(true)}>
              <Ionicons name="add-circle-outline" size={18} color="#38bdf8" />
              <Text style={styles.outlineButtonText}>Cadastrar Nova Música no Catálogo</Text>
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
            name={currentTab === 'feed' ? 'albums' : 'albums-outline'}
            size={22}
            color={currentTab === 'feed' ? '#38bdf8' : '#64748b'}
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
            color={currentTab === 'mural' ? '#38bdf8' : '#64748b'}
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
            color={currentTab === 'profile' ? '#38bdf8' : '#64748b'}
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
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Data do Registro */}
              <Text style={styles.inputLabel}>Data do Registro (AAAA-MM-DD):</Text>
              <TextInput
                style={styles.textInput}
                value={selectedDate}
                onChangeText={setSelectedDate}
                placeholder="Ex: 2026-11-29"
                placeholderTextColor="#64748b"
              />

              {/* Seletor de Música */}
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Música Escolhida:</Text>
                <TouchableOpacity onPress={() => setMusicModalVisible(true)}>
                  <Text style={styles.linkText}>+ Nova Música</Text>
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

              {/* Seletor de Humor */}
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

              {/* Comentário / Reflexão */}
              <Text style={styles.inputLabel}>Comentário / Reflexão:</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={comment}
                onChangeText={setComment}
                placeholder="Por que você escolheu essa música hoje? O que sentiu ao ouvir?"
                placeholderTextColor="#64748b"
                multiline
                numberOfLines={3}
              />

              {/* Botão de Salvar */}
              <TouchableOpacity style={styles.primaryButton} onPress={handleSaveRecord}>
                <Text style={styles.primaryButtonText}>
                  {editingRecord ? 'Atualizar Registro' : 'Salvar Música de Hoje'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL: CADASTRAR MÚSICA */}
      <Modal visible={musicModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Cadastrar Nova Música</Text>
              <TouchableOpacity onPress={() => setMusicModalVisible(false)}>
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Título da Música *</Text>
              <TextInput
                style={styles.textInput}
                value={musicTitle}
                onChangeText={setMusicTitle}
                placeholder="Ex: Hotel California"
                placeholderTextColor="#64748b"
              />

              <Text style={styles.inputLabel}>Artista / Banda *</Text>
              <TextInput
                style={styles.textInput}
                value={musicArtist}
                onChangeText={setMusicArtist}
                placeholder="Ex: Eagles"
                placeholderTextColor="#64748b"
              />

              <Text style={styles.inputLabel}>Gênero Musical</Text>
              <TextInput
                style={styles.textInput}
                value={musicGenre}
                onChangeText={setMusicGenre}
                placeholder="Ex: Classic Rock"
                placeholderTextColor="#64748b"
              />

              <Text style={styles.inputLabel}>URL da Capa do Álbum (Opcional)</Text>
              <TextInput
                style={styles.textInput}
                value={musicCover}
                onChangeText={setMusicCover}
                placeholder="https://..."
                placeholderTextColor="#64748b"
              />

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
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Nome Completo *</Text>
              <TextInput
                style={styles.textInput}
                value={profileName}
                onChangeText={setProfileName}
                placeholder="Seu nome"
                placeholderTextColor="#64748b"
              />

              <Text style={styles.inputLabel}>Endereço de Email (Único) *</Text>
              <TextInput
                style={styles.textInput}
                value={profileEmail}
                onChangeText={setProfileEmail}
                placeholder="exemplo@email.com"
                placeholderTextColor="#64748b"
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
    backgroundColor: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#f97316',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 6,
  },
  streakFire: {
    fontSize: 20,
  },
  streakNumber: {
    color: '#f97316',
    fontSize: 13,
    fontWeight: 'bold',
  },
  streakLabel: {
    color: '#94a3b8',
    fontSize: 10,
  },
  tabContent: {
    flex: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 40,
    color: '#f8fafc',
    fontSize: 14,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 80,
    paddingTop: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    color: '#cbd5e1',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 14,
  },
  emptySubtext: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 30,
    lineHeight: 18,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#38bdf8',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginTop: 18,
    gap: 6,
  },
  emptyButtonText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: 'bold',
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 14,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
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
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '500',
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#334155',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
  },
  moodEmoji: {
    fontSize: 12,
  },
  moodText: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '600',
  },
  musicTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: 'bold',
  },
  musicArtist: {
    color: '#38bdf8',
    fontSize: 13,
    marginTop: 2,
  },
  cardComment: {
    color: '#cbd5e1',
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
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeader: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: 'bold',
    marginHorizontal: 16,
    marginVertical: 14,
  },
  muralGrid: {
    paddingHorizontal: 12,
    paddingBottom: 80,
  },
  muralItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 4,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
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
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  muralDate: {
    color: '#f8fafc',
    fontSize: 10,
    fontWeight: '600',
  },
  muralMood: {
    fontSize: 10,
  },
  profileCard: {
    backgroundColor: '#1e293b',
    margin: 16,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#38bdf8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  profileName: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: 'bold',
  },
  profileEmail: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 2,
  },
  editProfilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0c4a6e',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
    marginTop: 8,
    gap: 4,
  },
  editProfilePillText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    width: '100%',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 16,
  },
  statBox: {
    alignItems: 'center',
  },
  statValue: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: 'bold',
  },
  statLabel: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#1e293b',
    marginHorizontal: 16,
    marginBottom: 80,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionTitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionDesc: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 6,
    lineHeight: 20,
  },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#38bdf8',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 16,
    gap: 8,
  },
  outlineButtonText: {
    color: '#38bdf8',
    fontSize: 14,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 80,
    backgroundColor: '#38bdf8',
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 6,
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    backgroundColor: '#1e293b',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  navItem: {
    alignItems: 'center',
  },
  navText: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
  },
  navTextActive: {
    color: '#38bdf8',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1e293b',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: 'bold',
  },
  inputLabel: {
    color: '#cbd5e1',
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
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '600',
  },
  textInput: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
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
    backgroundColor: '#0f172a',
    padding: 8,
    borderRadius: 10,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#334155',
    maxWidth: 180,
    gap: 8,
  },
  musicChipSelected: {
    borderColor: '#38bdf8',
    backgroundColor: '#0c4a6e',
  },
  musicChipCover: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  musicChipTitle: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 'bold',
  },
  musicChipArtist: {
    color: '#94a3b8',
    fontSize: 11,
  },
  musicChipTextSelected: {
    color: '#38bdf8',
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
    backgroundColor: '#0f172a',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 6,
  },
  moodOptionSelected: {
    backgroundColor: '#0c4a6e',
    borderColor: '#38bdf8',
  },
  moodOptionEmoji: {
    fontSize: 14,
  },
  moodOptionText: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  moodOptionTextSelected: {
    color: '#38bdf8',
    fontWeight: 'bold',
  },
  primaryButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 10,
  },
  primaryButtonText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
