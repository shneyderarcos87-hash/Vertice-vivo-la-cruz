import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Car,
  Check,
  Cpu,
  Crosshair,
  Crown,
  Flame,
  Gamepad2,
  Grid3X3,
  LogIn,
  LogOut,
  Maximize2,
  Plus,
  Radio,
  Send,
  Spade,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OnlinePlatformUser, PlatformGameInvite } from '../lib/globalPresence';
import { arcadeSfx } from '../lib/arcadeAudio';
import { supabase } from '../lib/supabase';
import { DealRecord, ProfileRecord } from '../types';
import { StarRatingDisplay, StarRatingPicker } from './StarRating';
import { BlackjackGame } from './games/BlackjackGame';
import { ChessOnlineBoard } from './games/ChessOnlineBoard';
import { FighterMk3Canvas } from './games/FighterMk3Canvas';
import { PongSnesCanvas } from './games/PongSnesCanvas';
import { PokerHoldemGame } from './games/PokerHoldemGame';
import { RacingGameCanvas } from './games/RacingGameCanvas';
import { TriquiOnlineBoard } from './games/TriquiOnlineBoard';
import { WormsArtilleryCanvas } from './games/WormsArtilleryCanvas';
import { BingoGame } from './games/BingoGame';

export type GameKind = 'pong' | 'chess' | 'triqui' | 'racing' | 'blackjack' | 'mk3' | 'worms' | 'poker' | 'bingo';

export interface PendingAutoRoom {
  roomCode: string;
  game: GameKind;
  role: 'host' | 'guest';
  opponentId: string;
  opponentName: string;
}

interface GamesViewProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  globalMuted?: boolean;
  onRequireAuth: () => void;
  platformUsers?: OnlinePlatformUser[];
  onSendPlatformGameInvite?: (invite: PlatformGameInvite) => Promise<void> | void;
  pendingAutoRoom?: PendingAutoRoom | null;
  onConsumePendingAutoRoom?: () => void;
}

interface LobbyPlayer {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  zone: string;
  status: 'libre' | 'esperando' | 'en_partida';
  selectedGame: GameKind;
  openRoomCode?: string | null;
  inAppOnly?: boolean;
}

interface IncomingChallenge {
  id: string;
  fromUserId: string;
  fromName: string;
  fromAvatar: string | null;
  game: GameKind;
  roomCode: string;
}

interface ActiveRoom {
  roomCode: string;
  game: GameKind;
  role: 'host' | 'guest';
  opponentId: string;
  opponentName: string;
  opponentConnected: boolean;
}

interface GameRankingEntry {
  userId: string;
  playerName: string;
  avatarUrl?: string | null;
  zone: string;
  game: GameKind;
  wins: number;
  matches: number;
  bestScore: number;
  updatedAt: string;
}

interface GameReviewItem {
  id: string;
  game: GameKind;
  userId: string;
  userName: string;
  avatarUrl?: string | null;
  stars: number;
  comment: string;
  createdAt: string;
}

const RANKING_STORAGE_KEY = 'vv_games_ranking_v1';
const REVIEWS_STORAGE_KEY = 'vv_games_reviews_v1';

const GAME_CATALOG: Array<{
  id: GameKind;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'pong',
    title: 'Ping Pong SNES',
    subtitle: 'Clásico arcade 1v1 en vivo · primero a 7 puntos',
    icon: <Gamepad2 className="w-5 h-5" />,
  },
  {
    id: 'chess',
    title: 'Ajedrez',
    subtitle: 'Tablero completo por turnos en línea o vs CPU',
    icon: <Crown className="w-5 h-5" />,
  },
  {
    id: 'triqui',
    title: 'Triqui Online',
    subtitle: 'Clásico 3 en raya 1v1 en tiempo real desde cada cuenta',
    icon: <Grid3X3 className="w-5 h-5" />,
  },
  {
    id: 'racing',
    title: 'Carreras Vértice',
    subtitle: 'Carros, motos, bicicleta y atletismo con ranking global',
    icon: <Car className="w-5 h-5" />,
  },
  {
    id: 'blackjack',
    title: 'Blackjack 21',
    subtitle: 'Saca 21 frente a la casa y suma fichas al ranking',
    icon: <Trophy className="w-5 h-5" />,
  },
  {
    id: 'mk3',
    title: 'Mortal Kombat 3 Online',
    subtitle: 'Arena arcade retro 1v1 con combos, bloqueo y especial',
    icon: <Flame className="w-5 h-5" />,
  },
  {
    id: 'worms',
    title: 'Worms Online',
    subtitle: 'Artillería por turnos en las lomas con ángulo, fuerza y viento',
    icon: <Crosshair className="w-5 h-5" />,
  },
  {
    id: 'poker',
    title: "Póker Texas Hold'em",
    subtitle: 'Mesa de casino con flop, turn, river, apuestas y ranking',
    icon: <Spade className="w-5 h-5" />,
  },
  {
    id: 'bingo',
    title: 'Bingo La Cruz 100',
    subtitle: '100 cartones únicos, 100 fichas, sorteo justo y voz en español',
    icon: <Sparkles className="w-5 h-5" />,
  },
];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function loadLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const GamesView: React.FC<GamesViewProps> = ({
  currentUserId,
  profile,
  isGuest,
  globalMuted = false,
  onRequireAuth,
  platformUsers = [],
  onSendPlatformGameInvite,
  pendingAutoRoom = null,
  onConsumePendingAutoRoom,
}) => {
  const [selectedGame, setSelectedGame] = useState<GameKind>('pong');
  const [playMode, setPlayMode] = useState<'online' | 'cpu'>('online');
  const [muted, setMuted] = useState(false);
  const effectiveMuted = Boolean(globalMuted || muted);

  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [lobbyConnected, setLobbyConnected] = useState(false);
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingChallenge | null>(null);
  const [outgoingInviteTo, setOutgoingInviteTo] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);
  const [roomChannelReady, setRoomChannelReady] = useState<RealtimeChannel | null>(null);
  const lobbyChannelRef = useRef<RealtimeChannel | null>(null);
  const roomChannelRef = useRef<RealtimeChannel | null>(null);
  const matchCountRef = useRef(0);

  const [matchHistory, setMatchHistory] = useState<DealRecord[]>([]);
  const [rankings, setRankings] = useState<GameRankingEntry[]>(() =>
    loadLocalArray<GameRankingEntry>(RANKING_STORAGE_KEY)
  );
  const [reviews, setReviews] = useState<GameReviewItem[]>(() =>
    loadLocalArray<GameReviewItem>(REVIEWS_STORAGE_KEY)
  );
  const [rankingFilter, setRankingFilter] = useState<'all' | GameKind>('all');
  const [reviewGame, setReviewGame] = useState<GameKind>('pong');
  const [reviewStars, setReviewStars] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [gameFullscreen, setGameFullscreen] = useState(false);
  const fullscreenStageRef = useRef<HTMLDivElement | null>(null);

  const toggleGameFullscreen = useCallback((nextVal?: boolean) => {
    setGameFullscreen((prev) => {
      const target = typeof nextVal === 'boolean' ? nextVal : !prev;
      if (target) {
        try {
          const el = document.documentElement;
          if (el.requestFullscreen && !document.fullscreenElement) {
            el.requestFullscreen().catch(() => {});
          }
          const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
          if (orient?.lock && window.innerWidth < 768) {
            orient.lock('landscape').catch(() => {});
          }
        } catch {
          // ignore iframe fullscreen restriction errors
        }
      } else {
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
          const orient = screen.orientation as unknown as { unlock?: () => void };
          orient?.unlock?.();
        } catch {
          // ignore
        }
      }
      return target;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && gameFullscreen) {
        // Keep CSS fullscreen active until user taps X, only sync if needed
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gameFullscreen) {
        toggleGameFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [gameFullscreen, toggleGameFullscreen]);

  const myName = profile?.display_name || 'Vecino de La Cruz';
  const myZone = profile?.zone || 'La Cruz';
  const myAvatar = profile?.avatar_url || null;

  useEffect(() => {
    try {
      localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(rankings.slice(0, 80)));
    } catch {
      // ignore
    }
  }, [rankings]);

  useEffect(() => {
    try {
      localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(reviews.slice(0, 80)));
    } catch {
      // ignore
    }
  }, [reviews]);

  const fetchMatchHistory = useCallback(async () => {
    if (!currentUserId || isGuest) return;
    const { data } = await supabase
      .from('deals')
      .select('*')
      .eq('category', 'juego')
      .or(`buyer_id.eq.${currentUserId},seller_id.eq.${currentUserId}`)
      .order('created_at', { ascending: false })
      .limit(15);

    if (data) {
      setMatchHistory(data as DealRecord[]);
    }
  }, [currentUserId, isGuest]);

  useEffect(() => {
    fetchMatchHistory();
  }, [fetchMatchHistory]);

  const rankingsRef = useRef(rankings);
  const reviewsRef = useRef(reviews);
  useEffect(() => {
    rankingsRef.current = rankings;
  }, [rankings]);
  useEffect(() => {
    reviewsRef.current = reviews;
  }, [reviews]);

  // Auto-enter online room when an invite is accepted globally across the app
  useEffect(() => {
    if (!pendingAutoRoom) return;
    setOutgoingInviteTo(null);
    setIncomingChallenge(null);
    setNotice(null);
    setSelectedGame(pendingAutoRoom.game);
    setPlayMode('online');
    setActiveRoom({
      roomCode: pendingAutoRoom.roomCode,
      game: pendingAutoRoom.game,
      role: pendingAutoRoom.role,
      opponentId: pendingAutoRoom.opponentId,
      opponentName: pendingAutoRoom.opponentName,
      opponentConnected: true,
    });
    onConsumePendingAutoRoom?.();
  }, [pendingAutoRoom, onConsumePendingAutoRoom]);

  // Connect to shared Supabase Realtime Lobby WebSocket
  useEffect(() => {
    if (!currentUserId || isGuest) return;

    const channel = supabase.channel('vv:arcade:lobby', {
      config: {
        presence: { key: currentUserId },
      },
    });
    lobbyChannelRef.current = channel;

    const syncPresenceList = () => {
      const state = channel.presenceState<LobbyPlayer>();
      const list: LobbyPlayer[] = [];
      Object.values(state).forEach((entries) => {
        if (entries && entries.length > 0) {
          list.push(entries[0]);
        }
      });
      setLobbyPlayers(list);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresenceList)
      .on('presence', { event: 'join' }, syncPresenceList)
      .on('presence', { event: 'leave' }, syncPresenceList)
      .on('broadcast', { event: 'arcade:invite' }, ({ payload }) => {
        if (!payload || payload.toUserId !== currentUserId) return;
        arcadeSfx.challengeAlert(effectiveMuted);
        setIncomingChallenge({
          id: String(payload.roomCode || Date.now()),
          fromUserId: String(payload.fromUserId),
          fromName: String(payload.fromName || 'Jugador'),
          fromAvatar: (payload.fromAvatar as string | null) || null,
          game: (payload.game as GameKind) || 'pong',
          roomCode: String(payload.roomCode),
        });
      })
      .on('broadcast', { event: 'arcade:accept' }, ({ payload }) => {
        if (!payload || payload.toUserId !== currentUserId) return;
        setOutgoingInviteTo(null);
        setNotice(null);
        const acceptedGame = (payload.game as GameKind) || 'pong';
        setSelectedGame(acceptedGame);
        setPlayMode('online');
        setActiveRoom({
          roomCode: String(payload.roomCode),
          game: acceptedGame,
          role: 'host',
          opponentId: String(payload.fromUserId),
          opponentName: String(payload.fromName || 'Rival'),
          opponentConnected: true,
        });
      })
      .on('broadcast', { event: 'arcade:decline' }, ({ payload }) => {
        if (!payload || payload.toUserId !== currentUserId) return;
        setOutgoingInviteTo(null);
        setNotice(`${payload.fromName || 'El jugador'} no pudo aceptar el reto ahora.`);
      })
      .on('broadcast', { event: 'arcade:ranking_up' }, ({ payload }) => {
        const entry = payload as GameRankingEntry;
        if (!entry?.userId || !entry?.game) return;
        setRankings((prev) => {
          const idx = prev.findIndex((r) => r.userId === entry.userId && r.game === entry.game);
          if (idx === -1) return [entry, ...prev];
          const updated = [...prev];
          updated[idx] = {
            ...entry,
            wins: Math.max(updated[idx].wins, entry.wins),
            matches: Math.max(updated[idx].matches, entry.matches),
            bestScore: Math.max(updated[idx].bestScore, entry.bestScore),
          };
          return updated;
        });
      })
      .on('broadcast', { event: 'arcade:review_add' }, ({ payload }) => {
        const item = payload as GameReviewItem;
        if (!item?.id) return;
        setReviews((prev) => {
          if (prev.some((r) => r.id === item.id)) return prev;
          return [item, ...prev].slice(0, 80);
        });
      })
      .on('broadcast', { event: 'arcade:board_sync_req' }, () => {
        if (rankingsRef.current.length > 0 || reviewsRef.current.length > 0) {
          channel.send({
            type: 'broadcast',
            event: 'arcade:board_sync_res',
            payload: {
              rankings: rankingsRef.current.slice(0, 30),
              reviews: reviewsRef.current.slice(0, 30),
            },
          });
        }
      })
      .on('broadcast', { event: 'arcade:board_sync_res' }, ({ payload }) => {
        const p = payload as { rankings?: GameRankingEntry[]; reviews?: GameReviewItem[] };
        if (Array.isArray(p?.rankings)) {
          setRankings((prev) => {
            const map = new Map<string, GameRankingEntry>();
            [...prev, ...p.rankings!].forEach((r) => {
              const key = `${r.userId}::${r.game}`;
              const cur = map.get(key);
              if (!cur || r.wins > cur.wins || r.bestScore > cur.bestScore) {
                map.set(key, r);
              }
            });
            return Array.from(map.values());
          });
        }
        if (Array.isArray(p?.reviews)) {
          setReviews((prev) => {
            const map = new Map<string, GameReviewItem>();
            [...p.reviews!, ...prev].forEach((rv) => {
              if (rv?.id) map.set(rv.id, rv);
            });
            return Array.from(map.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setLobbyConnected(true);
          await channel.track({
            userId: currentUserId,
            displayName: myName,
            avatarUrl: myAvatar,
            zone: myZone,
            status: activeRoom
              ? activeRoom.opponentConnected
                ? 'en_partida'
                : 'esperando'
              : 'libre',
            selectedGame,
            openRoomCode: activeRoom && !activeRoom.opponentConnected ? activeRoom.roomCode : null,
          } satisfies LobbyPlayer);
          channel.send({
            type: 'broadcast',
            event: 'arcade:board_sync_req',
            payload: { from: currentUserId },
          });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setLobbyConnected(false);
        }
      });

    return () => {
      setLobbyConnected(false);
      supabase.removeChannel(channel);
      lobbyChannelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, isGuest]);

  // Update presence metadata when game, activeRoom or profile changes
  useEffect(() => {
    const ch = lobbyChannelRef.current;
    if (!ch || !lobbyConnected || !currentUserId || isGuest) return;
    ch.track({
      userId: currentUserId,
      displayName: myName,
      avatarUrl: myAvatar,
      zone: myZone,
      status: activeRoom
        ? activeRoom.opponentConnected
          ? 'en_partida'
          : 'esperando'
        : 'libre',
      selectedGame,
      openRoomCode: activeRoom && !activeRoom.opponentConnected ? activeRoom.roomCode : null,
    } satisfies LobbyPlayer).catch(() => {});
  }, [activeRoom, currentUserId, isGuest, lobbyConnected, myAvatar, myName, myZone, selectedGame]);

  // Dedicated WebSocket Room Channel when inside an active online match
  useEffect(() => {
    if (!activeRoom || !currentUserId) {
      if (roomChannelRef.current) {
        supabase.removeChannel(roomChannelRef.current);
        roomChannelRef.current = null;
      }
      setRoomChannelReady(null);
      return;
    }

    const ch = supabase.channel(`vv:arcade:room:${activeRoom.roomCode}`, {
      config: {
        presence: { key: currentUserId },
      },
    });
    roomChannelRef.current = ch;

    ch.on('broadcast', { event: 'room:hello' }, ({ payload }) => {
      if (!payload || payload.userId === currentUserId) return;
      setActiveRoom((prev) =>
        prev
          ? {
              ...prev,
              opponentId: String(payload.userId),
              opponentName: String(payload.displayName || prev.opponentName),
              opponentConnected: true,
            }
          : null
      );
      if (activeRoom.role === 'host') {
        ch.send({
          type: 'broadcast',
          event: 'room:welcome',
          payload: {
            userId: currentUserId,
            displayName: myName,
            game: activeRoom.game,
          },
        });
      }
    })
      .on('broadcast', { event: 'room:welcome' }, ({ payload }) => {
        if (!payload || payload.userId === currentUserId) return;
        setActiveRoom((prev) =>
          prev
            ? {
                ...prev,
                opponentId: String(payload.userId),
                opponentName: String(payload.displayName || prev.opponentName),
                opponentConnected: true,
                game: (payload.game as GameKind) || prev.game,
              }
            : null
        );
      })
      .on('broadcast', { event: 'room:leave' }, ({ payload }) => {
        if (!payload || payload.userId === currentUserId) return;
        setNotice(`${activeRoom.opponentName} salió de la mesa.`);
        setActiveRoom((prev) => (prev ? { ...prev, opponentConnected: false } : null));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRoomChannelReady(ch);
          ch.send({
            type: 'broadcast',
            event: 'room:hello',
            payload: {
              userId: currentUserId,
              displayName: myName,
            },
          });
        }
      });

    return () => {
      supabase.removeChannel(ch);
      roomChannelRef.current = null;
      setRoomChannelReady(null);
    };
  }, [activeRoom?.roomCode, activeRoom?.role, activeRoom?.game, currentUserId, myName]);

  const recordRankingPoints = useCallback(
    (game: GameKind, didWin: boolean, pointsEarned: number) => {
      if (!currentUserId || isGuest) return;
      setRankings((prev) => {
        const idx = prev.findIndex((r) => r.userId === currentUserId && r.game === game);
        const existing = idx >= 0 ? prev[idx] : null;
        const nextEntry: GameRankingEntry = {
          userId: currentUserId,
          playerName: myName,
          avatarUrl: myAvatar,
          zone: myZone,
          game,
          wins: (existing?.wins || 0) + (didWin ? 1 : 0),
          matches: (existing?.matches || 0) + 1,
          bestScore: Math.max(existing?.bestScore || 0, pointsEarned),
          updatedAt: new Date().toISOString(),
        };
        lobbyChannelRef.current?.send({
          type: 'broadcast',
          event: 'arcade:ranking_up',
          payload: nextEntry,
        });
        if (idx === -1) return [nextEntry, ...prev];
        const next = [...prev];
        next[idx] = nextEntry;
        return next;
      });
    },
    [currentUserId, isGuest, myAvatar, myName, myZone]
  );

  const handleChallengePlayer = async (target: LobbyPlayer) => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    const roomCode = generateRoomCode();
    const gameTitle = GAME_CATALOG.find((g) => g.id === selectedGame)?.title || selectedGame;
    setOutgoingInviteTo(target.displayName);
    setNotice(`Invitación enviada a ${target.displayName} para ${gameTitle}.`);

    if (lobbyChannelRef.current) {
      await lobbyChannelRef.current.send({
        type: 'broadcast',
        event: 'arcade:invite',
        payload: {
          toUserId: target.userId,
          fromUserId: currentUserId,
          fromName: myName,
          fromAvatar: myAvatar,
          game: selectedGame,
          roomCode,
        },
      });
    }

    if (onSendPlatformGameInvite) {
      await onSendPlatformGameInvite({
        inviteId: roomCode,
        fromUserId: currentUserId,
        fromName: myName,
        fromAvatar: myAvatar,
        toUserId: target.userId,
        game: selectedGame,
        gameTitle,
        roomCode,
        createdAt: new Date().toISOString(),
      });
    }
  };

  const handleAcceptChallenge = async () => {
    if (!incomingChallenge || !lobbyChannelRef.current || !currentUserId) return;
    const ch = incomingChallenge;
    setIncomingChallenge(null);
    setSelectedGame(ch.game);
    setPlayMode('online');

    await lobbyChannelRef.current.send({
      type: 'broadcast',
      event: 'arcade:accept',
      payload: {
        toUserId: ch.fromUserId,
        fromUserId: currentUserId,
        fromName: myName,
        game: ch.game,
        roomCode: ch.roomCode,
      },
    });

    setActiveRoom({
      roomCode: ch.roomCode,
      game: ch.game,
      role: 'guest',
      opponentId: ch.fromUserId,
      opponentName: ch.fromName,
      opponentConnected: true,
    });
  };

  const handleDeclineChallenge = async () => {
    if (!incomingChallenge || !lobbyChannelRef.current || !currentUserId) return;
    const ch = incomingChallenge;
    setIncomingChallenge(null);
    await lobbyChannelRef.current.send({
      type: 'broadcast',
      event: 'arcade:decline',
      payload: {
        toUserId: ch.fromUserId,
        fromName: myName,
      },
    });
  };

  const handleCreateOpenTable = () => {
    const code = generateRoomCode();
    setPlayMode('online');
    setNotice(null);
    setActiveRoom({
      roomCode: code,
      game: selectedGame,
      role: 'host',
      opponentId: '',
      opponentName: 'Esperando rival...',
      opponentConnected: false,
    });
  };

  const handleJoinRoomByCode = (codeRaw: string, gameOverride?: GameKind, hostPlayer?: LobbyPlayer) => {
    const code = codeRaw.trim().toUpperCase();
    if (code.length < 3) return;
    const nextGame = gameOverride || selectedGame;
    setSelectedGame(nextGame);
    setPlayMode('online');
    setJoinCodeInput('');
    setNotice(null);
    setActiveRoom({
      roomCode: code,
      game: nextGame,
      role: 'guest',
      opponentId: hostPlayer?.userId || '',
      opponentName: hostPlayer?.displayName || `Anfitrión (${code})`,
      opponentConnected: true,
    });
  };

  const handleLeaveRoom = async () => {
    if (roomChannelRef.current && currentUserId) {
      await roomChannelRef.current.send({
        type: 'broadcast',
        event: 'room:leave',
        payload: { userId: currentUserId },
      });
    }
    setActiveRoom(null);
    setRoomChannelReady(null);
  };

  const saveOnlineMatchResult = useCallback(
    async (winnerSide: 'p1' | 'p2' | 'draw', scoreSummary: string, topScore: number) => {
      if (!activeRoom || !currentUserId) return;
      const mySide = activeRoom.role === 'host' ? 'p1' : 'p2';
      const iWon = winnerSide === mySide;
      recordRankingPoints(activeRoom.game, iWon, topScore);

      if (activeRoom.role !== 'host' || !activeRoom.opponentId) return;

      matchCountRef.current += 1;
      const p1Name = myName;
      const p2Name = activeRoom.opponentName;
      const winnerName =
        winnerSide === 'draw' ? 'Empate' : winnerSide === 'p1' ? p1Name : p2Name;

      await supabase.from('deals').insert({
        buyer_id: currentUserId,
        seller_id: activeRoom.opponentId,
        category: 'juego',
        status: 'completed',
        agreed_value: topScore,
        notes: `${GAME_CATALOG.find((g) => g.id === activeRoom.game)?.title || activeRoom.game} · ${p1Name} vs ${p2Name} · Ganó: ${winnerName} (${scoreSummary})`,
      });

      await supabase.from('app_events').insert({
        actor_id: currentUserId,
        event_type: 'game_match_completed',
        entity_type: 'juego',
        entity_id: activeRoom.game,
        metadata: { winnerName, scoreSummary },
      });

      fetchMatchHistory();
    },
    [activeRoom, currentUserId, fetchMatchHistory, myName, recordRankingPoints]
  );

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!reviewText.trim()) return;

    const item: GameReviewItem = {
      id: `${currentUserId}-${Date.now()}`,
      game: reviewGame,
      userId: currentUserId,
      userName: myName,
      avatarUrl: myAvatar,
      stars: reviewStars,
      comment: reviewText.trim(),
      createdAt: new Date().toISOString(),
    };

    setReviews((prev) => [item, ...prev].slice(0, 80));
    setReviewText('');
    await lobbyChannelRef.current?.send({
      type: 'broadcast',
      event: 'arcade:review_add',
      payload: item,
    });
    await supabase.from('app_events').insert({
      actor_id: currentUserId,
      event_type: 'game_review',
      entity_type: 'juego',
      entity_id: reviewGame,
      metadata: { stars: reviewStars, comment: item.comment },
    });
  };

  const otherPlayers = useMemo(() => {
    const byUser = new Map<string, LobbyPlayer>();
    lobbyPlayers.forEach((p) => {
      if (!p.userId || p.userId === currentUserId) return;
      byUser.set(p.userId, { ...p, inAppOnly: false });
    });
    platformUsers.forEach((u) => {
      if (!u.userId || u.isGuest || u.userId === currentUserId) return;
      if (!byUser.has(u.userId)) {
        byUser.set(u.userId, {
          userId: u.userId,
          displayName: u.displayName || 'Vecino de La Cruz',
          avatarUrl: u.avatarUrl || null,
          zone: u.zone || 'La Cruz',
          status: 'libre',
          selectedGame,
          inAppOnly: true,
        });
      }
    });
    return Array.from(byUser.values());
  }, [lobbyPlayers, platformUsers, currentUserId, selectedGame]);

  const totalConnectedCount = useMemo(
    () => Math.max(1, otherPlayers.length + (currentUserId && !isGuest ? 1 : 0)),
    [otherPlayers.length, currentUserId, isGuest]
  );

  const visibleRankings = useMemo(() => {
    return rankings
      .filter((r) => rankingFilter === 'all' || r.game === rankingFilter)
      .sort((a, b) => b.wins * 100 + b.bestScore - (a.wins * 100 + a.bestScore))
      .slice(0, 15);
  }, [rankingFilter, rankings]);

  const gameRatingsSummary = useMemo(() => {
    const keys: GameKind[] = ['pong', 'chess', 'triqui', 'racing', 'blackjack', 'mk3', 'worms', 'poker', 'bingo'];
    const out: Record<GameKind, { avg: number; count: number }> = {
      pong: { avg: 0, count: 0 },
      chess: { avg: 0, count: 0 },
      triqui: { avg: 0, count: 0 },
      racing: { avg: 0, count: 0 },
      blackjack: { avg: 0, count: 0 },
      mk3: { avg: 0, count: 0 },
      worms: { avg: 0, count: 0 },
      poker: { avg: 0, count: 0 },
      bingo: { avg: 0, count: 0 },
    };
    keys.forEach((g) => {
      const items = reviews.filter((r) => r.game === g);
      if (items.length > 0) {
        const sum = items.reduce((acc, r) => acc + r.stars, 0);
        out[g] = { avg: sum / items.length, count: items.length };
      }
    });
    return out;
  }, [reviews]);

  const visibleReviews = useMemo(
    () => reviews.filter((r) => rankingFilter === 'all' || r.game === rankingFilter).slice(0, 20),
    [rankingFilter, reviews]
  );

  if (!currentUserId || isGuest) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4 shadow-sm">
        <Gamepad2 className="w-12 h-12 text-[#16b84e] mx-auto" />
        <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          Sala de Juegos Online
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Inicia sesión o crea tu perfil en Vértice Vivo para jugar Ping Pong SNES, Ajedrez o Triqui en línea con otros vecinos conectados y subir en el ranking.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>iniciar sesión o crear perfil</span>
        </button>
      </div>
    );
  }

  const player1Display = activeRoom
    ? activeRoom.role === 'host'
      ? myName
      : activeRoom.opponentName
    : myName;
  const player2Display = activeRoom
    ? activeRoom.role === 'host'
      ? activeRoom.opponentName
      : myName
    : 'CPU La Cruz';

  const opponentAvatarUrl = activeRoom
    ? lobbyPlayers.find((p) => p.userId === activeRoom.opponentId)?.avatarUrl || null
    : null;
  const player1AvatarUrl = activeRoom
    ? activeRoom.role === 'host'
      ? profile?.avatar_url || null
      : opponentAvatarUrl
    : profile?.avatar_url || null;
  const player2AvatarUrl = activeRoom
    ? activeRoom.role === 'host'
      ? opponentAvatarUrl
      : profile?.avatar_url || null
    : null;

  const renderMatchupBar = (isOnline: boolean) => (
    <div className="rounded-xl bg-gradient-to-r from-[#0d3b20] via-[#133024] to-[#0f172a] border border-emerald-700/50 px-3 py-1.5 flex items-center justify-between gap-2 text-white shadow-sm">
      <div className="flex items-center gap-1.5 min-w-0">
        {player1AvatarUrl ? (
          <img
            src={player1AvatarUrl}
            alt={player1Display}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover ring-1.5 ring-[#16b84e] shrink-0"
          />
        ) : (
          <div className="w-6 h-6 rounded-full bg-[#16b84e] text-white font-display font-extrabold text-[10px] flex items-center justify-center ring-1.5 ring-white/40 shrink-0">
            {player1Display.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 leading-tight">
          <p className="text-[11px] font-extrabold truncate">{player1Display}</p>
          <p className="text-[9px] text-emerald-200/80 uppercase font-bold">Jugador 1</p>
        </div>
      </div>

      <span className="px-1.5 py-0.5 rounded-md bg-[#ffd62e] text-slate-950 font-display font-black text-[10px] shrink-0">
        VS
      </span>

      <div className="flex items-center gap-1.5 min-w-0 justify-end text-right">
        <div className="min-w-0 leading-tight">
          <p className="text-[11px] font-extrabold truncate">{isOnline ? player2Display : 'CPU La Cruz'}</p>
          <p className="text-[9px] text-amber-200/85 uppercase font-bold">
            {isOnline ? 'Jugador 2' : 'CPU'}
          </p>
        </div>
        {isOnline ? (
          player2AvatarUrl ? (
            <img
              src={player2AvatarUrl}
              alt={player2Display}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover ring-1.5 ring-[#ffd62e] shrink-0"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-display font-extrabold text-[10px] flex items-center justify-center ring-1.5 ring-white/40 shrink-0">
              {player2Display.slice(0, 1).toUpperCase()}
            </div>
          )
        ) : (
          <div className="w-6 h-6 rounded-full bg-slate-800 border border-[#ffd62e]/80 text-[#ffd62e] flex items-center justify-center shrink-0">
            <Cpu className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Gamepad2 className="w-7 h-7 text-[#16b84e]" />
            <span>Sala de Juegos Online</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ping Pong SNES, Ajedrez y Triqui Online 1v1 desde tu celular o PC + Ranking comunitario.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPlayersModal(true)}
            className="min-h-[46px] px-4 py-2 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Radio className={`w-4 h-4 ${lobbyConnected || platformUsers.length > 0 ? 'animate-pulse' : ''}`} />
            <span className="tabular-nums">{totalConnectedCount}</span>
            <span>activos · retar 1v1</span>
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-h-[46px] px-3.5 py-2 rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-[#16b84e]" />}
            <span>{muted ? 'sin sonido' : 'sonido activo'}</span>
          </button>
        </div>
      </div>

      {/* Incoming Challenge Alert */}
      {incomingChallenge && (
        <div className="rounded-2xl bg-[#0d3b20] text-white p-4 flex flex-wrap items-center justify-between gap-4 shadow-md border border-[#16b84e]">
          <div className="flex items-center gap-3 min-w-0">
            {incomingChallenge.fromAvatar ? (
              <img
                src={incomingChallenge.fromAvatar}
                alt={incomingChallenge.fromName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border-2 border-[#ffd62e] shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center font-bold shrink-0">
                {incomingChallenge.fromName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#ffd62e]">Reto en vivo recibido</p>
              <p className="text-sm font-bold truncate">
                {incomingChallenge.fromName} te invita a jugar{' '}
                {GAME_CATALOG.find((g) => g.id === incomingChallenge.game)?.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAcceptChallenge}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>aceptar y jugar</span>
            </button>
            <button
              type="button"
              onClick={handleDeclineChallenge}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>rechazar</span>
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Online Match Room */}
      {activeRoom ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-500">
                Mesa en línea · Código <b className="font-mono text-slate-900 dark:text-white">{activeRoom.roomCode}</b> ·{' '}
                {GAME_CATALOG.find((g) => g.id === activeRoom.game)?.title}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {activeRoom.opponentConnected
                  ? `${player1Display} vs ${player2Display}`
                  : `Mesa abierta (${activeRoom.roomCode}) · Comparte el código o espera a que un vecino pulse "unirse"`}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>salir de la mesa</span>
            </button>
          </div>

          {!activeRoom.opponentConnected ? (
            <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
              <Users className="w-10 h-10 text-[#16b84e] mx-auto" />
              <h2 className="font-display text-xl font-extrabold">
                Esperando a tu rival en la mesa <span className="font-mono text-[#16b84e]">{activeRoom.roomCode}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Tu mesa ya aparece visible para todos los usuarios conectados en la sala. Apenas alguien se una, el juego comenzará automáticamente.
              </p>
            </div>
          ) : (
            <div
              ref={fullscreenStageRef}
              className={
                gameFullscreen
                  ? 'vv-game-fullscreen'
                  : 'relative space-y-3'
              }
            >
              {gameFullscreen ? (
                <button
                  type="button"
                  onClick={() => toggleGameFullscreen(false)}
                  aria-label="Cerrar pantalla completa"
                  className="fixed top-2.5 right-2.5 z-[100] w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs border border-white/50 text-white flex items-center justify-center cursor-pointer shadow-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => toggleGameFullscreen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span>Pantalla completa</span>
                  </button>
                </div>
              )}

              {!gameFullscreen && renderMatchupBar(true)}
              {activeRoom.game === 'pong' && (
                <PongSnesCanvas
                  mode="online"
                  role={activeRoom.role}
                  roomChannel={roomChannelReady}
                  player1Name={player1Display}
                  player2Name={player2Display}
                  muted={effectiveMuted}
                  fullscreen={gameFullscreen}
                  onMatchFinished={(w, s1, s2) =>
                    saveOnlineMatchResult(w, `${s1}-${s2}`, Math.max(s1, s2))
                  }
                />
              )}
              {activeRoom.game === 'chess' && (
                <ChessOnlineBoard
                  mode="online"
                  role={activeRoom.role}
                  roomChannel={roomChannelReady}
                  player1Name={player1Display}
                  player2Name={player2Display}
                  muted={effectiveMuted}
                  onMatchFinished={(w) => saveOnlineMatchResult(w, 'Jaque mate / Fin', 1)}
                />
              )}
              {activeRoom.game === 'triqui' && (
                <TriquiOnlineBoard
                  mode="online"
                  role={activeRoom.role}
                  roomChannel={roomChannelReady}
                  player1Name={player1Display}
                  player2Name={player2Display}
                  muted={effectiveMuted}
                  onMatchFinished={(w, s1, s2) =>
                    saveOnlineMatchResult(w, `Triqui ${s1}-${s2}`, Math.max(s1, s2, 1))
                  }
                />
              )}
            </div>
          )}
        </div>
      ) : (
        /* Lobby + Game Selector */
        <div className="space-y-6">
          {/* Games Catalog Grid (9 Playable Games) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {GAME_CATALOG.map((g) => {
              const active = selectedGame === g.id;
              const rating = gameRatingsSummary[g.id];
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSelectedGame(g.id);
                    if (g.id === 'bingo') setPlayMode('cpu');
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    active
                      ? 'bg-[#0d3b20] border-[#16b84e] text-white shadow-md'
                      : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#16b84e] text-white' : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e]'
                    }`}
                  >
                    {g.icon}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="font-display font-bold text-sm sm:text-base">{g.title}</h2>
                    <p className={`text-xs ${active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                      {g.subtitle}
                    </p>
                    {rating.count > 0 && (
                      <StarRatingDisplay average={rating.avg} count={rating.count} size="sm" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mode Toggle: Online Multiplayer vs Practice CPU */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlayMode('online')}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  playMode === 'online'
                    ? 'bg-[#16b84e] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                multijugador en línea
              </button>
              <button
                type="button"
                onClick={() => setPlayMode('cpu')}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  playMode === 'cpu'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                práctica vs cpu
              </button>
            </div>

            {playMode === 'online' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateOpenTable}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>abrir mesa pública</span>
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleJoinRoomByCode(joinCodeInput);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Código..."
                    className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono uppercase"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    entrar
                  </button>
                </form>
              </div>
            )}
          </div>

          {playMode === 'cpu' ? (
            <div
              className={
                gameFullscreen
                  ? 'vv-game-fullscreen'
                  : 'relative space-y-3'
              }
            >
              {/* In fullscreen: ONLY ONE close button floating over the top-right corner */}
              {gameFullscreen ? (
                <button
                  type="button"
                  onClick={() => toggleGameFullscreen(false)}
                  aria-label="Cerrar pantalla completa"
                  className="fixed top-2.5 right-2.5 z-[100] w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs border border-white/50 text-white flex items-center justify-center cursor-pointer shadow-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setPlayMode('online')}
                    aria-label="Volver del juego"
                    className="w-10 h-10 rounded-full border border-slate-300 dark:border-white/50 bg-slate-900/75 text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGameFullscreen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span>Pantalla completa</span>
                  </button>
                </div>
              )}

              {!gameFullscreen && renderMatchupBar(false)}

              <div className={gameFullscreen ? 'w-full h-full flex flex-col justify-center overflow-auto' : ''}>
                {selectedGame === 'pong' && (
                  <PongSnesCanvas
                    mode="cpu"
                    role="host"
                    roomChannel={null}
                    player1Name={myName}
                    player2Name="CPU La Cruz"
                    muted={effectiveMuted}
                    fullscreen={gameFullscreen}
                    onMatchFinished={(w, s1) => recordRankingPoints('pong', w === 'p1', s1)}
                  />
                )}
                {selectedGame === 'chess' && (
                  <ChessOnlineBoard
                    mode="cpu"
                    role="host"
                    roomChannel={null}
                    player1Name={myName}
                    player2Name="CPU La Cruz"
                    muted={effectiveMuted}
                    onMatchFinished={(w) => recordRankingPoints('chess', w === 'p1', w === 'p1' ? 10 : 2)}
                  />
                )}
                {selectedGame === 'triqui' && (
                  <TriquiOnlineBoard
                    mode="cpu"
                    role="host"
                    roomChannel={null}
                    player1Name={myName}
                    player2Name="CPU La Cruz"
                    muted={effectiveMuted}
                    onMatchFinished={(w, s1) => recordRankingPoints('triqui', w === 'p1', s1)}
                  />
                )}
                {selectedGame === 'racing' && (
                  <RacingGameCanvas
                    muted={effectiveMuted}
                    fullscreen={gameFullscreen}
                    onMatchFinish={(res, score) => recordRankingPoints('racing', res === 'win', score)}
                  />
                )}
                {selectedGame === 'blackjack' && (
                  <BlackjackGame
                    playerName={myName}
                    playerAvatar={profile?.avatar_url || null}
                    onMatchFinish={(res, chips) => recordRankingPoints('blackjack', res === 'win', chips)}
                  />
                )}
                {selectedGame === 'mk3' && (
                  <FighterMk3Canvas
                    muted={effectiveMuted}
                    fullscreen={gameFullscreen}
                    onMatchFinish={(res, score) => recordRankingPoints('mk3', res === 'win', score)}
                  />
                )}
                {selectedGame === 'worms' && (
                  <WormsArtilleryCanvas
                    fullscreen={gameFullscreen}
                    onMatchFinish={(res, score) => recordRankingPoints('worms', res === 'win', score)}
                  />
                )}
                {selectedGame === 'poker' && (
                  <PokerHoldemGame
                    playerName={myName}
                    playerAvatar={profile?.avatar_url || null}
                    onMatchFinish={(res, chips) => recordRankingPoints('poker', res === 'win', chips)}
                  />
                )}
                {selectedGame === 'bingo' && (
                  <BingoGame
                    muted={effectiveMuted}
                    fullscreen={gameFullscreen}
                    onMatchFinish={(res, score) => recordRankingPoints('bingo', res === 'win', score)}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Live Connected Players Lobby */}
              <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#16b84e]" />
                    <span>Jugadores conectados ahora ({otherPlayers.length})</span>
                  </h2>
                  {outgoingInviteTo && (
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                      Esperando respuesta de {outgoingInviteTo}...
                    </span>
                  )}
                </div>

                {otherPlayers.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Aún no hay otro jugador conectado en la sala en este instante.
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Puedes pulsar <b>abrir mesa pública</b> para jugar Ping Pong, Ajedrez o Triqui desde cada cuenta en línea, o usar <b>práctica vs cpu</b>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {otherPlayers.map((pl) => (
                      <div
                        key={pl.userId}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {pl.avatarUrl ? (
                            <img
                              src={pl.avatarUrl}
                              alt={pl.displayName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover ring-2 ring-[#16b84e]/60 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#16b84e] font-bold flex items-center justify-center shrink-0">
                              {pl.displayName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-display font-bold text-sm truncate">
                              {pl.displayName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {pl.zone} ·{' '}
                              {pl.openRoomCode
                                ? `Mesa abierta (${pl.openRoomCode})`
                                : pl.status === 'en_partida'
                                  ? 'Jugando una partida'
                                  : 'Disponible para jugar'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {pl.openRoomCode ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleJoinRoomByCode(pl.openRoomCode!, pl.selectedGame, pl)
                              }
                              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer"
                            >
                              unirse a mesa
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={pl.status === 'en_partida'}
                              onClick={() => handleChallengePlayer(pl)}
                              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              <span>retar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Match History Card */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#ffd62e]" />
                  <span>Mis partidas recientes</span>
                </h2>
                {matchHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aquí aparecerá tu historial de partidas en línea jugadas con tu perfil.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {matchHistory.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                      >
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {m.notes || 'Partida completada'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {new Date(m.created_at).toLocaleString('es-CO')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RANKING DE LOS 3 JUEGOS + VALORACIÓN 5 ESTRELLAS Y COMENTARIOS */}
          <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#ffd62e]" />
                  <span>Ranking y valoraciones de los 9 juegos</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mejores puntuaciones globales de perfiles registrados en Ping Pong, Ajedrez, Triqui, Carreras, Blackjack, MK3, Worms, Póker y Bingo.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'todos' },
                  { id: 'pong' as const, label: 'ping pong' },
                  { id: 'chess' as const, label: 'ajedrez' },
                  { id: 'triqui' as const, label: 'triqui' },
                  { id: 'racing' as const, label: 'carreras' },
                  { id: 'blackjack' as const, label: 'blackjack' },
                  { id: 'mk3' as const, label: 'mk3' },
                  { id: 'worms' as const, label: 'worms' },
                  { id: 'poker' as const, label: 'póker' },
                  { id: 'bingo' as const, label: 'bingo' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRankingFilter(f.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                      rankingFilter === f.id
                        ? 'bg-[#16b84e] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Top Registered Players Ranking */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  Mejores puntuaciones por perfil
                </h3>
                {visibleRankings.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Juega una partida en Ping Pong, Ajedrez o Triqui para registrar tu puntuación en el ranking de Vértice Vivo.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {visibleRankings.map((entry, idx) => {
                      const gameTitle = GAME_CATALOG.find((g) => g.id === entry.game)?.title || entry.game;
                      return (
                        <div
                          key={`${entry.userId}-${entry.game}`}
                          className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                                idx === 0
                                  ? 'bg-[#ffd62e] text-slate-950'
                                  : idx === 1
                                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                                    : idx === 2
                                      ? 'bg-amber-700 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-[#16b84e] font-bold text-xs flex items-center justify-center shrink-0">
                              {entry.playerName.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {entry.playerName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {gameTitle} · {entry.zone}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-extrabold text-[#16b84e] tabular-nums">
                              {entry.wins} victoria{entry.wins === 1 ? '' : 's'}
                            </p>
                            <p className="text-[10px] text-slate-400 tabular-nums">
                              Mejor marca: {entry.bestScore} · {entry.matches} part.
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 5-Star Ratings & Comments */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  Calificaciones de 5 estrellas y comentarios
                </h3>

                <form onSubmit={handleSubmitReview} className="space-y-2.5 rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={reviewGame}
                      onChange={(e) => setReviewGame(e.target.value as GameKind)}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      <option value="pong">Ping Pong SNES</option>
                      <option value="chess">Ajedrez</option>
                      <option value="triqui">Triqui Online</option>
                      <option value="racing">Carreras Vértice</option>
                      <option value="blackjack">Blackjack 21</option>
                      <option value="mk3">Mortal Kombat 3 Online</option>
                      <option value="worms">Worms Online</option>
                      <option value="poker">Póker Texas Hold&apos;em</option>
                      <option value="bingo">Bingo La Cruz 100</option>
                    </select>
                    <StarRatingPicker
                      value={reviewStars}
                      onChange={setReviewStars}
                      label="Estrellas:"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={220}
                      value={reviewText}
                      onChange={(e) => setReviewText(e.target.value)}
                      placeholder="Comenta tu experiencia o reta a otros..."
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!reviewText.trim()}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>publicar</span>
                    </button>
                  </div>
                </form>

                {visibleReviews.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Sé el primero en dejar una calificación con estrellas y comentario sobre nuestros 3 juegos.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {visibleReviews.map((rv) => (
                      <div
                        key={rv.id}
                        className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {rv.userName} ·{' '}
                            <span className="text-[#16b84e]">
                              {GAME_CATALOG.find((g) => g.id === rv.game)?.title}
                            </span>
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= rv.stars
                                    ? 'fill-[#ffd62e] text-[#ffd62e]'
                                    : 'text-slate-300 dark:text-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{rv.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
      {/* Active Players Quick Challenge Modal */}
      {showPlayersModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowPlayersModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl vv-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#16b84e]" />
                <span>Activos en la plataforma ({totalConnectedCount})</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowPlayersModal(false)}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Toca el nombre de cualquier persona conectada para enviarle una solicitud de juego 1v1 en{' '}
              <b>{GAME_CATALOG.find((g) => g.id === selectedGame)?.title}</b>.
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {otherPlayers.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Por ahora solo estás tú en línea ({myName}). ¡Abre una mesa o practica mientras entra alguien!
                </p>
              ) : (
                otherPlayers.map((pl) => (
                  <button
                    key={pl.userId}
                    type="button"
                    onClick={() => {
                      handleChallengePlayer(pl);
                      setShowPlayersModal(false);
                    }}
                    className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] p-3 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16b84e] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                          {pl.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {pl.zone} · {pl.inAppOnly ? 'En la app' : 'En juegos'}
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-[#16b84e] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                      <Swords className="w-3.5 h-3.5" />
                      Retar
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
