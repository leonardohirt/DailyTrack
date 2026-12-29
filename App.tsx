import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Linking,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, AudioPlayer } from 'expo-audio';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { DataService } from './src/services/dataService';
import { DailyRecord, Music, User } from './src/types';
import { calculateStreak } from './src/utils/streak';
import { getLocalDateString } from './src/utils/date';
import { t, AppLanguage, getMonthNames, getWeekdays } from './src/utils/i18n';
import {
  calculateMoodStats,
  calculateGenreStats,
  buildMonthCalendar,
  getTopArtistAndActiveDay,
  getMonthlyComparison,
  getTopSongs,
} from './src/utils/stats';
import { calculateAchievements } from './src/utils/achievements';
import { refreshStreakWidget } from './src/widgets/widgetTaskHandler';
import { searchPublicMusics, PublicMusicResult } from './src/services/musicApi';
import { SpotifyService } from './src/services/spotifyService';
import { NotificationService } from './src/services/notificationService';
import { AnimatedFeedCard, AnimatedBar } from './src/components/AnimatedUI';
import { AuthService } from './src/services/authService';
import { SocialService } from './src/services/socialService';
import { FreezeService } from './src/services/freezeService';
import { SafeStorage } from './src/services/storage';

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
  const [currentTab, setCurrentTab] = useState<'feed' | 'mural' | 'foryou' | 'explore' | 'profile'>('feed');
  const [forYouTracks, setForYouTracks] = useState<PublicMusicResult[]>([]);
  const [forYouGenreFilter, setForYouGenreFilter] = useState<string>('ALL');
  const [forYouSubTab, setForYouSubTab] = useState<'music' | 'news'>('music');
  const [musicNews, setMusicNews] = useState<{ id: string; title: string; source: string; url: string; image: string }[]>([]);
  const [artistModalVisible, setArtistModalVisible] = useState(false);
  const [selectedArtistName, setSelectedArtistName] = useState('');
  const [artistTracks, setArtistTracks] = useState<PublicMusicResult[]>([]);
  const [artistBio, setArtistBio] = useState<{ extract?: string; description?: string; thumbnail?: string } | null>(null);
  const [loadingArtist, setLoadingArtist] = useState(false);

  const handleOpenArtistProfile = async (artistName: string) => {
    const clean = artistName.trim();
    if (!clean) return;
    setSelectedArtistName(clean);
    setArtistBio(null);
    setArtistModalVisible(true);
    setLoadingArtist(true);
    try {
      const wikiLang = appLanguage === 'en' ? 'en' : 'pt';
      const [results, wikiRes] = await Promise.all([
        searchPublicMusics(clean),
        fetch(`https://${wikiLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean)}`)
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setArtistTracks(results);
      if (wikiRes && wikiRes.extract) {
        setArtistBio({
          extract: wikiRes.extract,
          description: wikiRes.description,
          thumbnail: wikiRes.thumbnail?.source,
        });
      }
    } catch {
      setArtistTracks([]);
    } finally {
      setLoadingArtist(false);
    }
  };
  const [loadingForYou, setLoadingForYou] = useState(false);
  const [highlightMusicIds, setHighlightMusicIds] = useState<string[]>([]);
  const [highlightsModalVisible, setHighlightsModalVisible] = useState(false);
  const [profileSubTab, setProfileSubTab] = useState<'summary' | 'insights' | 'achievements'>('summary');
  const [achievementFilter, setAchievementFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<User[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [selectedPublicUser, setSelectedPublicUser] = useState<User | null>(null);
  const [publicUserRecords, setPublicUserRecords] = useState<DailyRecord[]>([]);
  const [loadingPublicUser, setLoadingPublicUser] = useState(false);
  const [muralMode, setMuralMode] = useState<'grid' | 'calendar'>('grid');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(null);
  const vinylSpinAnim = useRef(new Animated.Value(0)).current;
  const eqAnims = useRef([
    new Animated.Value(0.35),
    new Animated.Value(0.75),
    new Animated.Value(0.5),
    new Animated.Value(0.9),
  ]).current;

  useEffect(() => {
    fetch('https://www.reddit.com/r/Music/hot.json?limit=10')
      .then(res => res.json())
      .then(json => {
        const posts = (json?.data?.children || [])
          .map((c: any) => c.data)
          .filter((p: any) => p && !p.stickied && p.title)
          .slice(0, 8)
          .map((p: any) => ({
            id: p.id,
            title: p.title,
            source: p.domain || 'r/Music',
            url: p.url?.startsWith('http') ? p.url : `https://www.reddit.com${p.permalink}`,
            image:
              p.thumbnail && p.thumbnail.startsWith('http')
                ? p.thumbnail
                : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
          }));
        if (posts.length > 0) setMusicNews(posts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    stopAudioPreview();
  }, [currentTab]);

  useEffect(() => {
    if (!playingPreviewUrl) {
      vinylSpinAnim.stopAnimation();
      vinylSpinAnim.setValue(0);
      eqAnims.forEach(a => a.stopAnimation());
      return;
    }

    const spinLoop = Animated.loop(
      Animated.timing(vinylSpinAnim, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spinLoop.start();

    const eqLoops = eqAnims.map((anim, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 240 + idx * 70,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.25,
            duration: 220 + idx * 60,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      )
    );
    eqLoops.forEach(l => l.start());

    return () => {
      spinLoop.stop();
      eqLoops.forEach(l => l.stop());
    };
  }, [playingPreviewUrl, vinylSpinAnim, eqAnims]);
  const audioPlayerRef = useRef<AudioPlayer | null>(null);
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [musics, setMusics] = useState<Music[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Modais
  const [recordModalVisible, setRecordModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DailyRecord | null>(null);
  const [musicModalVisible, setMusicModalVisible] = useState(false);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [showManualMusicForm, setShowManualMusicForm] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [followersIds, setFollowersIds] = useState<string[]>([]);
  const [frozenDates, setFrozenDates] = useState<string[]>([]);
  const [canUseFreeze, setCanUseFreeze] = useState(false);
  const [connectionsModal, setConnectionsModal] = useState<{
    visible: boolean;
    title: string;
    users: User[];
    loading: boolean;
  }>({ visible: false, title: '', users: [], loading: false });
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [selectedMoodFilter, setSelectedMoodFilter] = useState<string | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [resetPasswordModalVisible, setResetPasswordModalVisible] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [feedbackModal, setFeedbackModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: 'error' | 'success' | 'info';
  }>({ visible: false, title: '', message: '', type: 'info' });
  const [deleteConfirmRecord, setDeleteConfirmRecord] = useState<DailyRecord | null>(null);
  const [deleteAccountConfirmVisible, setDeleteAccountConfirmVisible] = useState(false);
  const [storyRecord, setStoryRecord] = useState<DailyRecord | null>(null);
  const [storyTemplate, setStoryTemplate] = useState<'cover' | 'streak' | 'week'>('cover');
  const storyCardRef = useRef<any>(null);
  const [recapModalVisible, setRecapModalVisible] = useState(false);
  const recapCardRef = useRef<any>(null);
  const streakScale = useRef(new Animated.Value(1)).current;
  const fabScale = useRef(new Animated.Value(1)).current;
  const feedbackScale = useRef(new Animated.Value(0.92)).current;
  const starScales = useRef([1, 2, 3, 4, 5].map(() => new Animated.Value(1))).current;

  const showFeedback = (title: string, message: string, type: 'error' | 'success' | 'info' = 'info') => {
    feedbackScale.setValue(0.92);
    setFeedbackModal({ visible: true, title, message, type });
    Animated.spring(feedbackScale, { toValue: 1, friction: 6, useNativeDriver: true }).start();
  };

  // Formulário de Registro Diário
  const [selectedMusicId, setSelectedMusicId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateString());
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [recordTagsInput, setRecordTagsInput] = useState<string>('');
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
  const [isPrivateProfile, setIsPrivateProfile] = useState(false);
  const [appLanguage, setAppLanguage] = useState<AppLanguage>('pt');
  const [isSpotifyConnected, setIsSpotifyConnected] = useState(false);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [todayStr, setTodayStr] = useState(() => getLocalDateString());

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);

  const loadData = async () => {
    try {
      setLoading(true);
      const sessionUser = await AuthService.getActiveSessionUser();
      if (!sessionUser) {
        setIsLoggedIn(false);
        setLoading(false);
        return;
      }

      setIsLoggedIn(true);
      const [u, m, r, rem, spConn] = await Promise.all([
        DataService.getCurrentUser(),
        DataService.getMusics(),
        DataService.getRecords(),
        NotificationService.isReminderEnabled(),
        SpotifyService.isConnected(),
      ]);
      const [savedLang, savedPrivate] = await Promise.all([
        SafeStorage.getItem('@dailytrack_language'),
        SafeStorage.getItem('@dailytrack_private_profile'),
      ]);
      if (savedLang === 'en' || savedLang === 'pt') {
        setAppLanguage(savedLang);
      }
      setIsPrivateProfile(savedPrivate === 'true');
      setIsSpotifyConnected(spConn);
      if (u?.id) {
        const [fIds, flwIds, seenOnboarding, fDates, freezeAvail, savedHighlights] = await Promise.all([
          SocialService.getFollowingIds(u.id),
          SocialService.getFollowersIds(u.id),
          SafeStorage.getItem(`@dailytrack_onboarding_seen_${u.id}`),
          FreezeService.getFrozenDates(u.id),
          FreezeService.canUseFreezeThisMonth(u.id),
          SafeStorage.getItem(`@dailytrack_highlights_${u.id}`),
        ]);
        setFollowingIds(fIds);
        setFollowersIds(flwIds);
        setFrozenDates(fDates);
        setCanUseFreeze(freezeAvail);
        if (savedHighlights) {
          try {
            setHighlightMusicIds(JSON.parse(savedHighlights));
          } catch {
            setHighlightMusicIds([]);
          }
        }
        if (!seenOnboarding) {
          setOnboardingStep(0);
          setOnboardingVisible(true);
        }
      }
      setCurrentUser(u);
      setProfileName(u?.nome || '');
      setProfileEmail(u?.email || '');
      setMusics(m);
      setRecords(r);
      setIsReminderOn(rem);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const checkRecovery = async (url?: string | null) => {
      if (!url) return;
      if (url.includes('error=') || url.includes('error_description=')) {
        showFeedback(
          appLanguage === 'en' ? 'Expired link' : 'Link expirado',
          appLanguage === 'en'
            ? 'This password reset link is invalid or expired. Please request a new one.'
            : 'Este link de recuperação é inválido ou expirou. Solicite um novo e-mail.',
          'error'
        );
        return;
      }
      const ok = await AuthService.handleRecoveryUrl(url);
      if (ok) {
        setResetPasswordModalVisible(true);
      }
    };
    Linking.getInitialURL().then(checkRecovery).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => checkRecovery(url));
    const timer = setInterval(() => {
      const currentDay = getLocalDateString();
      setTodayStr(prev => {
        if (prev !== currentDay) {
          loadData();
          return currentDay;
        }
        return prev;
      });
    }, 60000);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const streak = calculateStreak(records, new Date(), frozenDates);
  const moodStats = calculateMoodStats(records).slice(0, 3);
  const genreStats = calculateGenreStats(records).slice(0, 3);
  const { topArtist, mostActiveDay } = getTopArtistAndActiveDay(records);
  const monthlyComparison = getMonthlyComparison(records);
  const topSongs = getTopSongs(records).slice(0, 3);
  const achievements = calculateAchievements(records, streak, appLanguage);
  const onThisDayMemory = records.find(
    r => r.data.slice(5) === todayStr.slice(5) && r.data !== todayStr
  );
  const monthNames = getMonthNames(appLanguage);
  const calendarData = buildMonthCalendar(records, calendarMonth.year, calendarMonth.month);

  const stopAudioPreview = () => {
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.remove();
      } catch {
        // ignore cleanup errors
      }
      audioPlayerRef.current = null;
    }
    setPlayingPreviewUrl(null);
  };

  const handleTogglePreview = (previewUrl?: string) => {
    if (!previewUrl) return;
    if (playingPreviewUrl === previewUrl) {
      stopAudioPreview();
      return;
    }
    stopAudioPreview();
    try {
      const player = createAudioPlayer({ uri: previewUrl });
      audioPlayerRef.current = player;
      setPlayingPreviewUrl(previewUrl);
      player.play();
    } catch {
      showFeedback('Áudio indisponível', 'Não foi possível reproduzir o preview desta faixa.');
      setPlayingPreviewUrl(null);
    }
  };

  useEffect(() => {
    return () => stopAudioPreview();
  }, []);

  const handleAuthSubmit = async () => {
    setAuthLoading(true);
    try {
      const user =
        authMode === 'login'
          ? await AuthService.signIn(authEmail, authPassword)
          : await AuthService.signUp(authName, authEmail, authPassword);
      setCurrentUser(user);
      setProfileName(user.nome);
      setProfileEmail(user.email);
      setIsLoggedIn(true);
      setAuthModalVisible(false);
      setAuthPassword('');
      await loadData();
      showFeedback('Sucesso', authMode === 'login' ? 'Login realizado!' : 'Conta criada com sucesso!');
    } catch (e: any) {
      showFeedback('Erro na autenticação', e.message || 'Tente novamente.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await DataService.syncOfflineQueue().catch(() => {});
    const pending = await DataService.getOfflineQueue();
    if (pending.length > 0) {
      showFeedback(
        'Registros pendentes',
        `Você tem ${pending.length} registro(s) salvo(s) offline. Conecte-se à internet antes de sair para não perdê-los.`,
        'info'
      );
      return;
    }
    await AuthService.signOut();
    await refreshStreakWidget();
    setSettingsModalVisible(false);
    setIsLoggedIn(false);
    showFeedback('Sessão encerrada', 'Você saiu da sua conta.');
  };

  const handlePickAvatar = async () => {
    if (!currentUser) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showFeedback('Permissão necessária', 'Autorize o acesso à galeria para escolher sua foto de perfil.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const avatarDataUri = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;
        const updated = await DataService.saveUser({
          ...currentUser,
          avatar_url: avatarDataUri,
        });
        setCurrentUser(updated);
      }
    } catch {
      showFeedback('Erro', 'Não foi possível selecionar a imagem.');
    }
  };

  const musicSearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userSearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchUsers = (query: string) => {
    setUserSearchQuery(query);
    if (userSearchTimeoutRef.current) clearTimeout(userSearchTimeoutRef.current);
    if (!query.trim()) {
      setUserSearchResults([]);
      return;
    }
    setIsSearchingUsers(true);
    userSearchTimeoutRef.current = setTimeout(async () => {
      const results = await DataService.searchUsers(query);
      setUserSearchResults(results.filter(u => u.id !== currentUser?.id));
      setIsSearchingUsers(false);
    }, 300);
  };

  const handleOpenPublicUser = async (user: User) => {
    setSelectedPublicUser(user);
    setLoadingPublicUser(true);
    const recs = await DataService.getUserPublicRecords(user.id);
    setPublicUserRecords(recs);
    setLoadingPublicUser(false);
  };

  const hasRegisteredToday = records.some(r => r.data === todayStr);

  useEffect(() => {
    if (hasRegisteredToday) {
      Animated.sequence([
        Animated.timing(streakScale, { toValue: 1.1, duration: 160, useNativeDriver: true }),
        Animated.spring(streakScale, { toValue: 1, friction: 4, useNativeDriver: true }),
      ]).start();
    }
  }, [hasRegisteredToday]);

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
      showFeedback('Atenção', e.message || 'Erro ao processar música.');
    }
  };

  const handleOpenNewRecord = () => {
    if (hasRegisteredToday) {
      const todayRec = records.find(r => r.data === todayStr);
      if (todayRec) {
        handleOpenEditRecord(todayRec);
      } else {
        showFeedback(
          'Registro de Hoje Concluído',
          'Você já escolheu a sua música de hoje. Cada dia conta uma única vez para a sua linha do tempo.',
          'info'
        );
      }
      return;
    }

    setEditingRecord(null);
    setSelectedMusicId('');
    setSelectedDate(todayStr);
    setSelectedMood('Reflexivo');
    setSelectedRating(0);
    setRecordTagsInput('');
    setComment('');
    setShowManualMusicForm(false);
    setMusicModalVisible(true);
  };

  const handleOpenEditRecord = (rec: DailyRecord) => {
    setEditingRecord(rec);
    setSelectedDate(rec.data);
    setSelectedMood(rec.humor);
    setSelectedRating(rec.avaliacao || 0);
    setRecordTagsInput(rec.tags ? rec.tags.join(', ') : '');
    setComment(rec.comentario || '');
    setSelectedMusicId(rec.musica_id);
    setRecordModalVisible(true);
  };

  const handleSaveRecord = async () => {
    if (!selectedMusicId) {
      showFeedback('Atenção', 'Selecione uma faixa para vincular ao registro.');
      return;
    }

    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      showFeedback('Formato Inválido', 'A data deve seguir o formato AAAA-MM-DD.');
      return;
    }

    if (selectedDate > todayStr) {
      showFeedback('Data Futura', 'O diário reflete o momento presente ou passado. Datas futuras não são permitidas.');
      return;
    }

    const duplicate = records.find(r => r.data === selectedDate && r.id !== editingRecord?.id);
    if (duplicate) {
      showFeedback(
        'Data Já Preenchida',
        selectedDate === todayStr
          ? 'Você já tem uma música registrada para hoje. Edite a entrada atual pela lista.'
          : `Já existe um registro em ${selectedDate}. Cada dia aceita apenas uma faixa.`
      );
      return;
    }

    if (isSavingRecord) return;
    setIsSavingRecord(true);
    try {
      const parsedTags = recordTagsInput
        .split(',')
        .map(t => t.trim())
        .filter(Boolean);

      await DataService.saveRecord({
        id: editingRecord?.id,
        usuario_id: currentUser?.id || 'b007e197-ed43-4128-b923-f86395207654',
        musica_id: selectedMusicId,
        data: selectedDate,
        humor: selectedMood,
        comentario: comment,
        avaliacao: selectedRating > 0 ? selectedRating : undefined,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });

      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      setRecordModalVisible(false);
      await NotificationService.skipTodayReminderIfLogged();
      await loadData();
      const latestRecords = await DataService.getRecords();
      const prevUnlocked = new Set(achievements.filter(a => a.unlocked).map(a => a.id));
      const nextStreak = calculateStreak(latestRecords, new Date(), frozenDates);
      const nextUnlocked = calculateAchievements(latestRecords, nextStreak).find(
        a => a.unlocked && !prevUnlocked.has(a.id)
      );
      if (nextUnlocked) {
        showFeedback('Nova Conquista Desbloqueada!', `${nextUnlocked.title}: ${nextUnlocked.description}`, 'success');
      } else {
        showFeedback('Música do Dia Registrada!', 'Sua entrada foi salva com sucesso no Diário e no Mural Visual.');
      }
    } catch (e: any) {
      showFeedback('Erro ao Salvar', e.message || 'Não foi possível salvar o registro.');
    } finally {
      setIsSavingRecord(false);
    }
  };

  const handleDeleteRecord = (record: DailyRecord) => {
    setDeleteConfirmRecord(record);
  };

  const confirmDeleteRecord = async () => {
    if (!deleteConfirmRecord) return;
    const target = deleteConfirmRecord;
    setDeleteConfirmRecord(null);
    await DataService.deleteRecord(target.id);
    await loadData();
    await refreshStreakWidget();
  };

  const handleSaveManualMusic = async () => {
    if (!musicTitle.trim()) {
      showFeedback('Campo Obrigatório', 'Informe o título da faixa.');
      return;
    }
    if (!musicArtist.trim()) {
      showFeedback('Campo Obrigatório', 'Informe o nome do artista ou banda.');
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
      showFeedback('Erro ao Cadastrar', e.message || 'Falha ao salvar faixa.');
    }
  };

  const handleShareRecord = (record: DailyRecord) => {
    setStoryRecord(record);
  };

  const handleShareStoryImage = async () => {
    if (!storyRecord) return;
    if (Platform.OS === 'web') {
      await Share.share({
        message: `${storyRecord.musica?.titulo} — ${storyRecord.musica?.artista}\nData: ${storyRecord.data} • Humor: ${storyRecord.humor}\nRegistrado no DailyTrack (${streak.currentStreak}d)`,
      }).catch(() => {});
      return;
    }
    try {
      if (!storyCardRef.current) return;
      const uri = await captureRef(storyCardRef, {
        format: 'png',
        quality: 1,
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Compartilhar no Instagram Stories',
        });
      } else {
        showFeedback('Compartilhamento indisponível', 'Seu dispositivo não suporta compartilhamento de imagem.');
      }
    } catch {
      showFeedback('Erro ao gerar imagem', 'Não foi possível capturar o card para compartilhamento.');
    }
  };

  const handleToggleReminder = async () => {
    const updated = await NotificationService.toggleReminder();
    setIsReminderOn(updated);
    showFeedback(
      updated ? 'Lembrete Diário Ativado' : 'Lembrete Desativado',
      updated
        ? 'Notificação diária configurada para as 20:00 para manter sua sequência.'
        : 'Os lembretes diários foram desativados.',
      updated ? 'success' : 'info'
    );
  };

  const handleSelectReminderTime = async (time: string) => {
    setReminderTime(time);
    await NotificationService.setReminderTime(time);
    showFeedback('Horário atualizado', `Lembrete diário configurado para as ${time}.`, 'success');
  };

  const handleExportDataLGPD = async () => {
    try {
      const payload = JSON.stringify(
        {
          exportado_em: new Date().toISOString(),
          usuario: currentUser,
          musicas: musics,
          registros: records,
        },
        null,
        2
      );
      await Share.share({
        message: payload,
        title: 'DailyTrack - Exportação de Dados (LGPD)',
      });
    } catch {
      showFeedback('Erro', 'Não foi possível exportar seus dados.');
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleteAccountConfirmVisible(false);
    setSettingsModalVisible(false);
    if (currentUser?.id) {
      await DataService.deleteAccountData(currentUser.id);
    }
    await AuthService.signOut();
    setIsLoggedIn(false);
    showFeedback('Conta excluída', 'Seus dados foram removidos deste dispositivo e do servidor.');
  };

  const handleOpenConnections = async (type: 'following' | 'followers') => {
    const ids = type === 'following' ? followingIds : followersIds;
    const title = type === 'following' ? 'Seguindo' : 'Seguidores';
    setConnectionsModal({ visible: true, title, users: [], loading: true });
    const users = await SocialService.getUsersByIds(ids);
    setConnectionsModal({ visible: true, title, users, loading: false });
  };

  const handleCloseOnboarding = async () => {
    setOnboardingVisible(false);
    if (currentUser?.id) {
      await SafeStorage.setItem(`@dailytrack_onboarding_seen_${currentUser.id}`, 'true');
    }
    if (records.length === 0) {
      setMusicModalVisible(true);
    }
  };

  const loadForYouRecommendations = async () => {
    if (records.length === 0) {
      setForYouTracks([]);
      return;
    }
    setLoadingForYou(true);
    try {
      const highRated = records.filter(r => (r.avaliacao || 0) >= 4 && r.musica?.artista);
      const artistPool = new Set<string>();
      for (const r of highRated) {
        if (r.musica?.artista) artistPool.add(r.musica.artista);
      }
      for (const r of records) {
        if (r.musica?.artista && artistPool.size < 3) {
          artistPool.add(r.musica.artista);
        }
      }
      if (artistPool.size === 0 && genreStats[0]?.genero) {
        artistPool.add(genreStats[0].genero);
      }

      const seeds = Array.from(artistPool).slice(0, 3);
      const batches = await Promise.all(seeds.map(seed => searchPublicMusics(seed)));
      const registeredTitles = new Set(records.map(r => r.musica?.titulo?.toLowerCase()));

      const uniqueTracks = new Map<string, PublicMusicResult>();
      for (const list of batches) {
        for (const tItem of list) {
          const key = `${tItem.titulo.toLowerCase()}__${tItem.artista.toLowerCase()}`;
          if (!registeredTitles.has(tItem.titulo.toLowerCase()) && !uniqueTracks.has(key)) {
            uniqueTracks.set(key, tItem);
          }
        }
      }

      let finalTracks = Array.from(uniqueTracks.values()).slice(0, 15);
      if (finalTracks.length === 0) {
        const fallback = await searchPublicMusics('Pop');
        finalTracks = fallback.filter(t => !registeredTitles.has(t.titulo.toLowerCase())).slice(0, 12);
      }
      setForYouTracks(finalTracks);
    } catch {
      setForYouTracks([]);
    } finally {
      setLoadingForYou(false);
    }
  };

  const handleOpenStreaming = async (titulo?: string, artista?: string) => {
    if (!titulo) return;
    const query = encodeURIComponent(`${titulo} ${artista || ''}`.trim());
    const spotifyUrl = `https://open.spotify.com/search/${query}`;
    await Linking.openURL(spotifyUrl).catch(() => {
      showFeedback('Erro', 'Não foi possível abrir o link de streaming.');
    });
  };

  const handleSaveProfile = async () => {
    if (!profileName.trim()) {
      showFeedback('Campo Obrigatório', 'O nome não pode estar vazio.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(profileEmail.trim())) {
      showFeedback('Email Inválido', 'Insira um endereço de e-mail no formato nome@dominio.com.');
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
      showFeedback('Erro ao Atualizar', e.message || 'Falha ao atualizar dados de usuário.');
    }
  };

  const filteredRecords = records.filter(r => {
    if (selectedGenres.length > 0) {
      const musicGenre = r.musica?.genero || '';
      if (!selectedGenres.includes(musicGenre)) return false;
    }
    if (selectedMoodFilter && r.humor !== selectedMoodFilter) {
      return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.musica?.titulo.toLowerCase().includes(q) ||
      r.musica?.artista.toLowerCase().includes(q) ||
      r.humor.toLowerCase().includes(q) ||
      (r.musica?.genero && r.musica.genero.toLowerCase().includes(q)) ||
      (r.tags && r.tags.some(t => t.toLowerCase().includes(q)))
    );
  });

  const formatShortDatePt = (isoDate: string) => {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return `${parseInt(parts[2], 10)} ${months[parseInt(parts[1], 10) - 1] || parts[1]}`;
  };

  const formatLongDatePt = (isoDate?: string) => {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const months = [
      'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
    ];
    return `${parseInt(parts[2], 10)} de ${months[parseInt(parts[1], 10) - 1] || parts[1]} de ${parts[0]}`;
  };

  const nextAchievement = achievements.find(a => !a.unlocked) || null;

  const formatDisplayDate = (isoDate: string) => {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const day = parseInt(parts[2], 10);
    const month = months[parseInt(parts[1], 10) - 1];
    return `${day} ${month} ${parts[0]}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color={PALETTE.primary} />
      </SafeAreaView>
    );
  }

  if (!isLoggedIn) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 22 }}
        >
          <View style={styles.authHero}>
            <Image
              source={require('./assets/icon.png')}
              style={{ width: 64, height: 64, borderRadius: 16, marginBottom: 12 }}
            />
            <Text style={styles.authBrandTitle}>DailyTrack</Text>
            <Text style={styles.authBrandSubtitle}>
              {authMode === 'login'
                ? t(appLanguage, 'loginSubtitle')
                : t(appLanguage, 'signupSubtitle')}
            </Text>
          </View>

          <View style={styles.authCard}>
            <View style={styles.authTabRow}>
              <TouchableOpacity
                style={[styles.authTabBtn, authMode === 'login' && styles.authTabBtnActive]}
                onPress={() => setAuthMode('login')}
              >
                <Text style={[styles.authTabText, authMode === 'login' && styles.authTabTextActive]}>
                  Entrar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.authTabBtn, authMode === 'signup' && styles.authTabBtnActive]}
                onPress={() => setAuthMode('signup')}
              >
                <Text style={[styles.authTabText, authMode === 'signup' && styles.authTabTextActive]}>
                  Criar conta
                </Text>
              </TouchableOpacity>
            </View>

            {authMode === 'signup' && (
              <>
                <Text style={styles.fieldLabel}>Nome *</Text>
                <TextInput
                  style={[styles.inputField, { marginBottom: 12 }]}
                  value={authName}
                  onChangeText={setAuthName}
                  placeholder="Como quer ser chamado"
                  placeholderTextColor={PALETTE.textMuted}
                />
              </>
            )}

            <Text style={styles.fieldLabel}>E-mail *</Text>
            <TextInput
              style={[styles.inputField, { marginBottom: 12 }]}
              value={authEmail}
              onChangeText={setAuthEmail}
              placeholder="seu.email@exemplo.com"
              placeholderTextColor={PALETTE.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.fieldLabel}>Senha *</Text>
            <TextInput
              style={styles.inputField}
              value={authPassword}
              onChangeText={setAuthPassword}
              placeholder="Mínimo 6 caracteres"
              placeholderTextColor={PALETTE.textMuted}
              secureTextEntry
            />

            <TouchableOpacity
              style={[styles.buttonSubmit, { marginTop: 20, opacity: authLoading ? 0.6 : 1 }]}
              onPress={handleAuthSubmit}
              disabled={authLoading}
            >
              <Text style={styles.buttonSubmitText}>
                {authLoading ? '...' : authMode === 'login' ? t(appLanguage, 'enterDiary') : t(appLanguage, 'createAndEnter')}
              </Text>
            </TouchableOpacity>

            {authMode === 'login' && (
              <TouchableOpacity
                style={{ marginTop: 14, alignItems: 'center' }}
                onPress={async () => {
                  try {
                    await AuthService.resetPassword(authEmail);
                    showFeedback(
                      'E-mail enviado',
                      'Se existir uma conta com esse e-mail, você receberá um link para redefinir sua senha.',
                      'success'
                    );
                  } catch (e: any) {
                    showFeedback('Recuperar senha', e.message || 'Informe seu e-mail acima.', 'info');
                  }
                }}
              >
                <Text style={{ color: PALETTE.textSecondary, fontSize: 12 }}>
                  Esqueci minha senha
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar hidden={true} />

      {/* CABEÇALHO EDITORIAL */}
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text style={styles.brandTitle}>DailyTrack</Text>
          <Text style={styles.brandSubtitle}>
            {hasRegisteredToday ? t(appLanguage, 'todayDone') : t(appLanguage, 'todayPending')}
          </Text>
        </View>

        {/* METRICA DE STREAK */}
        <View
          style={[
            styles.streakIndicator,
            {
              borderColor: 'rgba(229, 90, 79, 0.55)',
              backgroundColor: 'rgba(229, 90, 79, 0.14)',
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 7,
              shadowColor: PALETTE.primary,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 4,
            },
          ]}
        >
          <Ionicons
            name="flame"
            size={18}
            color={PALETTE.primary}
            style={{ marginRight: 2 }}
          />
          <View>
            <Text style={[styles.streakValue, { color: PALETTE.cream }]}>
              {streak.currentStreak}d
            </Text>
            <Text style={styles.streakSub}>{t(appLanguage, 'streakLabel')}</Text>
          </View>
        </View>
      </View>

      {/* ABA 1: DIÁRIO (FEED) */}
      {currentTab === 'feed' && (
        <View style={styles.tabContent}>
          {!hasRegisteredToday && streak.currentStreak > 0 && (
            <View
              style={{
                marginHorizontal: 18,
                marginBottom: 12,
                backgroundColor: PALETTE.surfaceElevated,
                borderRadius: 12,
                borderLeftWidth: 4,
                borderLeftColor: PALETTE.primary,
                paddingVertical: 12,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: PALETTE.cream, fontSize: 13, fontWeight: '700' }}>
                  {t(appLanguage, 'streakAtRisk')}
                </Text>
                <Text style={{ color: PALETTE.textMuted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                  {appLanguage === 'en'
                    ? `${streak.currentStreak}d streak active`
                    : `${streak.currentStreak} dias seguidos ativos`}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.85}
                style={{
                  backgroundColor: PALETTE.primary,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 8,
                }}
                onPress={handleOpenNewRecord}
              >
                <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                  {appLanguage === 'en' ? 'Log now' : 'Registrar agora'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          {/* BARRA DE PESQUISA */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={16} color={PALETTE.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder={t(appLanguage, 'searchPlaceholder')}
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

          {streak.currentStreak === 0 && streak.totalDays > 0 && !hasRegisteredToday && (
            <View
              style={{
                marginHorizontal: 18,
                marginBottom: 12,
                backgroundColor: PALETTE.surfaceElevated,
                borderRadius: 12,
                borderLeftWidth: 4,
                borderLeftColor: PALETTE.primary,
                paddingVertical: 12,
                paddingHorizontal: 14,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: PALETTE.cream, fontSize: 13, fontWeight: '700' }}>
                    {t(appLanguage, 'restartStreakTitle')}
                  </Text>
                  <Text style={{ color: PALETTE.textMuted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                    {appLanguage === 'en'
                      ? `${streak.totalDays} entries • ${streak.bestStreak}d record`
                      : `${streak.totalDays} registros • recorde ${streak.bestStreak}d`}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={{
                    backgroundColor: PALETTE.primary,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 8,
                  }}
                  onPress={handleOpenNewRecord}
                >
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                    {appLanguage === 'en' ? 'Log now' : 'Registrar agora'}
                  </Text>
                </TouchableOpacity>
              </View>
              {canUseFreeze && currentUser?.id && (
                <TouchableOpacity
                  style={[styles.catalogAddButton, { marginTop: 10, borderColor: PALETTE.primary }]}
                  onPress={async () => {
                    try {
                      const updated = await FreezeService.useFreezeForYesterday(currentUser.id);
                      setFrozenDates(updated);
                      setCanUseFreeze(false);
                      showFeedback('Streak Freeze ativado', 'O dia de ontem foi protegido! Registre hoje para continuar sua sequência.', 'success');
                    } catch (e: any) {
                      showFeedback('Streak Freeze', e.message || 'Indisponível este mês.');
                    }
                  }}
                >
                  <Ionicons name="snow-outline" size={14} color={PALETTE.primary} />
                  <Text style={[styles.catalogAddButtonText, { color: PALETTE.primary }]}>
                    Usar Streak Freeze (1/mês)
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {onThisDayMemory && (
            <TouchableOpacity
              style={[styles.catalogSection, { marginHorizontal: 18, marginBottom: 12, padding: 12 }]}
              onPress={() => handleOpenEditRecord(onThisDayMemory)}
            >
              <Text style={[styles.insightSubTitle, { color: PALETTE.primary, marginBottom: 4 }]}>
                Neste dia ({onThisDayMemory.data.slice(0, 4)})
              </Text>
              <Text style={styles.apiResultSong} numberOfLines={1}>
                {onThisDayMemory.musica?.titulo} — {onThisDayMemory.musica?.artista}
              </Text>
            </TouchableOpacity>
          )}

          {/* FILTRO DE GÊNEROS */}
          {availableGenres.length > 0 && (
            <View style={[styles.genresRow, { marginHorizontal: 18, overflow: 'hidden' }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.genresContent, { paddingHorizontal: 0, paddingRight: 4 }]}>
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
            renderItem={({ item }) => {
              const previewUrl = (item.musica as any)?.preview_url as string | undefined;
              const isPlayingThis = Boolean(previewUrl && playingPreviewUrl === previewUrl);
              return (
              <View style={[styles.feedEntry, isPlayingThis && { borderColor: PALETTE.primary }]}>
                <View style={{ position: 'relative', width: 98, minHeight: 122, backgroundColor: PALETTE.surfaceElevated }}>
                  <Image
                    source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                    style={styles.coverThumbnail}
                  />
                  {item.musica && (
                    <TouchableOpacity
                      style={[
                        styles.previewPlayBtn,
                        {
                          position: 'absolute',
                          right: 6,
                          bottom: 6,
                          marginRight: 0,
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: isPlayingThis ? PALETTE.primary : 'rgba(18, 16, 22, 0.85)',
                        },
                      ]}
                      onPress={async () => {
                        if (previewUrl) {
                          handleTogglePreview(previewUrl);
                          return;
                        }
                        try {
                          const results = await searchPublicMusics(`${item.musica?.titulo || ''} ${item.musica?.artista || ''}`);
                          const match = results.find(r => r.preview_url);
                          if (match?.preview_url) {
                            (item.musica as any).preview_url = match.preview_url;
                            handleTogglePreview(match.preview_url);
                          } else {
                            showFeedback(
                              appLanguage === 'en' ? 'Preview unavailable' : 'Prévia indisponível',
                              appLanguage === 'en' ? 'No audio preview found for this track.' : 'Nenhuma prévia de áudio encontrada para esta faixa.'
                            );
                          }
                        } catch {
                          showFeedback(
                            appLanguage === 'en' ? 'Preview unavailable' : 'Prévia indisponível',
                            appLanguage === 'en' ? 'Could not load audio preview.' : 'Não foi possível carregar a prévia.'
                          );
                        }
                      }}
                    >
                      <Ionicons
                        name={isPlayingThis ? 'stop' : 'play'}
                        size={13}
                        color={PALETTE.cream}
                      />
                    </TouchableOpacity>
                  )}
                </View>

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
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => item.musica?.artista && handleOpenArtistProfile(item.musica.artista)}
                  >
                    <Text style={[styles.trackArtist, { textDecorationLine: 'underline' }]} numberOfLines={1}>
                      {item.musica?.artista} {item.musica?.genero ? `— ${item.musica.genero}` : ''}
                    </Text>
                  </TouchableOpacity>

                  {item.comentario ? (
                    <Text style={styles.entryComment} numberOfLines={3}>
                      {item.comentario}
                    </Text>
                  ) : null}

                  {(Boolean(item.avaliacao) || (item.tags && item.tags.length > 0)) && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, marginBottom: 4 }}>
                      {Boolean(item.avaliacao) && (
                        <View style={styles.genreChip}>
                          <Text style={styles.genreChipText}>★ {item.avaliacao}/5</Text>
                        </View>
                      )}
                      {item.tags?.map((tag, tIdx) => (
                        <View key={tIdx} style={styles.genreChip}>
                          <Text style={styles.genreChipText}>#{tag}</Text>
                        </View>
                      ))}
                    </View>
                  )}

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
              );
            }}
          />
        </View>
      )}

      {/* ABA 2: MURAL VISUAL */}
      {currentTab === 'mural' && (
        <View style={styles.tabContent}>
          <View style={styles.subHeader}>
            <View style={styles.muralHeaderRow}>
              <View>
                <Text style={styles.subHeaderTitle}>{t(appLanguage, 'visualMural')}</Text>
                <Text style={styles.subHeaderDesc}>
                  {records.length} {records.length === 1 ? 'capa diária registrada' : 'capas diárias registradas'}
                </Text>
              </View>
              <View style={styles.muralToggleGroup}>
                <TouchableOpacity
                  style={[styles.muralToggleBtn, muralMode === 'grid' && styles.muralToggleBtnActive]}
                  onPress={() => setMuralMode('grid')}
                >
                  <Ionicons name="grid-outline" size={14} color={muralMode === 'grid' ? PALETTE.cream : PALETTE.textMuted} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.muralToggleBtn, muralMode === 'calendar' && styles.muralToggleBtnActive]}
                  onPress={() => setMuralMode('calendar')}
                >
                  <Ionicons name="calendar-outline" size={14} color={muralMode === 'calendar' ? PALETTE.cream : PALETTE.textMuted} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {muralMode === 'calendar' ? (
            <ScrollView contentContainerStyle={styles.calendarContainer}>
              <View style={styles.calendarNav}>
                <TouchableOpacity
                  onPress={() =>
                    setCalendarMonth(prev =>
                      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  style={styles.calendarNavBtn}
                >
                  <Ionicons name="chevron-back" size={18} color={PALETTE.cream} />
                </TouchableOpacity>
                <Text style={styles.calendarMonthTitle}>
                  {monthNames[calendarMonth.month]} {calendarMonth.year}
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    setCalendarMonth(prev =>
                      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  style={styles.calendarNavBtn}
                >
                  <Ionicons name="chevron-forward" size={18} color={PALETTE.cream} />
                </TouchableOpacity>
              </View>

              <View style={styles.calendarWeekRow}>
                {getWeekdays(appLanguage).map((d, i) => (
                  <Text key={i} style={styles.calendarWeekLabel}>{d}</Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {Array.from({ length: calendarData.leadingEmptyDays }).map((_, idx) => (
                  <View key={`empty-${idx}`} style={styles.calendarCellEmpty} />
                ))}
                {calendarData.days.map(cell => (
                  <TouchableOpacity
                    key={cell.dateStr}
                    style={[styles.calendarCell, cell.hasRecord && styles.calendarCellFilled]}
                    disabled={!cell.record}
                    onPress={() => cell.record && handleOpenEditRecord(cell.record)}
                  >
                    <Text style={[styles.calendarDayText, cell.hasRecord && styles.calendarDayTextFilled]}>
                      {cell.day}
                    </Text>
                    {cell.hasRecord && <View style={styles.calendarDot} />}
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          ) : (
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
            renderItem={({ item }) => {
              const previewUrl = (item.musica as any)?.preview_url as string | undefined;
              const isPlayingThis = Boolean(previewUrl && playingPreviewUrl === previewUrl);
              const spinRotate = vinylSpinAnim.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '360deg'],
              });
              return (
              <TouchableOpacity
                style={[styles.muralTile, isPlayingThis && { borderColor: PALETTE.primary, alignItems: 'center', justifyContent: 'center' }]}
                onPress={() => handleOpenEditRecord(item)}
                activeOpacity={0.8}
              >
                <Animated.Image
                  source={{ uri: item.musica?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }}
                  style={[
                    styles.muralImage,
                    isPlayingThis && {
                      width: '86%',
                      height: '86%',
                      borderRadius: 999,
                      transform: [{ rotate: spinRotate }],
                    },
                  ]}
                />
                {isPlayingThis && (
                  <View
                    style={{
                      position: 'absolute',
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: PALETTE.bg,
                      borderWidth: 2,
                      borderColor: PALETTE.primary,
                    }}
                  />
                )}
                {item.musica && (
                  <TouchableOpacity
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: isPlayingThis ? PALETTE.primary : 'rgba(18, 16, 22, 0.85)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    onPress={async () => {
                      if (previewUrl) {
                        handleTogglePreview(previewUrl);
                        return;
                      }
                      try {
                        const results = await searchPublicMusics(`${item.musica?.titulo || ''} ${item.musica?.artista || ''}`);
                        const match = results.find(r => r.preview_url);
                        if (match?.preview_url) {
                          (item.musica as any).preview_url = match.preview_url;
                          handleTogglePreview(match.preview_url);
                        } else {
                          showFeedback(
                            appLanguage === 'en' ? 'Preview unavailable' : 'Prévia indisponível',
                            appLanguage === 'en' ? 'No audio preview found for this track.' : 'Nenhuma prévia de áudio encontrada para esta faixa.'
                          );
                        }
                      } catch {
                        showFeedback(
                          appLanguage === 'en' ? 'Preview unavailable' : 'Prévia indisponível',
                          appLanguage === 'en' ? 'Could not load audio preview.' : 'Não foi possível carregar a prévia.'
                        );
                      }
                    }}
                  >
                    <Ionicons
                      name={isPlayingThis ? 'stop' : 'play'}
                      size={11}
                      color={PALETTE.cream}
                    />
                  </TouchableOpacity>
                )}
                <View style={styles.muralMeta}>
                  <Text style={styles.muralDateText}>{formatShortDatePt(item.data)}</Text>
                  <Ionicons name={MOOD_ICONS[item.humor] || 'ellipse-outline'} size={10} color="#fff" />
                </View>
              </TouchableOpacity>
              );
            }}
          />
          )}
        </View>
      )}

      {/* ABA PARA VOCÊ */}
      {currentTab === 'foryou' && (
        <View style={styles.tabContent}>
          <View style={styles.subHeader}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subHeaderTitle}>{t(appLanguage, 'forYouTitle')}</Text>
                <Text style={styles.subHeaderDesc}>
                  {t(appLanguage, 'forYouSubtitle')}
                </Text>
              </View>
              <TouchableOpacity style={styles.profileEditButton} onPress={loadForYouRecommendations}>
                <Ionicons name="refresh" size={15} color={PALETTE.cream} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.authTabRow, { marginHorizontal: 18, marginBottom: 12 }]}>
            <TouchableOpacity
              style={[styles.authTabBtn, forYouSubTab === 'music' && styles.authTabBtnActive]}
              onPress={() => setForYouSubTab('music')}
            >
              <Text style={[styles.authTabText, forYouSubTab === 'music' && styles.authTabTextActive]}>
                {appLanguage === 'en' ? 'Music' : 'Músicas'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.authTabBtn, forYouSubTab === 'news' && styles.authTabBtnActive]}
              onPress={() => setForYouSubTab('news')}
            >
              <Text style={[styles.authTabText, forYouSubTab === 'news' && styles.authTabTextActive]}>
                {appLanguage === 'en' ? 'News' : 'Notícias'}
              </Text>
            </TouchableOpacity>
          </View>

          {forYouSubTab === 'news' ? (
            <FlatList
              data={
                musicNews.length > 0
                  ? musicNews
                  : [
                      {
                        id: 'news-fallback-1',
                        source: 'BILLBOARD',
                        title: appLanguage === 'en' ? 'Albums & tracks shaping the week' : 'Álbuns e faixas que estão dominando a semana',
                        url: 'https://www.billboard.com/charts/hot-100/',
                        image: forYouTracks[0]?.capa_url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
                      },
                      {
                        id: 'news-fallback-2',
                        source: 'PITCHFORK',
                        title: appLanguage === 'en' ? 'Latest album reviews & music news' : 'Últimas resenhas de álbuns e notícias da música',
                        url: 'https://pitchfork.com/news/',
                        image: forYouTracks[1]?.capa_url || 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&auto=format&fit=crop&q=80',
                      },
                      {
                        id: 'news-fallback-3',
                        source: 'ROLLING STONE',
                        title: appLanguage === 'en' ? 'Trending artists & live releases' : 'Artistas em alta e lançamentos ao vivo',
                        url: 'https://www.rollingstone.com/music/',
                        image: forYouTracks[2]?.capa_url || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
                      },
                    ]
              }
              keyExtractor={item => item.id}
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 100, gap: 12 }}
              renderItem={({ item: news }) => (
                <TouchableOpacity
                  activeOpacity={news.url ? 0.85 : 1}
                  onPress={() => news.url && Linking.openURL(news.url).catch(() => {})}
                  style={{
                    backgroundColor: PALETTE.surface,
                    borderRadius: 16,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: PALETTE.borderSubtle,
                  }}
                >
                  <Image
                    source={{ uri: news.image }}
                    style={{ width: '100%', height: 150, backgroundColor: PALETTE.surfaceElevated }}
                  />
                  <View style={{ padding: 14 }}>
                    <Text style={{ color: PALETTE.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 }}>
                      {news.source.toUpperCase()}
                    </Text>
                    <Text style={{ color: PALETTE.cream, fontSize: 15, fontWeight: '700', marginBottom: 4 }} numberOfLines={2}>
                      {news.title}
                    </Text>
                    <Text style={{ color: PALETTE.textMuted, fontSize: 12 }}>
                      {appLanguage === 'en' ? 'Tap to read full music news' : 'Toque para ler a notícia completa'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          ) : loadingForYou ? (
            <ActivityIndicator size="large" color={PALETTE.primary} style={{ marginTop: 40 }} />
          ) : forYouTracks.length === 0 ? (
            <View style={styles.emptyFeed}>
              <Ionicons name="sparkles-outline" size={32} color={PALETTE.textMuted} />
              <Text style={styles.emptyTitle}>
                {records.length === 0
                  ? appLanguage === 'en' ? 'Log your first song' : 'Registre sua primeira música'
                  : appLanguage === 'en' ? 'No suggestions right now' : 'Nenhuma sugestão no momento'}
              </Text>
              <Text style={styles.emptyDesc}>
                {records.length === 0
                  ? appLanguage === 'en'
                    ? 'Once you log and rate tracks, we will show recommendations tailored to your taste.'
                    : 'Assim que você registrar e avaliar faixas, mostraremos recomendações alinhadas ao seu gosto.'
                  : appLanguage === 'en'
                    ? 'Tap the refresh button above to fetch new tracks.'
                    : 'Toque no botão de atualizar acima para buscar novas faixas.'}
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 18, gap: 8, marginBottom: 16 }}
              >
                {['ALL', ...Array.from(new Set(forYouTracks.map(t => t.genero?.trim()).filter(Boolean)))].map(g => {
                  const active = forYouGenreFilter === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      style={[styles.genreChip, active && styles.genreChipSelected]}
                      onPress={() => setForYouGenreFilter(g)}
                    >
                      <Text style={[styles.genreChipText, active && styles.genreChipTextSelected]}>
                        {g === 'ALL' ? (appLanguage === 'en' ? 'All' : 'Todos') : g}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {Object.entries(
                forYouTracks
                  .filter(t => forYouGenreFilter === 'ALL' || (t.genero?.trim() || '') === forYouGenreFilter)
                  .reduce<Record<string, typeof forYouTracks>>((acc, track) => {
                    const key = track.genero?.trim() || (appLanguage === 'en' ? 'Recommended' : 'Recomendadas');
                    if (!acc[key]) acc[key] = [];
                    acc[key].push(track);
                    return acc;
                  }, {})
              ).map(([genreName, tracks]) => (
                <View key={genreName} style={{ marginBottom: 22 }}>
                  <Text
                    style={{
                      color: PALETTE.cream,
                      fontSize: 16,
                      fontWeight: '700',
                      paddingHorizontal: 18,
                      marginBottom: 10,
                    }}
                  >
                    {genreName}
                  </Text>
                  <FlatList
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    data={tracks}
                    keyExtractor={(item, idx) => `${genreName}_${item.titulo}_${idx}`}
                    contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}
                    renderItem={({ item }) => {
                      const isPlayingThis = Boolean(item.preview_url && playingPreviewUrl === item.preview_url);
                      const spinRotate = vinylSpinAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '360deg'],
                      });
                      return (
                      <TouchableOpacity
                        style={{
                          width: 146,
                          backgroundColor: PALETTE.surface,
                          borderRadius: 16,
                          padding: 10,
                          borderWidth: 1,
                          borderColor: isPlayingThis ? PALETTE.primary : PALETTE.borderSubtle,
                        }}
                        onPress={() => {
                          stopAudioPreview();
                          handleSelectApiMusic(item);
                        }}
                      >
                        <View style={{ position: 'relative', marginBottom: 8, alignItems: 'center', justifyContent: 'center' }}>
                          <Animated.Image
                            source={{ uri: item.capa_url }}
                            style={{
                              width: '100%',
                              height: 126,
                              borderRadius: isPlayingThis ? 63 : 12,
                              backgroundColor: PALETTE.surfaceElevated,
                              transform: isPlayingThis ? [{ rotate: spinRotate }] : [],
                            }}
                          />
                          {isPlayingThis && (
                            <View
                              style={{
                                position: 'absolute',
                                width: 22,
                                height: 22,
                                borderRadius: 11,
                                backgroundColor: PALETTE.bg,
                                borderWidth: 2,
                                borderColor: PALETTE.primary,
                              }}
                            />
                          )}
                          {isPlayingThis && (
                            <View
                              style={{
                                position: 'absolute',
                                left: 6,
                                bottom: 6,
                                flexDirection: 'row',
                                alignItems: 'flex-end',
                                gap: 3,
                                backgroundColor: 'rgba(18, 16, 22, 0.85)',
                                paddingHorizontal: 6,
                                paddingVertical: 5,
                                borderRadius: 8,
                                height: 24,
                              }}
                            >
                              {eqAnims.map((anim, i) => (
                                <Animated.View
                                  key={i}
                                  style={{
                                    width: 3,
                                    height: 14,
                                    borderRadius: 2,
                                    backgroundColor: PALETTE.primary,
                                    transform: [{ scaleY: anim }],
                                  }}
                                />
                              ))}
                            </View>
                          )}
                          {item.preview_url && (
                            <TouchableOpacity
                              style={[
                                styles.previewPlayBtn,
                                {
                                  position: 'absolute',
                                  right: 6,
                                  bottom: 6,
                                  marginRight: 0,
                                  backgroundColor: isPlayingThis ? PALETTE.primary : 'rgba(18, 16, 22, 0.85)',
                                },
                              ]}
                              onPress={() => handleTogglePreview(item.preview_url)}
                            >
                              <Ionicons
                                name={isPlayingThis ? 'stop' : 'play'}
                                size={14}
                                color={PALETTE.cream}
                              />
                            </TouchableOpacity>
                          )}
                        </View>
                        <Text style={[styles.apiResultSong, { fontSize: 13 }]} numberOfLines={1}>
                          {item.titulo}
                        </Text>
                        <Text style={[styles.apiResultMeta, { fontSize: 11 }]} numberOfLines={1}>
                          {item.artista}
                        </Text>
                      </TouchableOpacity>
                      );
                    }}
                  />
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* ABA 3: EXPLORAR USUÁRIOS */}
      {currentTab === 'explore' && (
        <View style={styles.tabContent}>
          {selectedPublicUser ? (
            <>
              <View style={styles.subHeader}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 6 }}
                  onPress={() => {
                    setSelectedPublicUser(null);
                    setPublicUserRecords([]);
                  }}
                >
                  <Ionicons name="arrow-back" size={18} color={PALETTE.primary} />
                  <Text style={{ color: PALETTE.primary, fontSize: 13, fontWeight: '600' }}>
                    Voltar para busca
                  </Text>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subHeaderTitle}>Mural de {selectedPublicUser.nome}</Text>
                    <Text style={styles.subHeaderDesc}>
                      {publicUserRecords.length} {publicUserRecords.length === 1 ? 'música postada' : 'músicas postadas'} •{' '}
                      {calculateStreak(publicUserRecords).currentStreak}d de sequência
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.profileEditButton,
                      followingIds.includes(selectedPublicUser.id) && { borderColor: PALETTE.primary },
                    ]}
                    onPress={async () => {
                      if (!currentUser?.id) return;
                      const nowFollowing = await SocialService.toggleFollow(currentUser.id, selectedPublicUser.id);
                      setFollowingIds(prev =>
                        nowFollowing
                          ? [...prev, selectedPublicUser.id]
                          : prev.filter(id => id !== selectedPublicUser.id)
                      );
                    }}
                  >
                    <Text
                      style={[
                        styles.profileEditButtonText,
                        followingIds.includes(selectedPublicUser.id) && { color: PALETTE.primary },
                      ]}
                    >
                      {followingIds.includes(selectedPublicUser.id) ? 'Seguindo' : 'Seguir'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {loadingPublicUser ? (
                <ActivityIndicator size="large" color={PALETTE.primary} style={{ marginTop: 40 }} />
              ) : (
              <FlatList
                  data={publicUserRecords}
                  numColumns={3}
                  keyExtractor={item => item.id}
                  contentContainerStyle={styles.muralGrid}
                  ListEmptyComponent={
                    <View style={styles.emptyFeed}>
                      <Ionicons name="musical-notes-outline" size={32} color={PALETTE.textMuted} />
                      <Text style={styles.emptyTitle}>Nenhuma música postada</Text>
                      <Text style={styles.emptyDesc}>Este usuário ainda não registrou músicas no mural.</Text>
                    </View>
                  }
                  renderItem={({ item }) => (
                    <View style={styles.muralTile}>
                      <Image
                        source={{
                          uri:
                            item.musica?.capa_url ||
                            'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
                        }}
                        style={styles.muralImage}
                      />
                      <View style={styles.muralMeta}>
                        <Text style={styles.muralDateText}>{item.data.slice(5)}</Text>
                        <Ionicons name={MOOD_ICONS[item.humor] || 'ellipse-outline'} size={10} color="#fff" />
                      </View>
                    </View>
                  )}
                />
              )}
            </>
          ) : (
            <View style={{ flex: 1, paddingHorizontal: 18 }}>
              <View style={[styles.subHeader, { paddingHorizontal: 0 }]}>
                <Text style={styles.subHeaderTitle}>{t(appLanguage, 'exploreTitle')}</Text>
                <Text style={styles.subHeaderDesc}>{t(appLanguage, 'exploreSubtitle')}</Text>
              </View>

              <View style={[styles.searchContainer, { marginHorizontal: 0, marginBottom: 14 }]}>
                <Ionicons name="search" size={16} color={PALETTE.textMuted} style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.searchInput}
                  value={userSearchQuery}
                  onChangeText={handleSearchUsers}
                  placeholder={t(appLanguage, 'explorePlaceholder')}
                  placeholderTextColor={PALETTE.textMuted}
                  autoCapitalize="none"
                />
                {isSearchingUsers && <ActivityIndicator size="small" color={PALETTE.primary} />}
              </View>

              <FlatList
                data={userSearchResults}
                keyExtractor={item => item.id}
                ListEmptyComponent={
                  <View style={styles.emptyFeed}>
                    <Ionicons name="people-outline" size={32} color={PALETTE.textMuted} />
                    <Text style={styles.emptyTitle}>
                      {userSearchQuery.trim()
                        ? appLanguage === 'en' ? 'No users found' : 'Nenhum usuário encontrado'
                        : t(appLanguage, 'exploreEmptyTitle')}
                    </Text>
                    <Text style={styles.emptyDesc}>
                      {userSearchQuery.trim()
                        ? appLanguage === 'en' ? 'Try searching for another name.' : 'Tente buscar por outro nome.'
                        : t(appLanguage, 'exploreEmptyDesc')}
                    </Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.apiResultRow, { paddingVertical: 12 }]}
                    onPress={() => handleOpenPublicUser(item)}
                  >
                    <View style={[styles.profileAvatar, { width: 40, height: 40, borderRadius: 20, marginRight: 12 }]}>
                      <Text style={[styles.profileAvatarInitial, { fontSize: 16 }]}>
                        {item.nome ? item.nome.charAt(0).toUpperCase() : 'U'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.apiResultSong}>{item.nome}</Text>
                      <Text style={styles.apiResultMeta}>Perfil público do DailyTrack</Text>
                    </View>
                    <Text style={styles.apiSelectBadge}>Ver mural</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          )}
        </View>
      )}

      {/* ABA 4: PERFIL */}
      {currentTab === 'profile' && (
        <ScrollView style={styles.tabContent} contentContainerStyle={styles.profileContainer}>
          <View style={styles.profileIdentity}>
            <TouchableOpacity
              style={[
                styles.profileAvatar,
                {
                  borderWidth: 2,
                  borderColor: PALETTE.primary,
                  shadowColor: PALETTE.primary,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.55,
                  shadowRadius: 12,
                  elevation: 8,
                },
              ]}
              onPress={handlePickAvatar}
              activeOpacity={0.8}
            >
              {currentUser?.avatar_url ? (
                <Image
                  source={{ uri: currentUser.avatar_url }}
                  style={{ width: '100%', height: '100%', borderRadius: 28 }}
                />
              ) : (
                <Text style={styles.profileAvatarInitial}>
                  {currentUser?.nome ? currentUser.nome.charAt(0).toUpperCase() : 'U'}
                </Text>
              )}
              <View style={styles.avatarCameraBadge}>
                <Ionicons name="camera" size={10} color={PALETTE.cream} />
              </View>
            </TouchableOpacity>
            <View style={styles.profileIdentityTexts}>
              <Text style={styles.profileUserName}>{currentUser?.nome || 'Usuário'}</Text>
              <Text style={styles.profileUserEmail}>
                Diário Musical • {streak.totalDays} {streak.totalDays === 1 ? 'registro' : 'registros'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.profileEditButton}
              onPress={() => setProfileModalVisible(true)}
            >
              <Text style={styles.profileEditButtonText}>{t(appLanguage, 'editBtn')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.profileEditButton, { paddingHorizontal: 10 }]}
              onPress={() =>
                Share.share({
                  message: `Meu perfil no DailyTrack (${currentUser?.nome || 'Usuário'}): ${streak.currentStreak}d de sequência ativa • ${streak.bestStreak}d de recorde • ${streak.totalDays} músicas registradas!`,
                }).catch(() => {})
              }
            >
              <Ionicons name="share-social-outline" size={16} color={PALETTE.cream} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.profileEditButton, { paddingHorizontal: 10 }]}
              onPress={() => setSettingsModalVisible(true)}
            >
              <Ionicons name="settings-outline" size={16} color={PALETTE.cream} />
            </TouchableOpacity>
          </View>

          <View style={styles.statsPanel}>
            <View style={styles.statMetric}>
              <Text style={styles.statNumber}>{streak.totalDays}</Text>
              <Text style={styles.statDescription}>{t(appLanguage, 'daysSaved')}</Text>
            </View>
            <View style={styles.statMetricDivider} />
            <View style={styles.statMetric}>
              <Text style={[styles.statNumber, { color: PALETTE.primary }]}>{streak.currentStreak}d</Text>
              <Text style={styles.statDescription}>
                {hasRegisteredToday ? t(appLanguage, 'todayCompleted') : t(appLanguage, 'activeStreak')}
              </Text>
            </View>
            <View style={styles.statMetricDivider} />
            <View style={styles.statMetric}>
              <Text style={styles.statNumber}>{streak.bestStreak}d</Text>
              <Text style={styles.statDescription}>{t(appLanguage, 'bestStreak')}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <TouchableOpacity
              style={[styles.catalogAddButton, { flex: 1 }]}
              onPress={() => handleOpenConnections('following')}
            >
              <Text style={styles.catalogAddButtonText}>{followingIds.length} {t(appLanguage, 'following')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.catalogAddButton, { flex: 1 }]}
              onPress={() => handleOpenConnections('followers')}
            >
              <Text style={styles.catalogAddButtonText}>{followersIds.length} {t(appLanguage, 'followers')}</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.insightsSection, { marginBottom: 14 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.catalogTitle}>
                {appLanguage === 'en' ? 'Highlights' : 'Destaques'} ({highlightMusicIds.length}/3)
              </Text>
              <TouchableOpacity onPress={() => setHighlightsModalVisible(true)}>
                <Text style={styles.apiSelectBadge}>
                  {appLanguage === 'en' ? 'Choose' : 'Escolher'}
                </Text>
              </TouchableOpacity>
            </View>
            {highlightMusicIds.length === 0 ? (
              <TouchableOpacity onPress={() => setHighlightsModalVisible(true)}>
                <Text style={styles.catalogDesc}>
                  {appLanguage === 'en'
                    ? 'Tap Choose to feature up to 3 songs you have logged.'
                    : 'Toque em Escolher para destacar até 3 músicas que você já registrou.'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {highlightMusicIds.map(mId => {
                  const m = records.find(r => r.musica?.id === mId)?.musica || musics.find(x => x.id === mId);
                  if (!m) return null;
                  return (
                    <View key={m.id} style={{ flex: 1, alignItems: 'center' }}>
                      <Image
                        source={{ uri: m.capa_url }}
                        style={{ width: '100%', aspectRatio: 1, borderRadius: 10, marginBottom: 6 }}
                      />
                      <Text style={styles.apiResultSong} numberOfLines={1}>{m.titulo}</Text>
                      <Text style={styles.apiResultMeta} numberOfLines={1}>{m.artista}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <View style={[styles.authTabRow, { marginBottom: 16 }]}>
            <TouchableOpacity
              style={[styles.authTabBtn, profileSubTab === 'summary' && styles.authTabBtnActive]}
              onPress={() => setProfileSubTab('summary')}
            >
              <Text style={[styles.authTabText, profileSubTab === 'summary' && styles.authTabTextActive]}>
                {t(appLanguage, 'summary')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.authTabBtn, profileSubTab === 'insights' && styles.authTabBtnActive]}
              onPress={() => setProfileSubTab('insights')}
            >
              <Text style={[styles.authTabText, profileSubTab === 'insights' && styles.authTabTextActive]}>
                {t(appLanguage, 'insights')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.authTabBtn, profileSubTab === 'achievements' && styles.authTabBtnActive]}
              onPress={() => setProfileSubTab('achievements')}
            >
              <Text style={[styles.authTabText, profileSubTab === 'achievements' && styles.authTabTextActive]}>
                {t(appLanguage, 'achievements')} ({achievements.filter(a => a.unlocked).length}/{achievements.length})
              </Text>
            </TouchableOpacity>
          </View>

          {profileSubTab === 'insights' ? (
            <View style={styles.insightsSection}>
              <Text style={styles.catalogTitle}>Insights & Evolução</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.insightSubTitle}>Este mês</Text>
                  <Text style={styles.statNumber}>{monthlyComparison.currentMonthCount}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.insightSubTitle}>Mês anterior</Text>
                  <Text style={styles.statNumber}>{monthlyComparison.previousMonthCount}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.insightSubTitle}>Variação</Text>
                  <Text style={[styles.statNumber, { color: PALETTE.primary }]}>
                    {monthlyComparison.delta >= 0 ? `+${monthlyComparison.delta}` : monthlyComparison.delta}
                  </Text>
                </View>
              </View>

              {topSongs.length > 0 && (
                <View style={{ marginBottom: 14 }}>
                  <Text style={styles.insightSubTitle}>Músicas mais registradas</Text>
                  {topSongs.map((s, idx) => (
                    <Text key={idx} style={[styles.apiResultMeta, { marginTop: 4 }]}>
                      {idx + 1}. {s.titulo} — {s.artista} ({s.count}x)
                    </Text>
                  ))}
                </View>
              )}

              <TouchableOpacity
                style={styles.catalogAddButton}
                onPress={() => setRecapModalVisible(true)}
              >
                <Ionicons name="share-social-outline" size={15} color={PALETTE.cream} />
                <Text style={styles.catalogAddButtonText}>{t(appLanguage, 'shareRecap')}</Text>
              </TouchableOpacity>
            </View>
          ) : profileSubTab === 'summary' ? (
            <>
              <TouchableOpacity
                style={[styles.catalogAddButton, { marginBottom: 16 }]}
                onPress={() => setCurrentTab('mural')}
              >
                <Ionicons name="calendar-outline" size={15} color={PALETTE.cream} />
                <Text style={styles.catalogAddButtonText}>Ver histórico completo</Text>
              </TouchableOpacity>

              {records.length === 0 ? (
                <View style={styles.insightsSection}>
                  <Text style={styles.catalogTitle}>Sem registros ainda</Text>
                  <Text style={styles.catalogDesc}>
                    Registre sua primeira música do dia no Diário para desbloquear suas estatísticas e conquistas.
                  </Text>
                </View>
              ) : (
                <View style={styles.insightsSection}>
                  <Text style={styles.catalogTitle}>{t(appLanguage, 'musicalSummary')}</Text>
                  {records.length < 3 ? (
                    <Text style={[styles.catalogDesc, { marginTop: 6 }]}>
                      Dados insuficientes — registre pelo menos 3 dias para visualizar sua distribuição de humores e gêneros.
                    </Text>
                  ) : (
                    <>
              {(topArtist || mostActiveDay) && (
                <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, marginBottom: 6 }}>
                  {topArtist && (
                    <View style={{ flex: 1 }}>
                      <Text style={styles.insightSubTitle}>{t(appLanguage, 'topArtist')}</Text>
                      <Text style={styles.apiResultSong} numberOfLines={1}>{topArtist}</Text>
                    </View>
                  )}
                  {mostActiveDay && (
                    <View style={{ flex: 1 }}>
                      <Text style={styles.insightSubTitle}>{t(appLanguage, 'mostActiveDay')}</Text>
                      <Text style={styles.apiResultSong}>{mostActiveDay}</Text>
                    </View>
                  )}
                </View>
              )}
              {moodStats.length > 0 && (
                <View style={styles.insightBlock}>
                  <Text style={styles.insightSubTitle}>{t(appLanguage, 'frequentMoods')}</Text>
                  {moodStats.map(m => (
                    <View key={m.humor} style={styles.insightRow}>
                      <Text style={styles.insightLabel}>{m.humor}</Text>
                      <View style={styles.insightBarBg}>
                        <AnimatedBar percentage={m.percentage} color={PALETTE.primary} />
                      </View>
                      <Text style={styles.insightPct}>{m.percentage}%</Text>
                    </View>
                  ))}
                </View>
              )}
              {genreStats.length > 0 && (
                <View style={[styles.insightBlock, { marginTop: 12 }]}>
                  <Text style={styles.insightSubTitle}>Gêneros mais ouvidos</Text>
                  {genreStats.map(g => (
                    <View key={g.genero} style={styles.insightRow}>
                      <Text style={styles.insightLabel} numberOfLines={1}>{g.genero}</Text>
                      <View style={styles.insightBarBg}>
                        <AnimatedBar percentage={g.percentage} color={PALETTE.cream} />
                      </View>
                      <Text style={styles.insightPct}>{g.percentage}%</Text>
                    </View>
                  ))}
                </View>
              )}
                    </>
                  )}
            </View>
          )}
            </>
          ) : (
          <View style={styles.insightsSection}>
            <Text style={styles.catalogTitle}>{t(appLanguage, 'achievements')}</Text>
            <Text style={styles.catalogDesc}>
              {appLanguage === 'en'
                ? `${achievements.filter(a => a.unlocked).length} of ${achievements.length} badges unlocked.`
                : `${achievements.filter(a => a.unlocked).length} de ${achievements.length} medalhas desbloqueadas.`}
            </Text>
            {nextAchievement && (
              <View style={[styles.catalogSection, { marginTop: 10, borderColor: PALETTE.primary }]}>
                <Text style={[styles.insightSubTitle, { color: PALETTE.primary, marginBottom: 2 }]}>
                  Próxima conquista
                </Text>
                <Text style={styles.achievementTitle}>{nextAchievement.title}</Text>
                <Text style={styles.achievementDesc}>
                  {nextAchievement.description} • {nextAchievement.progressLabel}
                </Text>
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {[
                { key: 'all' as const, label: appLanguage === 'en' ? 'All' : 'Todas' },
                { key: 'unlocked' as const, label: appLanguage === 'en' ? 'Unlocked' : 'Desbloqueadas' },
                { key: 'locked' as const, label: appLanguage === 'en' ? 'Locked' : 'Bloqueadas' },
              ].map(f => (
                <TouchableOpacity
                  key={f.key}
                  accessibilityRole="button"
                  accessibilityLabel={f.label}
                  style={[
                    styles.genreChip,
                    achievementFilter === f.key && styles.genreChipSelected,
                    { flex: 1, alignItems: 'center' },
                  ]}
                  onPress={() => setAchievementFilter(f.key)}
                >
                  <Text
                    style={[
                      styles.genreChipText,
                      achievementFilter === f.key && styles.genreChipTextSelected,
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.achievementsGrid}>
              {achievements
                .filter(b =>
                  achievementFilter === 'all'
                    ? true
                    : achievementFilter === 'unlocked'
                      ? b.unlocked
                      : !b.unlocked
                )
                .map(badge => (
                <View
                  key={badge.id}
                  style={[styles.achievementCard, !badge.unlocked && styles.achievementCardLocked]}
                >
                  <Ionicons
                    name={badge.icon as any}
                    size={20}
                    color={badge.unlocked ? PALETTE.primary : PALETTE.textSecondary}
                  />
                  <Text style={[styles.achievementTitle, !badge.unlocked && { color: PALETTE.textSecondary }]}>
                    {badge.title}
                  </Text>
                  <Text style={styles.achievementDesc} numberOfLines={2}>
                    {badge.description}
                  </Text>
                  <Text
                    style={[
                      styles.achievementDesc,
                      { color: badge.unlocked ? PALETTE.primary : PALETTE.textSecondary, marginTop: 2, fontWeight: '600' },
                    ]}
                  >
                    {badge.unlocked ? 'Conquistada' : badge.progressLabel}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          )}
        </ScrollView>
      )}

      {/* BOTÃO FIXO DE NOVO REGISTRO */}
      {currentTab === 'feed' && (
        <Animated.View style={{ transform: [{ scale: fabScale }] }}>
          <TouchableOpacity
            style={styles.floatingAction}
            accessibilityRole="button"
            accessibilityLabel={hasRegisteredToday ? t(appLanguage, 'editToday') : t(appLanguage, 'registerToday')}
            onPress={handleOpenNewRecord}
            onPressIn={() =>
              Animated.timing(fabScale, { toValue: 0.96, duration: 90, useNativeDriver: true }).start()
            }
            onPressOut={() =>
              Animated.spring(fabScale, { toValue: 1, friction: 5, useNativeDriver: true }).start()
            }
            activeOpacity={0.85}
          >
            <Ionicons name={hasRegisteredToday ? 'create-outline' : 'add'} size={18} color="#ffffff" />
            <Text style={styles.floatingActionText}>
              {hasRegisteredToday ? t(appLanguage, 'editToday') : t(appLanguage, 'registerToday')}
            </Text>
          </TouchableOpacity>
        </Animated.View>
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
            {appLanguage === 'en' ? 'Diary' : 'Diário'}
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

        <TouchableOpacity
          style={styles.tabBarItem}
          onPress={() => {
            setCurrentTab('foryou');
            if (forYouTracks.length === 0 && records.length > 0) {
              loadForYouRecommendations();
            }
          }}
        >
          <Ionicons
            name={currentTab === 'foryou' ? 'sparkles' : 'sparkles-outline'}
            size={19}
            color={currentTab === 'foryou' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'foryou' && styles.tabBarLabelActive]}>
            {appLanguage === 'en' ? 'For you' : 'Para você'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabBarItem} onPress={() => setCurrentTab('explore')}>
          <Ionicons
            name={currentTab === 'explore' ? 'compass' : 'compass-outline'}
            size={19}
            color={currentTab === 'explore' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'explore' && styles.tabBarLabelActive]}>
            {appLanguage === 'en' ? 'Explore' : 'Explorar'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabBarItem} onPress={() => setCurrentTab('profile')}>
          <Ionicons
            name={currentTab === 'profile' ? 'person' : 'person-outline'}
            size={19}
            color={currentTab === 'profile' ? PALETTE.cream : PALETTE.textMuted}
          />
          <Text style={[styles.tabBarLabel, currentTab === 'profile' && styles.tabBarLabelActive]}>
            {appLanguage === 'en' ? 'Profile' : 'Perfil'}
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
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: PALETTE.surfaceElevated,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  marginBottom: 14,
                  borderWidth: 1,
                  borderColor: PALETTE.borderSubtle,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="calendar-outline" size={16} color={PALETTE.primary} />
                  <Text style={{ color: PALETTE.textSecondary, fontSize: 13, fontWeight: '600' }}>
                    {appLanguage === 'en' ? 'Entry date' : 'Data do registro'}
                  </Text>
                </View>
                <Text style={{ color: PALETTE.cream, fontSize: 13, fontWeight: '700' }}>
                  {selectedDate.split('-').reverse().join('/')}
                </Text>
              </View>

              <View style={styles.fieldLabelRow}>
                <Text style={styles.fieldLabel}>Faixa Escolhida</Text>
                <TouchableOpacity onPress={() => setMusicModalVisible(true)}>
                  <Text style={styles.fieldLink}>Trocar música</Text>
                </TouchableOpacity>
              </View>

              {(() => {
                const selectedTrack = musics.find(m => m.id === selectedMusicId);
                if (!selectedTrack) {
                  return (
                    <TouchableOpacity
                      style={[styles.pickerTrackItem, { width: '100%', marginBottom: 16 }]}
                      onPress={() => setMusicModalVisible(true)}
                    >
                      <Ionicons name="musical-notes-outline" size={20} color={PALETTE.primary} />
                      <Text style={styles.pickerTrackTitle}>Toque para escolher uma música</Text>
                    </TouchableOpacity>
                  );
                }
                return (
                  <View
                    style={[
                      styles.pickerTrackItem,
                      styles.pickerTrackItemSelected,
                      { width: '100%', marginBottom: 16, padding: 12, borderRadius: 14 },
                    ]}
                  >
                    <Image
                      source={{ uri: selectedTrack.capa_url }}
                      style={[styles.pickerTrackThumb, { width: 58, height: 58, borderRadius: 10 }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.pickerTrackTitle, { color: PALETTE.cream, fontSize: 15 }]} numberOfLines={1}>
                        {selectedTrack.titulo}
                      </Text>
                      <Text style={[styles.pickerTrackArtist, { marginTop: 2 }]} numberOfLines={1}>
                        {selectedTrack.artista} {selectedTrack.genero ? `• ${selectedTrack.genero}` : ''}
                      </Text>
                    </View>
                  </View>
                );
              })()}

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

              <Text style={styles.fieldLabel}>Avaliação (Opcional)</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                {[1, 2, 3, 4, 5].map((star, sIdx) => (
                  <Animated.View key={star} style={{ transform: [{ scale: starScales[sIdx] }] }}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${star} ${appLanguage === 'en' ? 'stars' : 'estrelas'}`}
                      hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                      onPress={() => {
                        Animated.sequence([
                          Animated.timing(starScales[sIdx], { toValue: 1.25, duration: 90, useNativeDriver: true }),
                          Animated.spring(starScales[sIdx], { toValue: 1, friction: 4, useNativeDriver: true }),
                        ]).start();
                        setSelectedRating(prev => (prev === star ? 0 : star));
                      }}
                      style={{ paddingVertical: 6, paddingHorizontal: 4 }}
                    >
                      <Ionicons
                        name={star <= selectedRating ? 'star' : 'star-outline'}
                        size={22}
                        color={star <= selectedRating ? PALETTE.primary : PALETTE.textMuted}
                      />
                    </TouchableOpacity>
                  </Animated.View>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Tags (Opcional, separadas por vírgula)</Text>
              <TextInput
                style={[styles.inputField, { marginBottom: 16 }]}
                value={recordTagsInput}
                onChangeText={setRecordTagsInput}
                placeholder="Ex: treino, foco, viagem"
                placeholderTextColor={PALETTE.textMuted}
              />

              <TouchableOpacity
                style={[styles.buttonSubmit, isSavingRecord && { opacity: 0.6 }]}
                onPress={handleSaveRecord}
                disabled={isSavingRecord}
              >
                <Text style={styles.buttonSubmitText}>
                  {isSavingRecord
                    ? appLanguage === 'en' ? 'Saving...' : 'Salvando...'
                    : editingRecord
                      ? t(appLanguage, 'updateEntry')
                      : t(appLanguage, 'saveEntry')}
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
              <Text style={styles.modalHeading}>{appLanguage === 'en' ? 'Search Song' : 'Buscar Música'}</Text>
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
                <ScrollView style={styles.apiResultContainer} nestedScrollEnabled>
                  <Text style={styles.apiResultNotice}>Toque para selecionar e registrar:</Text>
                  {apiSearchResults.map((res, idx) => (
                    <View key={idx} style={styles.apiResultRow}>
                      {res.preview_url && (
                        <TouchableOpacity
                          style={styles.previewPlayBtn}
                          onPress={() => handleTogglePreview(res.preview_url)}
                        >
                          <Ionicons
                            name={playingPreviewUrl === res.preview_url ? 'stop' : 'play'}
                            size={14}
                            color={PALETTE.cream}
                          />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => {
                          stopAudioPreview();
                          handleSelectApiMusic(res);
                        }}
                      >
                        <Image source={{ uri: res.capa_url }} style={styles.apiResultThumb} />
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.apiResultSong} numberOfLines={1}>{res.titulo}</Text>
                          <Text style={styles.apiResultMeta} numberOfLines={1}>{res.artista} • {res.genero}</Text>
                        </View>
                        <Text style={styles.apiSelectBadge}>Selecionar</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}

              <TouchableOpacity
                style={[styles.catalogAddButton, { marginTop: 16 }]}
                onPress={() => {
                  if (!musicTitle.trim() && apiSearchQuery.trim()) {
                    setMusicTitle(apiSearchQuery.trim());
                  }
                  setShowManualMusicForm(prev => !prev);
                }}
              >
                <Ionicons name={showManualMusicForm ? 'chevron-up' : 'create-outline'} size={15} color={PALETTE.cream} />
                <Text style={styles.catalogAddButtonText}>
                  {appLanguage === 'en'
                    ? showManualMusicForm ? 'Hide manual form' : "Didn't find it? Add manually"
                    : showManualMusicForm ? 'Ocultar cadastro manual' : 'Não encontrou? Cadastrar manualmente'}
                </Text>
              </TouchableOpacity>

              {showManualMusicForm && (
                <>
                  <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                    {appLanguage === 'en' ? 'Manual entry:' : 'Cadastro manual:'}
                  </Text>
                  <TextInput
                    style={styles.inputField}
                    value={musicTitle}
                    onChangeText={setMusicTitle}
                    placeholder={appLanguage === 'en' ? 'Song title *' : 'Título da música *'}
                    placeholderTextColor={PALETTE.textMuted}
                  />
                  <TextInput
                    style={[styles.inputField, { marginTop: 8 }]}
                    value={musicArtist}
                    onChangeText={setMusicArtist}
                    placeholder={appLanguage === 'en' ? 'Artist / Band *' : 'Artista / Banda *'}
                    placeholderTextColor={PALETTE.textMuted}
                  />
                  <TextInput
                    style={[styles.inputField, { marginTop: 8 }]}
                    value={musicGenre}
                    onChangeText={setMusicGenre}
                    placeholder={appLanguage === 'en' ? 'Genre (optional)' : 'Gênero (opcional)'}
                    placeholderTextColor={PALETTE.textMuted}
                  />
                  <TextInput
                    style={[styles.inputField, { marginTop: 8 }]}
                    value={musicCover}
                    onChangeText={setMusicCover}
                    placeholder={appLanguage === 'en' ? 'Cover URL (optional)' : 'URL da Capa (opcional)'}
                    placeholderTextColor={PALETTE.textMuted}
                  />

                  <TouchableOpacity style={[styles.buttonSubmit, { marginTop: 14 }]} onPress={handleSaveManualMusic}>
                    <Text style={styles.buttonSubmitText}>
                      {appLanguage === 'en' ? 'Save and continue' : 'Salvar e continuar'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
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
      {/* MODAL 4: AUTENTICAÇÃO (LOGIN / CADASTRO) */}
      <Modal visible={authModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {authMode === 'login' ? 'Entrar no DailyTrack' : 'Criar Conta'}
              </Text>
              <TouchableOpacity onPress={() => setAuthModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {authMode === 'signup' && (
                <>
                  <Text style={styles.fieldLabel}>Nome *</Text>
                  <TextInput
                    style={[styles.inputField, { marginBottom: 12 }]}
                    value={authName}
                    onChangeText={setAuthName}
                    placeholder="Seu nome"
                    placeholderTextColor={PALETTE.textMuted}
                  />
                </>
              )}

              <Text style={styles.fieldLabel}>E-mail *</Text>
              <TextInput
                style={[styles.inputField, { marginBottom: 12 }]}
                value={authEmail}
                onChangeText={setAuthEmail}
                placeholder="seu.email@exemplo.com"
                placeholderTextColor={PALETTE.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>Senha *</Text>
              <TextInput
                style={styles.inputField}
                value={authPassword}
                onChangeText={setAuthPassword}
                placeholder="Mínimo 6 caracteres"
                placeholderTextColor={PALETTE.textMuted}
                secureTextEntry
              />

              <TouchableOpacity
                style={[styles.buttonSubmit, { marginTop: 18, opacity: authLoading ? 0.6 : 1 }]}
                onPress={handleAuthSubmit}
                disabled={authLoading}
              >
                <Text style={styles.buttonSubmitText}>
                  {authLoading ? 'Aguarde...' : authMode === 'login' ? 'Entrar' : 'Criar conta'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{ marginTop: 14, alignItems: 'center' }}
                onPress={() => setAuthMode(prev => (prev === 'login' ? 'signup' : 'login'))}
              >
                <Text style={{ color: PALETTE.textSecondary, fontSize: 13 }}>
                  {authMode === 'login' ? 'Não tem conta? Criar agora' : 'Já tem conta? Entrar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL DE RETROSPECTIVA VISUAL (PNG) */}
      <Modal visible={recapModalVisible} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={{ width: '100%', maxWidth: 340, alignItems: 'center' }}>
            <View ref={recapCardRef} collapsable={false} style={styles.storyCard}>
              <View style={styles.storyTopRow}>
                <Text style={styles.storyBrand}>DailyTrack • Retrospectiva</Text>
                <View style={styles.storyStreakBadge}>
                  <Ionicons name="flame" size={12} color={PALETTE.primary} />
                  <Text style={styles.storyStreakText}>{streak.bestStreak}d</Text>
                </View>
              </View>

              <Text style={[styles.storyTitle, { marginBottom: 14 }]}>
                {currentUser?.nome || 'Meu Diário Musical'}
              </Text>

              <View style={[styles.statsPanel, { marginBottom: 14 }]}>
                <View style={styles.statMetric}>
                  <Text style={styles.statNumber}>{streak.totalDays}</Text>
                  <Text style={styles.statDescription}>Músicas</Text>
                </View>
                <View style={styles.statMetricDivider} />
                <View style={styles.statMetric}>
                  <Text style={[styles.statNumber, { color: PALETTE.primary }]}>{streak.bestStreak}d</Text>
                  <Text style={styles.statDescription}>Recorde</Text>
                </View>
                <View style={styles.statMetricDivider} />
                <View style={styles.statMetric}>
                  <Text style={styles.statNumber}>{monthlyComparison.currentMonthCount}</Text>
                  <Text style={styles.statDescription}>Este mês</Text>
                </View>
              </View>

              {(topArtist || mostActiveDay) && (
                <View style={{ gap: 6, marginBottom: 12 }}>
                  {topArtist && (
                    <Text style={styles.storyArtist}>Top artista: {topArtist}</Text>
                  )}
                  {mostActiveDay && (
                    <Text style={styles.storyArtist}>Dia mais ativo: {mostActiveDay}</Text>
                  )}
                </View>
              )}

              <Text style={{ color: PALETTE.textMuted, fontSize: 10, textAlign: 'right', marginTop: 8 }}>
                @dailytrackbrasil
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1, backgroundColor: PALETTE.surfaceElevated }]}
                onPress={() => setRecapModalVisible(false)}
              >
                <Text style={[styles.buttonSubmitText, { color: PALETTE.cream }]}>Fechar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1.5, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                onPress={async () => {
                  if (Platform.OS === 'web') {
                    await Share.share({
                      message: `Minha Retrospectiva DailyTrack: ${streak.totalDays} músicas • Recorde ${streak.bestStreak}d`,
                    }).catch(() => {});
                    return;
                  }
                  try {
                    if (!recapCardRef.current) return;
                    const uri = await captureRef(recapCardRef, { format: 'png', quality: 1 });
                    if (await Sharing.isAvailableAsync()) {
                      await Sharing.shareAsync(uri, {
                        mimeType: 'image/png',
                        dialogTitle: 'Compartilhar Retrospectiva',
                      });
                    }
                  } catch {
                    showFeedback('Erro', 'Não foi possível gerar a imagem da retrospectiva.');
                  }
                }}
              >
                <Ionicons name="share-outline" size={16} color="#fff" />
                <Text style={styles.buttonSubmitText}>Compartilhar imagem</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE CARD PARA INSTAGRAM STORIES */}
      <Modal visible={Boolean(storyRecord)} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={{ width: '100%', maxWidth: 340, alignItems: 'center' }}>
            <View style={[styles.authTabRow, { width: '100%', marginBottom: 10 }]}>
              {[
                { key: 'cover', label: 'Capa Grande' },
                { key: 'streak', label: 'Streak' },
                { key: 'week', label: 'Semana' },
              ].map(tpl => (
                <TouchableOpacity
                  key={tpl.key}
                  style={[styles.authTabBtn, storyTemplate === tpl.key && styles.authTabBtnActive]}
                  onPress={() => setStoryTemplate(tpl.key as 'cover' | 'streak' | 'week')}
                >
                  <Text style={[styles.authTabText, storyTemplate === tpl.key && styles.authTabTextActive]}>
                    {tpl.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View ref={storyCardRef} collapsable={false} style={styles.storyCard}>
              <View style={styles.storyTopRow}>
                <Text style={styles.storyBrand}>DailyTrack</Text>
                <View style={styles.storyStreakBadge}>
                  <Ionicons name="flame" size={12} color={PALETTE.primary} />
                  <Text style={styles.storyStreakText}>{streak.currentStreak}d</Text>
                </View>
              </View>

              {storyTemplate === 'streak' ? (
                <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                  <Text style={{ color: PALETTE.primary, fontSize: 48, fontWeight: '800' }}>
                    {streak.currentStreak}d
                  </Text>
                  <Text style={{ color: PALETTE.textSecondary, fontSize: 13, marginBottom: 16 }}>
                    de sequência musical ativa
                  </Text>
                  <Image
                    source={{
                      uri:
                        storyRecord?.musica?.capa_url ||
                        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
                    }}
                    style={{ width: 96, height: 96, borderRadius: 12, marginBottom: 12 }}
                  />
                  <Text style={[styles.storyTitle, { textAlign: 'center' }]} numberOfLines={2}>
                    {storyRecord?.musica?.titulo}
                  </Text>
                  <Text style={[styles.storyArtist, { textAlign: 'center', marginBottom: 8 }]} numberOfLines={1}>
                    {storyRecord?.musica?.artista}
                  </Text>
                </View>
              ) : storyTemplate === 'week' ? (
                <View style={{ paddingVertical: 8 }}>
                  <Text style={[styles.insightSubTitle, { color: PALETTE.primary, marginBottom: 10 }]}>
                    Resumo da semana • {records.slice(0, 7).length} registros
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                    {records.slice(0, 6).map(r => (
                      <Image
                        key={r.id}
                        source={{
                          uri:
                            r.musica?.capa_url ||
                            'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
                        }}
                        style={{ width: '31%', aspectRatio: 1, borderRadius: 8 }}
                      />
                    ))}
                  </View>
                  <Text style={styles.storyTitle} numberOfLines={1}>
                    Destaque: {storyRecord?.musica?.titulo}
                  </Text>
                  <Text style={styles.storyArtist} numberOfLines={1}>
                    {storyRecord?.musica?.artista}
                  </Text>
                </View>
              ) : (
                <>
                  <Image
                    source={{
                      uri:
                        storyRecord?.musica?.capa_url ||
                        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
                    }}
                    style={styles.storyCover}
                  />

                  <Text style={styles.storyTitle} numberOfLines={2}>
                    {storyRecord?.musica?.titulo}
                  </Text>
                  <Text style={styles.storyArtist} numberOfLines={1}>
                    {storyRecord?.musica?.artista}
                  </Text>
                </>
              )}

              <View style={styles.storyMetaRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.storyMoodPill}>
                    <Ionicons
                      name={storyRecord ? MOOD_ICONS[storyRecord.humor] || 'ellipse-outline' : 'ellipse-outline'}
                      size={12}
                      color={PALETTE.cream}
                    />
                    <Text style={styles.storyMoodText}>{storyRecord?.humor}</Text>
                  </View>
                  {Boolean(storyRecord?.avaliacao) && (
                    <View style={styles.storyMoodPill}>
                      <Ionicons name="star" size={11} color={PALETTE.primary} />
                      <Text style={styles.storyMoodText}>{storyRecord?.avaliacao}/5</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.storyDate}>{formatLongDatePt(storyRecord?.data)}</Text>
              </View>

              {Boolean(storyRecord?.comentario) && storyTemplate === 'cover' && (
                <Text style={styles.storyComment} numberOfLines={3}>
                  "{storyRecord?.comentario}"
                </Text>
              )}

              <Text style={{ color: PALETTE.textMuted, fontSize: 10, textAlign: 'right', marginTop: 12 }}>
                @dailytrackbrasil
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1, backgroundColor: PALETTE.surfaceElevated }]}
                onPress={() => setStoryRecord(null)}
              >
                <Text style={[styles.buttonSubmitText, { color: PALETTE.cream }]}>Fechar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1.5, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                onPress={handleShareStoryImage}
              >
                <Ionicons name="logo-instagram" size={16} color="#fff" />
                <Text style={styles.buttonSubmitText}>Postar Stories</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE CONTA (LGPD) */}
      <Modal visible={deleteAccountConfirmVisible} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons name="warning-outline" size={24} color={PALETTE.primary} />
            </View>
            <Text style={styles.feedbackTitle}>Excluir Conta e Dados</Text>
            <Text style={styles.feedbackMessage}>
              Tem certeza? Todos os seus registros e dados de perfil serão removidos permanentemente.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 18 }}>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1, backgroundColor: PALETTE.surfaceElevated }]}
                onPress={() => setDeleteAccountConfirmVisible(false)}
              >
                <Text style={[styles.buttonSubmitText, { color: PALETTE.cream }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1 }]}
                onPress={handleConfirmDeleteAccount}
              >
                <Text style={styles.buttonSubmitText}>Excluir</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      <Modal visible={Boolean(deleteConfirmRecord)} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons name="trash-outline" size={24} color={PALETTE.primary} />
            </View>
            <Text style={styles.feedbackTitle}>Remover Registro</Text>
            <Text style={styles.feedbackMessage}>
              Excluir o registro de {deleteConfirmRecord?.data}? O cálculo da sua sequência poderá ser reajustado.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 18 }}>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1, backgroundColor: PALETTE.surfaceElevated }]}
                onPress={() => setDeleteConfirmRecord(null)}
              >
                <Text style={[styles.buttonSubmitText, { color: PALETTE.cream }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1 }]}
                onPress={confirmDeleteRecord}
              >
                <Text style={styles.buttonSubmitText}>Remover</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE CONFIGURAÇÕES */}
      <Modal visible={settingsModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t(appLanguage, 'settings')}</Text>
              <TouchableOpacity onPress={() => setSettingsModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* 1. CONTA */}
              <View style={styles.catalogSection}>
                <Text style={styles.catalogTitle}>Conta</Text>
                <Text style={styles.catalogDesc}>
                  {isLoggedIn
                    ? `${currentUser?.email} • Login por e-mail`
                    : 'Entre ou crie uma conta para sincronizar seu diário.'}
                </Text>
                <TouchableOpacity
                  style={styles.catalogAddButton}
                  onPress={() => {
                    setSettingsModalVisible(false);
                    setProfileModalVisible(true);
                  }}
                >
                  <Ionicons name="person-outline" size={15} color={PALETTE.cream} />
                  <Text style={styles.catalogAddButtonText}>Editar perfil</Text>
                </TouchableOpacity>
              </View>

              {/* 2. LEMBRETES E NOTIFICAÇÕES */}
              <View style={[styles.preferenceRow, { marginTop: 14 }]}>
                <View style={styles.preferenceTextGroup}>
                  <Text style={styles.preferenceLabel}>Lembrete diário</Text>
                  <Text style={styles.preferenceSub}>Alerta às {reminderTime} para registrar sua música do dia.</Text>
                </View>
                <TouchableOpacity
                  style={[styles.switchButton, isReminderOn && styles.switchButtonActive]}
                  onPress={handleToggleReminder}
                >
                  <View style={[styles.switchThumb, isReminderOn && styles.switchThumbActive]} />
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                {['18:00', '20:00', '22:00'].map(time => (
                  <TouchableOpacity
                    key={time}
                    style={[
                      styles.genreChip,
                      reminderTime === time && styles.genreChipSelected,
                      { flex: 1, alignItems: 'center' },
                    ]}
                    onPress={() => handleSelectReminderTime(time)}
                  >
                    <Text
                      style={[
                        styles.genreChipText,
                        reminderTime === time && styles.genreChipTextSelected,
                      ]}
                    >
                      {time}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 3. INTEGRAÇÕES MUSICAIS */}
              <View style={styles.catalogSection}>
                <Text style={styles.catalogTitle}>Integrações musicais (Opcional)</Text>
                <Text style={styles.catalogDesc}>
                  Spotify:{' '}
                  {isSpotifyConnected
                    ? 'Conectado'
                    : SpotifyService.isConfigured()
                      ? 'Desconectado'
                      : 'Client ID não configurado (usando iTunes + manual)'}
                </Text>
                {isSpotifyConnected ? (
                  <TouchableOpacity
                    style={[styles.catalogAddButton, { borderColor: PALETTE.primary }]}
                    onPress={async () => {
                      await SpotifyService.disconnect();
                      setIsSpotifyConnected(false);
                      showFeedback('Spotify desconectado', 'A busca continuará funcionando via iTunes e cadastro manual.', 'info');
                    }}
                  >
                    <Ionicons name="unlink-outline" size={15} color={PALETTE.primary} />
                    <Text style={[styles.catalogAddButtonText, { color: PALETTE.primary }]}>
                      Desconectar Spotify
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.catalogAddButton}
                    onPress={async () => {
                      try {
                        const ok = await SpotifyService.connectWithPKCE();
                        setIsSpotifyConnected(ok);
                        if (ok) {
                          showFeedback('Spotify conectado', 'Agora você pode buscar faixas diretamente do Spotify.', 'success');
                        }
                      } catch (e: any) {
                        showFeedback('Spotify', e.message || 'Não foi possível conectar.', 'info');
                      }
                    }}
                  >
                    <Ionicons name="musical-notes-outline" size={15} color={PALETTE.cream} />
                    <Text style={styles.catalogAddButtonText}>Conectar Spotify</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* 4. APARÊNCIA E IDIOMA */}
              <View style={styles.catalogSection}>
                <Text style={styles.catalogTitle}>{t(appLanguage, 'appearanceAndLang')}</Text>
                <Text style={styles.catalogDesc}>Tema atual: Dark Velvet & Coral</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {[
                    { code: 'pt' as const, label: 'Português' },
                    { code: 'en' as const, label: 'English' },
                  ].map(lang => (
                    <TouchableOpacity
                      key={lang.code}
                      style={[
                        styles.genreChip,
                        appLanguage === lang.code && styles.genreChipSelected,
                        { flex: 1, alignItems: 'center' },
                      ]}
                      onPress={async () => {
                        setAppLanguage(lang.code);
                        await SafeStorage.setItem('@dailytrack_language', lang.code);
                      }}
                    >
                      <Text
                        style={[
                          styles.genreChipText,
                          appLanguage === lang.code && styles.genreChipTextSelected,
                        ]}
                      >
                        {lang.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* 4. DADOS */}
              <View style={[styles.catalogSection, { marginTop: 14 }]}>
                <Text style={styles.catalogTitle}>{t(appLanguage, 'dataPrivacy')}</Text>
                <Text style={styles.catalogDesc}>Exporte seu histórico em arquivo ou limpe o cache local.</Text>
                <TouchableOpacity style={styles.catalogAddButton} onPress={handleExportDataLGPD}>
                  <Ionicons name="download-outline" size={15} color={PALETTE.cream} />
                  <Text style={styles.catalogAddButtonText}>{t(appLanguage, 'exportData')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.catalogAddButton, { marginTop: 8 }]}
                  onPress={async () => {
                    await DataService.clearLocalData();
                    await loadData();
                    showFeedback('Cache limpo', 'O cache local foi atualizado com sucesso.', 'success');
                  }}
                >
                  <Ionicons name="refresh-outline" size={15} color={PALETTE.cream} />
                  <Text style={styles.catalogAddButtonText}>{t(appLanguage, 'refreshLocal')}</Text>
                </TouchableOpacity>
              </View>

              {/* 5. SOBRE */}
              <View style={[styles.catalogSection, { marginTop: 14 }]}>
                <Text style={styles.catalogTitle}>{t(appLanguage, 'aboutApp')}</Text>
                <Text style={styles.catalogDesc}>Versão 1.0.0 • Diário Musical</Text>
                <TouchableOpacity
                  style={[styles.catalogAddButton, { marginTop: 8 }]}
                  onPress={() => {
                    setSettingsModalVisible(false);
                    setLegalModalVisible(true);
                  }}
                >
                  <Ionicons name="document-text-outline" size={15} color={PALETTE.cream} />
                  <Text style={styles.catalogAddButtonText}>Política de Privacidade e Termos</Text>
                </TouchableOpacity>
              </View>

              {/* 6. ZONA DE PERIGO */}
              <View style={[styles.catalogSection, { marginTop: 28, marginBottom: 24, borderColor: PALETTE.primary }]}>
                <Text style={[styles.catalogTitle, { color: PALETTE.primary }]}>{t(appLanguage, 'dangerZone')}</Text>
                <Text style={styles.catalogDesc}>Ações de sessão e remoção permanente.</Text>
                <TouchableOpacity
                  style={[styles.catalogAddButton, { borderColor: PALETTE.primary }]}
                  onPress={handleSignOut}
                >
                  <Ionicons name="log-out-outline" size={15} color={PALETTE.primary} />
                  <Text style={[styles.catalogAddButtonText, { color: PALETTE.primary }]}>{t(appLanguage, 'signOut')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.catalogAddButton, { marginTop: 8, borderColor: PALETTE.primary }]}
                  onPress={() => setDeleteAccountConfirmVisible(true)}
                >
                  <Ionicons name="trash-outline" size={15} color={PALETTE.primary} />
                  <Text style={[styles.catalogAddButtonText, { color: PALETTE.primary }]}>
                    Excluir minha conta e dados
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL DE POLÍTICA DE PRIVACIDADE E TERMOS (LGPD) */}
      <Modal visible={legalModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Privacidade e Termos</Text>
              <TouchableOpacity onPress={() => setLegalModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              <Text style={styles.catalogTitle}>Política de Privacidade (LGPD)</Text>
              <Text style={[styles.catalogDesc, { marginTop: 6, lineHeight: 20 }]}>
                O DailyTrack coleta apenas nome, e-mail, foto de perfil opcional e seus registros musicais diários para
                manter seu diário, estatísticas e sequência (streak). Seus dados não são vendidos a terceiros. Você
                pode exportar uma cópia em arquivo ou excluir sua conta e todos os registros a qualquer momento em
                Configurações.
              </Text>
              <Text style={[styles.catalogTitle, { marginTop: 18 }]}>Termos de Uso</Text>
              <Text style={[styles.catalogDesc, { marginTop: 6, lineHeight: 20, marginBottom: 20 }]}>
                O aplicativo oferece busca via APIs públicas/Spotify opcional e registro manual. As prévias de áudio e
                capas pertencem aos respectivos detentores de direitos. Ao utilizar o app, você concorda em manter o
                uso pessoal e respeitoso na aba Explorar.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL DE SEGUINDO / SEGUIDORES */}
      <Modal visible={connectionsModal.visible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{connectionsModal.title}</Text>
              <TouchableOpacity
                onPress={() => setConnectionsModal(prev => ({ ...prev, visible: false }))}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              {connectionsModal.loading ? (
                <ActivityIndicator size="small" color={PALETTE.primary} style={{ marginVertical: 20 }} />
              ) : connectionsModal.users.length === 0 ? (
                <Text style={[styles.catalogDesc, { marginVertical: 16 }]}>
                  Nenhum usuário nesta lista ainda.
                </Text>
              ) : (
                connectionsModal.users.map(u => (
                  <TouchableOpacity
                    key={u.id}
                    style={[styles.apiResultRow, { paddingVertical: 10 }]}
                    onPress={() => {
                      setConnectionsModal(prev => ({ ...prev, visible: false }));
                      setCurrentTab('explore');
                      handleOpenPublicUser(u);
                    }}
                  >
                    <View style={[styles.profileAvatar, { width: 36, height: 36, borderRadius: 18, marginRight: 10 }]}>
                      <Text style={[styles.profileAvatarInitial, { fontSize: 14 }]}>
                        {u.nome ? u.nome.charAt(0).toUpperCase() : 'U'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.apiResultSong}>{u.nome}</Text>
                    </View>
                    <Text style={styles.apiSelectBadge}>Ver mural</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL DE ONBOARDING CURTO */}
      <Modal visible={onboardingVisible} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons
                name={onboardingStep === 0 ? 'musical-notes-outline' : onboardingStep === 1 ? 'flame-outline' : 'calendar-outline'}
                size={26}
                color={PALETTE.primary}
              />
            </View>
            <Text style={styles.feedbackTitle}>
              {appLanguage === 'en'
                ? onboardingStep === 0
                  ? 'Welcome to DailyTrack'
                  : onboardingStep === 1
                    ? '1 song a day'
                    : 'Build your wall'
                : onboardingStep === 0
                  ? 'Bem-vindo ao DailyTrack'
                  : onboardingStep === 1
                    ? '1 música por dia'
                    : 'Construa seu mural'}
            </Text>
            <Text style={styles.feedbackMessage}>
              {appLanguage === 'en'
                ? onboardingStep === 0
                  ? 'Every day has a soundtrack. Log the track that marked your day.'
                  : onboardingStep === 1
                    ? 'Log daily to keep your streak active and unlock achievements.'
                    : 'Track your cover calendar, stats, and share on Stories.'
                : onboardingStep === 0
                  ? 'Cada dia tem uma trilha sonora. Registre a faixa que marcou o seu dia.'
                  : onboardingStep === 1
                    ? 'Registre diariamente para manter sua sequência (streak) ativa e desbloquear conquistas.'
                    : 'Acompanhe seu calendário de capas, estatísticas e compartilhe nos Stories.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 18 }}>
              {onboardingStep < 2 ? (
                <TouchableOpacity
                  style={[styles.buttonSubmit, { flex: 1 }]}
                  onPress={() => setOnboardingStep(s => s + 1)}
                >
                  <Text style={styles.buttonSubmitText}>{appLanguage === 'en' ? 'Next' : 'Próximo'}</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.buttonSubmit, { flex: 1 }]}
                  onPress={handleCloseOnboarding}
                >
                  <Text style={styles.buttonSubmitText}>{appLanguage === 'en' ? 'Get started' : 'Começar'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE REDEFINIR SENHA */}
      <Modal visible={resetPasswordModalVisible} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons name="key-outline" size={24} color={PALETTE.primary} />
            </View>
            <Text style={styles.feedbackTitle}>Nova Senha</Text>
            <Text style={styles.feedbackMessage}>
              Digite sua nova senha (mínimo 8 caracteres) para concluir a recuperação.
            </Text>
            <TextInput
              style={[styles.inputField, { width: '100%', marginTop: 14 }]}
              value={newPasswordInput}
              onChangeText={setNewPasswordInput}
              placeholder="Mínimo 8 caracteres"
              placeholderTextColor={PALETTE.textMuted}
              secureTextEntry
            />
            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 16 }}>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1, backgroundColor: PALETTE.surfaceElevated }]}
                onPress={() => {
                  setResetPasswordModalVisible(false);
                  setNewPasswordInput('');
                }}
              >
                <Text style={[styles.buttonSubmitText, { color: PALETTE.cream }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.buttonSubmit, { flex: 1 }]}
                onPress={async () => {
                  try {
                    await AuthService.updatePassword(newPasswordInput);
                    setResetPasswordModalVisible(false);
                    setNewPasswordInput('');
                    showFeedback('Senha atualizada', 'Sua senha foi redefinida com sucesso!', 'success');
                  } catch (e: any) {
                    showFeedback('Erro', e.message || 'Não foi possível atualizar a senha.');
                  }
                }}
              >
                <Text style={styles.buttonSubmitText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* TELA DE PERFIL DO CANTOR / ARTISTA */}
      <Modal visible={artistModalVisible} animationType="slide" transparent={false}>
        <View style={[styles.container, { paddingTop: 16 }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: PALETTE.borderSubtle }]}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              onPress={() => {
                stopAudioPreview();
                setArtistModalVisible(false);
              }}
            >
              <Ionicons name="arrow-back" size={22} color={PALETTE.cream} />
              <Text style={{ color: PALETTE.cream, fontSize: 16, fontWeight: '700' }}>
                {appLanguage === 'en' ? 'Artist Profile' : 'Perfil do Artista'}
              </Text>
            </TouchableOpacity>
          </View>

          {loadingArtist ? (
            <ActivityIndicator size="large" color={PALETTE.primary} style={{ marginVertical: 60 }} />
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: PALETTE.surface,
                  borderRadius: 20,
                  padding: 20,
                  marginBottom: 20,
                  borderWidth: 1,
                  borderColor: PALETTE.borderSubtle,
                }}
              >
                {(artistBio?.thumbnail || artistTracks[0]?.capa_url) ? (
                  <Image
                    source={{ uri: artistBio?.thumbnail || artistTracks[0]?.capa_url }}
                    style={{
                      width: 104,
                      height: 104,
                      borderRadius: 52,
                      backgroundColor: PALETTE.surfaceElevated,
                      borderWidth: 2.5,
                      borderColor: PALETTE.primary,
                      marginBottom: 12,
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: 104,
                      height: 104,
                      borderRadius: 52,
                      backgroundColor: PALETTE.surfaceElevated,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 12,
                    }}
                  >
                    <Ionicons name="person" size={38} color={PALETTE.primary} />
                  </View>
                )}
                <Text style={{ color: PALETTE.cream, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>
                  {selectedArtistName}
                </Text>
                {artistBio?.description ? (
                  <Text style={{ color: PALETTE.primary, fontSize: 12, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>
                    {artistBio.description}
                  </Text>
                ) : null}
                <Text style={{ color: PALETTE.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
                  {artistTracks[0]?.genero ? `${artistTracks[0].genero} • ` : ''}
                  {records.filter(r => r.musica?.artista?.toLowerCase() === selectedArtistName.toLowerCase()).length}{' '}
                  {appLanguage === 'en' ? 'logged in your diary' : 'registros no seu diário'}
                </Text>
              </View>

              {artistBio?.extract ? (
                <View
                  style={{
                    backgroundColor: PALETTE.surface,
                    borderRadius: 16,
                    padding: 16,
                    marginBottom: 20,
                    borderWidth: 1,
                    borderColor: PALETTE.borderSubtle,
                  }}
                >
                  <Text style={[styles.fieldLabel, { marginBottom: 6 }]}>
                    {appLanguage === 'en' ? 'About the Artist' : 'Sobre o Artista'}
                  </Text>
                  <Text style={{ color: PALETTE.textSecondary, fontSize: 13, lineHeight: 19 }}>
                    {artistBio.extract}
                  </Text>
                </View>
              ) : null}

              <Text style={[styles.fieldLabel, { marginBottom: 12, fontSize: 14 }]}>
                {appLanguage === 'en' ? 'Releases & Popular Tracks' : 'Lançamentos & Faixas Populares'}
              </Text>

              {artistTracks.length === 0 ? (
                <Text style={styles.emptyDesc}>
                  {appLanguage === 'en' ? 'No tracks found for this artist.' : 'Nenhuma faixa encontrada para este artista.'}
                </Text>
              ) : (
                artistTracks.map((track, idx) => {
                  const isPlayingThis = Boolean(track.preview_url && playingPreviewUrl === track.preview_url);
                  return (
                    <View key={`${track.titulo}_${idx}`} style={styles.apiResultRow}>
                      {track.preview_url && (
                        <TouchableOpacity
                          style={[styles.previewPlayBtn, isPlayingThis && { backgroundColor: PALETTE.primary }]}
                          onPress={() => handleTogglePreview(track.preview_url)}
                        >
                          <Ionicons name={isPlayingThis ? 'stop' : 'play'} size={14} color={PALETTE.cream} />
                        </TouchableOpacity>
                      )}
                      <Image source={{ uri: track.capa_url }} style={styles.apiResultThumb} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.apiResultSong} numberOfLines={1}>{track.titulo}</Text>
                        <Text style={styles.apiResultMeta} numberOfLines={1}>
                          {track.genero || selectedArtistName}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* MODAL DE DESTAQUES DO PERFIL (ATÉ 3 MÚSICAS) */}
      <Modal visible={highlightsModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {appLanguage === 'en' ? 'Profile Highlights (max 3)' : 'Destaques do Perfil (máx. 3)'}
              </Text>
              <TouchableOpacity onPress={() => setHighlightsModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              {(() => {
                const uniqueRegisteredMusics = Array.from(
                  new Map(
                    records
                      .filter(r => r.musica)
                      .map(r => [r.musica!.id, r.musica!])
                  ).values()
                );
                if (uniqueRegisteredMusics.length === 0) {
                  return (
                    <Text style={[styles.catalogDesc, { marginVertical: 16 }]}>
                      {appLanguage === 'en'
                        ? 'Log at least one song in your diary to feature it here.'
                        : 'Registre pelo menos uma música no seu diário para destacá-la aqui.'}
                    </Text>
                  );
                }
                return uniqueRegisteredMusics.map(m => {
                  const isHighlighted = highlightMusicIds.includes(m.id);
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[
                        styles.apiResultRow,
                        { paddingVertical: 10 },
                        isHighlighted && { borderColor: PALETTE.primary, borderWidth: 1, borderRadius: 10, paddingHorizontal: 8 },
                      ]}
                      onPress={async () => {
                        let next: string[];
                        if (isHighlighted) {
                          next = highlightMusicIds.filter(id => id !== m.id);
                        } else {
                          if (highlightMusicIds.length >= 3) {
                            showFeedback(
                              appLanguage === 'en' ? 'Limit reached' : 'Limite atingido',
                              appLanguage === 'en' ? 'You can highlight up to 3 songs.' : 'Você pode destacar no máximo 3 músicas.'
                            );
                            return;
                          }
                          next = [...highlightMusicIds, m.id];
                        }
                        setHighlightMusicIds(next);
                        if (currentUser?.id) {
                          await SafeStorage.setItem(`@dailytrack_highlights_${currentUser.id}`, JSON.stringify(next));
                        }
                      }}
                    >
                      <Image source={{ uri: m.capa_url }} style={styles.apiResultThumb} />
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.apiResultSong} numberOfLines={1}>{m.titulo}</Text>
                        <Text style={styles.apiResultMeta} numberOfLines={1}>{m.artista}</Text>
                      </View>
                      <Ionicons
                        name={isHighlighted ? 'star' : 'star-outline'}
                        size={18}
                        color={isHighlighted ? PALETTE.primary : PALETTE.textMuted}
                      />
                    </TouchableOpacity>
                  );
                });
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL DE FEEDBACK ESTILIZADO */}
      <Modal visible={feedbackModal.visible} animationType="fade" transparent>
        <View style={styles.feedbackBackdrop}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons name="alert-circle-outline" size={26} color={PALETTE.primary} />
            </View>
            <Text style={styles.feedbackTitle}>{feedbackModal.title}</Text>
            <Text style={styles.feedbackMessage}>{feedbackModal.message}</Text>
            <TouchableOpacity
              style={[styles.buttonSubmit, { width: '100%', marginTop: 16 }]}
              onPress={() => setFeedbackModal(prev => ({ ...prev, visible: false }))}
            >
              <Text style={styles.buttonSubmitText}>{t(appLanguage, 'understood')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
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
    borderRadius: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  coverThumbnail: {
    width: 98,
    height: '100%',
    minHeight: 122,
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
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 10,
    gap: 10,
    rowGap: 6,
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
    margin: 5,
    borderRadius: 12,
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
    bottom: 16,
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
    minHeight: 64,
    flexDirection: 'row',
    backgroundColor: PALETTE.surfaceElevated,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 14,
    marginBottom: Platform.OS === 'android' ? 18 : 14,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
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
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 22,
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 16,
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
  previewPlayBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: PALETTE.surfaceElevated,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muralHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  muralToggleGroup: {
    flexDirection: 'row',
    backgroundColor: PALETTE.surface,
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    gap: 4,
  },
  muralToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  muralToggleBtnActive: {
    backgroundColor: PALETTE.surfaceElevated,
  },
  calendarContainer: {
    paddingHorizontal: 18,
    paddingBottom: 90,
  },
  calendarNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  calendarNavBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  calendarMonthTitle: {
    color: PALETTE.cream,
    fontSize: 15,
    fontWeight: '600',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calendarWeekLabel: {
    flex: 1,
    textAlign: 'center',
    color: PALETTE.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCellEmpty: {
    width: '14.28%',
    aspectRatio: 1,
  },
  calendarCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    padding: 2,
  },
  calendarCellFilled: {
    backgroundColor: PALETTE.surfaceElevated,
    borderWidth: 1,
    borderColor: PALETTE.primary,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  calendarDayText: {
    color: PALETTE.textMuted,
    fontSize: 12,
  },
  calendarDayTextFilled: {
    color: PALETTE.cream,
    fontWeight: '700',
  },
  calendarDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: PALETTE.primary,
    marginTop: 2,
  },
  insightsSection: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    marginBottom: 18,
  },
  insightBlock: {
    marginTop: 8,
  },
  insightSubTitle: {
    color: PALETTE.textMuted,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  insightLabel: {
    color: PALETTE.cream,
    fontSize: 12,
    width: 82,
  },
  insightBarBg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: PALETTE.surfaceElevated,
    overflow: 'hidden',
  },
  insightBarFill: {
    height: '100%',
    backgroundColor: PALETTE.primary,
    borderRadius: 3,
  },
  insightPct: {
    color: PALETTE.textMuted,
    fontSize: 11,
    width: 34,
    textAlign: 'right',
  },
  authHero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  authLogoBadge: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  authBrandTitle: {
    color: PALETTE.cream,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  authBrandSubtitle: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  authCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  authTabRow: {
    flexDirection: 'row',
    backgroundColor: PALETTE.bg,
    borderRadius: 10,
    padding: 4,
    marginBottom: 18,
  },
  authTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  authTabBtnActive: {
    backgroundColor: PALETTE.surfaceElevated,
  },
  authTabText: {
    color: PALETTE.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  authTabTextActive: {
    color: PALETTE.cream,
  },
  feedbackBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 10, 13, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  feedbackCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
  },
  feedbackIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PALETTE.surfaceElevated,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  feedbackTitle: {
    color: PALETTE.cream,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  feedbackMessage: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  storyCard: {
    width: '100%',
    backgroundColor: PALETTE.bg,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  storyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  storyBrand: {
    color: PALETTE.cream,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  storyStreakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PALETTE.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.borderSubtle,
  },
  storyStreakText: {
    color: PALETTE.cream,
    fontSize: 11,
    fontWeight: '700',
  },
  storyCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: PALETTE.surfaceElevated,
    marginBottom: 16,
  },
  storyTitle: {
    color: PALETTE.cream,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 4,
  },
  storyArtist: {
    color: PALETTE.textSecondary,
    fontSize: 14,
    marginBottom: 14,
  },
  storyMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  storyMoodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PALETTE.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  storyMoodText: {
    color: PALETTE.cream,
    fontSize: 12,
    fontWeight: '600',
  },
  storyDate: {
    color: PALETTE.textMuted,
    fontSize: 12,
  },
  storyComment: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
    marginTop: 12,
    lineHeight: 18,
  },
  achievementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  achievementCard: {
    width: '48%',
    backgroundColor: PALETTE.surfaceElevated,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: PALETTE.primary,
    gap: 5,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  achievementCardLocked: {
    borderColor: PALETTE.border,
    opacity: 0.85,
  },
  achievementTitle: {
    color: PALETTE.cream,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  achievementDesc: {
    color: PALETTE.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: PALETTE.bg,
  },
  modalSheet: {
    backgroundColor: PALETTE.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
    maxHeight: '85%',
  },
  modalTitle: {
    color: PALETTE.cream,
    fontSize: 17,
    fontWeight: '700',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBody: {
    marginTop: 12,
  },
});
