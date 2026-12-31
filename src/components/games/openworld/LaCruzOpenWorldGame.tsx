import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  DoorOpen,
  Droplets,
  ExternalLink,
  Feather,
  Globe2,
  Heart,
  KeyRound,
  LayoutGrid,
  MapPin,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Mountain,
  Pencil,
  Phone,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Settings2,
  Shield,
  Shirt,
  Sparkles,
  Store,
  Sun,
  Swords,
  Trash2,
  UserCircle2,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { LocationScope, getLocationKey } from '../../../lib/locationScope';
import { AppScreen, ParsedPost, ProfileRecord, RadioStationItem } from '../../../types';
import { supabase } from '../../../lib/supabase';
import { arcadeSfx } from '../../../lib/arcadeAudio';
import { notifyInfo, notifySuccess, showAppPopup } from '../../../lib/appNotice';
import { buildGoogleEarthUrl, LaCruzGoogleMap } from '../../LaCruzGoogleMap';
import { SmartphoneCallBar } from '../../SmartphoneCallBar';
import { RetroGamepad } from '../RetroGamepad';
import {
  SavedLotRecord,
  WorldStoreEdits,
  loadMissionProgress,
  loadPetCare,
  loadSavedAvatar,
  loadSavedLots,
  loadWalletState,
  loadWorldStoreEdits,
  saveAvatarConfig,
  saveMissionProgress,
  saveOwnedLots,
  savePetCare,
  saveWalletState,
  saveWorldStoreEdits,
} from './avatarStorage';
import {
  AvatarRig,
  buildAvatarMesh,
  buildBanditMesh,
  buildBuildingMesh,
  buildCashPickupMesh,
  buildCatMesh,
  buildDogFoodMesh,
  buildDoorMesh,
  buildFountainMesh,
  buildKeyMesh,
  buildLotMesh,
  buildPuppyMesh,
  buildTreeMesh,
  buildVehicleMesh,
  createNameTagSprite,
  disposeObject3D,
} from './models3d';
import {
  APP_MODULE_LABELS,
  buildTownConfig,
  createSatelliteGroundTexture,
  isOnStreet,
  latLngToWorld,
  STREET_LINES,
  WORLD_RADIUS,
  worldToLatLng,
} from './townMap';
import { EconomyModal, EconomyTab } from './EconomyModal';
import {
  ACCESSORY_OPTIONS,
  ActivityOption,
  AvatarConfig,
  FACE_OPTIONS,
  HAIR_COLORS,
  HAIR_STYLE_OPTIONS,
  MissionProgress,
  OUTFIT_COLORS,
  OUTFIT_STYLE_OPTIONS,
  PetCareState,
  RemoteWorldPlayer,
  SKIN_TONES,
  STICK_CATALOG,
  ShopClothingItem,
  ShopStickItem,
  VEHICLE_LABELS,
  VehicleKind,
  WalletState,
  WorldChatMessage,
  WorldLotItem,
  WorldMoneyEvent,
  WorldStore,
  formatMoney,
} from './types';

interface LaCruzOpenWorldGameProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  muted?: boolean;
  fullscreen?: boolean;
  isGestorTotal?: boolean;
  posts: ParsedPost[];
  activeLocation: LocationScope;
  radioStations?: RadioStationItem[];
  activeRadio?: RadioStationItem | null;
  radioPlaying?: boolean;
  onPlayRadio?: (station: RadioStationItem) => void;
  onStopRadio?: () => void;
  onNavigate?: (screen: AppScreen) => void;
  onToggleFullscreen?: () => void;
  onExitFullscreen?: () => void;
  onMatchFinish?: (result: 'win' | 'loss', score: number) => void;
}

type ClickedObjectMeta =
  | { type: 'store'; id: string }
  | { type: 'vehicle'; id: string }
  | { type: 'dog'; id: string }
  | { type: 'cat'; id: string }
  | { type: 'lot'; id: string }
  | { type: 'bandit'; id: string }
  | { type: 'key'; id: string }
  | { type: 'cash'; id: string }
  | { type: 'food'; id: string };

interface LiveWeatherState {
  tempC: number;
  label: string;
  isRaining: boolean;
  hourLabel: string;
  phase: 'madrugada' | 'amanecer' | 'dia' | 'atardecer' | 'noche';
}

function getBogotaClockPhase(): { hour: number; hourLabel: string; phase: LiveWeatherState['phase'] } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '12') % 24;
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const hourLabel = `${String(h).padStart(2, '0')}:${m}`;
    const phase: LiveWeatherState['phase'] =
      h < 5 ? 'madrugada' : h < 7 ? 'amanecer' : h < 17 ? 'dia' : h < 19 ? 'atardecer' : 'noche';
    return { hour: h, hourLabel, phase };
  } catch {
    return { hour: 12, hourLabel: '12:00', phase: 'dia' };
  }
}

function weatherCodeLabel(code: number): { label: string; isRaining: boolean } {
  if (code === 0) return { label: 'Despejado', isRaining: false };
  if (code <= 3) return { label: 'Parcialmente nublado', isRaining: false };
  if (code <= 48) return { label: 'Neblina andina', isRaining: false };
  if (code <= 67) return { label: 'Lluvia ligera', isRaining: true };
  if (code <= 82) return { label: 'Aguacero', isRaining: true };
  if (code >= 95) return { label: 'Tormenta', isRaining: true };
  return { label: 'Nublado', isRaining: false };
}

function playBarkSfx(muted: boolean) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const barkOnce = (offset: number, f0: number, f1: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.14);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.22, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.17);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620, now + offset);
      filter.Q.value = 1.6;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    };
    barkOnce(0, 420, 175);
    barkOnce(0.22, 460, 190);
    window.setTimeout(() => ctx.close().catch(() => {}), 700);
  } catch {
    // ignore audio block
  }
}

function playPurrSfx(muted: boolean) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.18);
    osc.frequency.exponentialRampToValueAtTime(580, ctx.currentTime + 0.34);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    window.setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {
    // ignore
  }
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const CASH_RESPAWN_MS = 90_000;
const MAX_FLY_HEIGHT = 38;

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function avatarSignature(a: AvatarConfig): string {
  return `${a.displayName}|${a.gender}|${a.ageGroup}|${a.photoUrl || ''}|${a.skinColor}|${a.face}|${a.hairStyle}|${a.hairColor}|${a.outfitStyle}|${a.shirtColor}|${a.pantsColor}|${a.shoeColor}|${a.accessory}|${a.accessoryColor}|${a.equippedStick}`;
}

export const LaCruzOpenWorldGame: React.FC<LaCruzOpenWorldGameProps> = ({
  currentUserId,
  profile,
  isGuest,
  muted = false,
  fullscreen = false,
  isGestorTotal = false,
  posts,
  activeLocation,
  radioStations = [],
  activeRadio = null,
  radioPlaying = false,
  onPlayRadio,
  onStopRadio,
  onNavigate,
  onToggleFullscreen,
  onExitFullscreen,
  onMatchFinish,
}) => {
  const playerId = useMemo(
    () => currentUserId || `guest_${Math.random().toString(36).slice(2, 8)}`,
    [currentUserId]
  );
  const defaultName = profile?.display_name || (isGuest ? 'Explorador' : 'Vecino');

  // Lock townConfig by townKey so async Supabase posts refreshes never tear down the active 3D world
  const townKey = useMemo(() => getLocationKey(activeLocation), [activeLocation]);
  const initialPostsRef = useRef<ParsedPost[]>(posts);
  const lastTownKeyRef = useRef<string>(townKey);
  if (lastTownKeyRef.current !== townKey) {
    lastTownKeyRef.current = townKey;
    initialPostsRef.current = posts;
  }
  const [storeEdits, setStoreEdits] = useState<WorldStoreEdits>(() =>
    loadWorldStoreEdits(townKey)
  );
  const townConfig = useMemo(
    () => buildTownConfig(activeLocation, initialPostsRef.current, storeEdits),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [townKey, storeEdits]
  );

  const [avatar, setAvatar] = useState<AvatarConfig>(() =>
    loadSavedAvatar(currentUserId, defaultName)
  );
  const [missions, setMissions] = useState<MissionProgress>(() =>
    loadMissionProgress(currentUserId, townConfig.townKey)
  );
  const [wallet, setWallet] = useState<WalletState>(() =>
    loadWalletState(currentUserId, townConfig.townKey)
  );

  const [isPaused, setIsPaused] = useState(false);
  const pausedRef = useRef(false);
  const [showMissions, setShowMissions] = useState(false);
  const [showModulesModal, setShowModulesModal] = useState(false);
  const [showGestorModal, setShowGestorModal] = useState(false);
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [gestorTab, setGestorTab] = useState<'create' | 'manage' | 'deleted'>('manage');
  const [gpsLocating, setGpsLocating] = useState(false);
  const [storeSearch, setStoreSearch] = useState('');
  const [storeForm, setStoreForm] = useState({
    name: '',
    category: 'Comercio Local',
    address: 'La Cruz, Nariño',
    phone: '',
    description: '',
    wallColor: '#f8fafc',
    roofColor: '#16b84e',
    linkedScreen: 'mall' as AppScreen,
    lat: '',
    lng: '',
    x: '0',
    z: '0',
  });
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const [economyTab, setEconomyTab] = useState<EconomyTab | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [showSatelliteModal, setShowSatelliteModal] = useState(false);
  const [activeStore, setActiveStore] = useState<WorldStore | null>(null);
  const [selectedObj, setSelectedObj] = useState<ClickedObjectMeta | null>(null);
  const [savedLots, setSavedLots] = useState<SavedLotRecord[]>(() =>
    loadSavedLots(currentUserId, townConfig.townKey)
  );
  const [lotBuildName, setLotBuildName] = useState('');
  const [lotBuildCategory, setLotBuildCategory] = useState('Tienda local');
  const [petCare, setPetCare] = useState<PetCareState>(() =>
    loadPetCare(currentUserId, townConfig.townKey)
  );
  const [showPetModal, setShowPetModal] = useState(false);
  const [liveWeather, setLiveWeather] = useState<LiveWeatherState>(() => {
    const clk = getBogotaClockPhase();
    return { tempC: 17, label: 'Templado andino', isRaining: false, hourLabel: clk.hourLabel, phase: clk.phase };
  });
  const [nearPrompt, setNearPrompt] = useState<string | null>(null);
  const [currentSectorLabel, setCurrentSectorLabel] = useState('Parque Principal');
  const [activeVehicleKind, setActiveVehicleKind] = useState<VehicleKind | null>(null);
  const [isFlying, setIsFlying] = useState(false);
  const [turboSecondsLeft, setTurboSecondsLeft] = useState(0);
  const [radarHint, setRadarHint] = useState<string | null>(null);
  const [remotePlayersCount, setRemotePlayersCount] = useState(0);
  const [remotePlayersList, setRemotePlayersList] = useState<RemoteWorldPlayer[]>([]);
  const [callingContact, setCallingContact] = useState<{ id: string; name: string } | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatLog, setChatLog] = useState<WorldChatMessage[]>([]);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Refs for real-time simulation loop (zero React re-render stalls)
  const avatarRef = useRef<AvatarConfig>(avatar);
  const missionsRef = useRef<MissionProgress>(missions);
  const walletRef = useRef<WalletState>(wallet);
  const mutedRef = useRef(muted);
  const onMatchFinishRef = useRef(onMatchFinish);
  const townConfigRef = useRef(townConfig);
  const remotePlayersRef = useRef<Map<string, RemoteWorldPlayer>>(new Map());
  const keysHeldRef = useRef<Record<string, boolean>>({});
  const dpadRef = useRef({ up: false, down: false, left: false, right: false, ascend: false, descend: false });
  const playerPosRef = useRef({ x: 0, z: 12, angle: 0, vy: 0, y: 0 });
  const flyingRef = useRef(false);
  const turboUntilRef = useRef(0);
  const radarUntilRef = useRef(0);
  const currentVehicleIdRef = useRef<string | null>(null);
  const pendingActionRef = useRef(false);
  const pendingAttackRef = useRef(false);
  const pendingJumpRef = useRef(false);
  const pendingFlyToggleRef = useRef(false);
  const pendingVehicleToggleRef = useRef(false);
  const rebuildLocalAvatarRef = useRef<(() => void) | null>(null);
  const spawnFireworksRef = useRef<(() => void) | null>(null);
  const spawnStarBurstRef = useRef<((x: number, y: number, z: number, color?: string) => void) | null>(null);
  const teleportPlayerRef = useRef<((x: number, z: number, y?: number) => void) | null>(null);
  const getNearestTargetRef = useRef<(() => { label: string; dist: number; dir: string } | null) | null>(null);
  const seenMoneyEventIdsRef = useRef<Set<string>>(new Set());
  const savedLotsRef = useRef<SavedLotRecord[]>(savedLots);
  const petCareRef = useRef<PetCareState>(petCare);
  const weatherRef = useRef<LiveWeatherState>(liveWeather);
  const rebuildLotRef = useRef<((lotId: string, builtName: string, builtCategory: string) => void) | null>(null);
  const mountVehicleByIdRef = useRef<((vehicleId: string) => void) | null>(null);
  const adoptDogByIdRef = useRef<((dogId: string) => boolean) | null>(null);
  const liveLotsRef = useRef<WorldLotItem[]>([]);

  const applyWallet = useCallback(
    (updater: (prev: WalletState) => WalletState) => {
      const next = updater(walletRef.current);
      walletRef.current = next;
      setWallet(next);
      saveWalletState(currentUserId, townConfigRef.current.townKey, next);
    },
    [currentUserId]
  );

  const addMoney = useCallback(
    (
      amount: number,
      label: string,
      kind: WalletState['transactions'][number]['kind']
    ) => {
      const rounded = Math.round(amount);
      applyWallet((prev) => ({
        ...prev,
        balance: Math.max(0, prev.balance + rounded),
        transactions: [
          {
            id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind,
            label,
            amount: rounded,
            createdAt: Date.now(),
          },
          ...prev.transactions.slice(0, 39),
        ],
      }));
    },
    [applyWallet]
  );

  useEffect(() => {
    avatarRef.current = avatar;
    saveAvatarConfig(currentUserId, avatar);
    rebuildLocalAvatarRef.current?.();
  }, [avatar, currentUserId]);

  useEffect(() => {
    missionsRef.current = missions;
    saveMissionProgress(currentUserId, townConfig.townKey, missions);
  }, [missions, currentUserId, townConfig.townKey]);

  useEffect(() => {
    walletRef.current = wallet;
    saveWalletState(currentUserId, townConfig.townKey, wallet);
  }, [wallet, currentUserId, townConfig.townKey]);

  useEffect(() => {
    savedLotsRef.current = savedLots;
    saveOwnedLots(currentUserId, townConfig.townKey, savedLots);
  }, [savedLots, currentUserId, townConfig.townKey]);

  useEffect(() => {
    petCareRef.current = petCare;
    savePetCare(currentUserId, townConfig.townKey, petCare);
  }, [petCare, currentUserId, townConfig.townKey]);

  useEffect(() => {
    weatherRef.current = liveWeather;
  }, [liveWeather]);

  // Reload per-town state if user switches municipality
  useEffect(() => {
    setStoreEdits(loadWorldStoreEdits(townKey));
    setMissions(loadMissionProgress(currentUserId, townKey));
    setWallet(loadWalletState(currentUserId, townKey));
    setSavedLots(loadSavedLots(currentUserId, townKey));
    setPetCare(loadPetCare(currentUserId, townKey));
    playerPosRef.current = { x: 0, z: 12, angle: 0, vy: 0, y: 0 };
    flyingRef.current = false;
    setIsFlying(false);
    currentVehicleIdRef.current = null;
    setActiveVehicleKind(null);
  }, [currentUserId, townKey]);

  // Real-time Colombia clock (America/Bogota) + live Open-Meteo weather for La Cruz, Nariño
  useEffect(() => {
    let active = true;
    const syncClockAndWeather = async () => {
      const clk = getBogotaClockPhase();
      if (!active) return;
      setLiveWeather((prev) => ({ ...prev, hourLabel: clk.hourLabel, phase: clk.phase }));
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${townConfig.centerLat}&longitude=${townConfig.centerLng}&current=temperature_2m,weather_code`
        );
        if (!res.ok) return;
        const data = await res.json();
        const temp = Math.round(Number(data?.current?.temperature_2m ?? 17));
        const code = Number(data?.current?.weather_code ?? 1);
        const mapped = weatherCodeLabel(code);
        if (active) {
          setLiveWeather({
            tempC: Number.isFinite(temp) ? temp : 17,
            label: mapped.label,
            isRaining: mapped.isRaining,
            hourLabel: clk.hourLabel,
            phase: clk.phase,
          });
        }
      } catch {
        // Silent graceful fallback to real Bogota clock
      }
    };
    syncClockAndWeather();
    const id = window.setInterval(syncClockAndWeather, 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [townConfig.centerLat, townConfig.centerLng]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    onMatchFinishRef.current = onMatchFinish;
  }, [onMatchFinish]);

  useEffect(() => {
    townConfigRef.current = townConfig;
  }, [townConfig]);

  // Countdown for Turbo Aéreo & Radar hint
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const left = Math.max(0, Math.ceil((turboUntilRef.current - now) / 1000));
      setTurboSecondsLeft(left);
      if (now < radarUntilRef.current && getNearestTargetRef.current) {
        const info = getNearestTargetRef.current();
        setRadarHint(info ? `${info.label} · ${info.dir} (${Math.round(info.dist)} m)` : null);
      } else {
        setRadarHint(null);
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, []);

  // Multiplayer Supabase Realtime channel for The Cross Matrix
  useEffect(() => {
    const channel = supabase.channel(`vv:crossmatrix:${townConfig.townKey}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'ow:state' }, ({ payload }) => {
        const p = payload as RemoteWorldPlayer | undefined;
        if (!p || !p.id || p.id === playerId) return;
        remotePlayersRef.current.set(p.id, { ...p, updatedAt: Date.now() });
        setRemotePlayersCount(remotePlayersRef.current.size);
        setRemotePlayersList(Array.from(remotePlayersRef.current.values()));
      })
      .on('broadcast', { event: 'ow:chat' }, ({ payload }) => {
        const m = payload as WorldChatMessage | undefined;
        if (!m || !m.id || !m.text) return;
        setChatLog((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev.slice(-39), m]));
        const remote = remotePlayersRef.current.get(m.senderId);
        if (remote) {
          remote.chatText = m.text;
          remote.chatAt = Date.now();
        }
      })
      .on('broadcast', { event: 'ow:money' }, ({ payload }) => {
        const ev = payload as WorldMoneyEvent | undefined;
        if (!ev || !ev.id || ev.toId !== playerId) return;
        if (seenMoneyEventIdsRef.current.has(ev.id)) return;
        seenMoneyEventIdsRef.current.add(ev.id);

        if (ev.kind === 'gift') {
          addMoney(ev.amount, `Regalo recibido de ${ev.fromName}`, 'gift_received');
          arcadeSfx.scorePoint(mutedRef.current);
          showAppPopup({
            tone: 'info',
            badge: 'The Cross Matrix · Dinero',
            title: `¡${ev.fromName} te envió ${formatMoney(ev.amount)}!`,
            body: 'El dinero ya fue sumado a tu saldo para comprar ropa, palos o actividades.',
          });
        } else if (ev.kind === 'loan') {
          const totalDue = Math.round(ev.amount * 1.1);
          applyWallet((prev) => ({
            ...prev,
            balance: prev.balance + ev.amount,
            loans: [
              {
                id: ev.loanId || ev.id,
                direction: 'borrowed',
                counterpartyId: ev.fromId,
                counterpartyName: ev.fromName,
                principal: ev.amount,
                totalDue,
                createdAt: Date.now(),
                isNpc: false,
                settled: false,
              },
              ...prev.loans,
            ],
            transactions: [
              {
                id: `tx_${Date.now()}`,
                kind: 'loan_taken',
                label: `Préstamo recibido de ${ev.fromName}`,
                amount: ev.amount,
                createdAt: Date.now(),
              },
              ...prev.transactions.slice(0, 39),
            ],
          }));
          notifySuccess('Préstamo recibido', `${ev.fromName} te prestó ${formatMoney(ev.amount)}.`);
        } else if (ev.kind === 'repay') {
          applyWallet((prev) => ({
            ...prev,
            balance: prev.balance + ev.amount,
            loans: prev.loans.map((l) =>
              l.id === ev.loanId ? { ...l, settled: true } : l
            ),
            transactions: [
              {
                id: `tx_${Date.now()}`,
                kind: 'loan_collected',
                label: `Préstamo pagado por ${ev.fromName}`,
                amount: ev.amount,
                createdAt: Date.now(),
              },
              ...prev.transactions.slice(0, 39),
            ],
          }));
          arcadeSfx.victory(mutedRef.current);
          notifySuccess('¡Préstamo cobrado!', `${ev.fromName} te pagó ${formatMoney(ev.amount)}.`);
        }
      })
      .subscribe();

    const broadcastInterval = window.setInterval(() => {
      if (!channelRef.current) return;
      const p = playerPosRef.current;
      const vKind = currentVehicleIdRef.current
        ? townConfigRef.current.vehicles.find((v) => v.id === currentVehicleIdRef.current)?.kind || null
        : null;
      channelRef.current
        .send({
          type: 'broadcast',
          event: 'ow:state',
          payload: {
            id: playerId,
            name: avatarRef.current.displayName || defaultName,
            avatar: avatarRef.current,
            x: Number(p.x.toFixed(2)),
            y: Number(p.y.toFixed(2)),
            z: Number(p.z.toFixed(2)),
            angle: Number(p.angle.toFixed(2)),
            flying: flyingRef.current,
            vehicleKind: vKind,
            updatedAt: Date.now(),
          },
        })
        .catch(() => {});

      const now = Date.now();
      let changed = false;
      remotePlayersRef.current.forEach((rp, id) => {
        if (now - rp.updatedAt > 12000) {
          remotePlayersRef.current.delete(id);
          changed = true;
        }
      });
      if (changed) {
        setRemotePlayersCount(remotePlayersRef.current.size);
        setRemotePlayersList(Array.from(remotePlayersRef.current.values()));
      }
    }, 350);

    return () => {
      window.clearInterval(broadcastInterval);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [townConfig.townKey, playerId, defaultName, addMoney, applyWallet]);

  // Keyboard bindings + blur safety so keys never get stuck
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      keysHeldRef.current[k] = true;
      if (k === 'e' || k === 'enter') pendingActionRef.current = true;
      if (k === 'f') pendingAttackRef.current = true;
      if (k === 'g') pendingFlyToggleRef.current = true;
      if (k === ' ') {
        e.preventDefault();
        pendingJumpRef.current = true;
      }
      if (k === 'v') pendingVehicleToggleRef.current = true;
      if (k === 'p') setIsPaused((v) => !v);
    };
    const up = (e: KeyboardEvent) => {
      keysHeldRef.current[e.key.toLowerCase()] = false;
    };
    const resetAll = () => {
      keysHeldRef.current = {};
      dpadRef.current = { up: false, down: false, left: false, right: false, ascend: false, descend: false };
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', resetAll);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', resetAll);
    };
  }, []);

  // Main Three.js World Lifecycle (stable per townConfig.townKey)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9ec9e8');
    scene.fog = new THREE.FogExp2('#9ec9e8', 0.0046);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      55,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      540
    );
    camera.position.set(0, 14, 28);

    const hemi = new THREE.HemisphereLight('#d9eeff', '#4b6b3e', 0.88);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d6', 1.65);
    sun.position.set(60, 92, 45);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.width = 2048;
      sun.shadow.mapSize.height = 2048;
      sun.shadow.camera.left = -100;
      sun.shadow.camera.right = 100;
      sun.shadow.camera.top = 100;
      sun.shadow.camera.bottom = -100;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight('#a7d7ff', 0.45);
    rim.position.set(-60, 35, -60);
    scene.add(rim);

    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 560),
      new THREE.MeshStandardMaterial({ color: '#2b4a2b', roughness: 0.96, metalness: 0 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.08;
    scene.add(outerGround);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const satTex = createSatelliteGroundTexture(maxAniso);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_RADIUS * 2, WORLD_RADIUS * 2),
      new THREE.MeshStandardMaterial({ map: satTex, roughness: 0.92, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    scene.add(buildFountainMesh());

    const townTag = createNameTagSprite(
      `THE CROSS MATRIX · ${townConfig.municipality}`,
      'rgba(13, 59, 32, 0.94)',
      '#ffd62e',
      '#16b84e',
      9.4,
      1.65
    );
    townTag.position.set(0, 7.8, 0);
    scene.add(townTag);

    // Helper to tag any 3D group recursively for Raycaster click-to-interact
    const interactables: THREE.Object3D[] = [];
    const tagInteractable = (obj: THREE.Object3D, meta: ClickedObjectMeta) => {
      obj.userData.vvObj = meta;
      obj.traverse((child) => {
        child.userData.vvObj = meta;
      });
      interactables.push(obj);
    };

    // Surrounding Andean mountains (base ring + named real peaks of La Cruz, Nariño)
    const mtnMat = new THREE.MeshStandardMaterial({ color: '#395c39', roughness: 0.95 });
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const dist = WORLD_RADIUS + 34 + (i % 3) * 18;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(34 + (i % 4) * 10, 42 + (i % 5) * 12, 7), mtnMat);
      cone.position.set(Math.cos(a) * dist, 14, Math.sin(a) * dist);
      scene.add(cone);
    }
    (townConfig.mountains || []).forEach((peak) => {
      const peakMat = new THREE.MeshStandardMaterial({ color: peak.color, roughness: 0.94, metalness: 0.02 });
      const peakCone = new THREE.Mesh(new THREE.ConeGeometry(peak.radius, peak.height, 8), peakMat);
      peakCone.position.set(peak.x, peak.height * 0.42, peak.z);
      scene.add(peakCone);
      const peakLabel = createNameTagSprite(
        `⛰ ${peak.name}`,
        'rgba(15, 23, 42, 0.84)',
        '#f8fafc',
        '#4ade80',
        15,
        2.6
      );
      peakLabel.position.set(peak.x, peak.height + 6, peak.z);
      scene.add(peakLabel);
    });

    // Live 3D Rain streaks (visible when Open-Meteo reports rain)
    const rainCount = isSoftwareGl ? 140 : 420;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i += 1) {
      rainPos[i * 3] = (Math.random() - 0.5) * 110;
      rainPos[i * 3 + 1] = Math.random() * 44;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: '#bae6fd',
      size: 0.42,
      transparent: true,
      opacity: 0.72,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    const treeRingCoords: Array<[number, number, number]> = [
      [-12, -12, 0.9], [12, -12, 0.95], [-12, 12, 0.85], [12, 12, 0.9],
    ];
    for (let i = 0; i < 32; i += 1) {
      const a = (i / 32) * Math.PI * 2;
      const r = 114 + (i % 4) * 8;
      treeRingCoords.push([Math.cos(a) * r, Math.sin(a) * r, 0.9 + (i % 3) * 0.25]);
    }
    treeRingCoords.forEach(([tx, tz, sc], idx) => {
      const tree = buildTreeMesh(sc, idx % 2 === 0 ? '#2f6d34' : '#3d7f3a');
      tree.position.set(tx, 0, tz);
      scene.add(tree);
    });

    // Buildings & colliders (height-aware so flying above roofs clears them!)
    const colliders: Array<{ x: number; z: number; hw: number; hd: number; h: number }> = [];
    townConfig.stores.forEach((s) => {
      const bMesh = buildBuildingMesh(s);
      tagInteractable(bMesh, { type: 'store', id: s.id });
      scene.add(bMesh);
      colliders.push({ x: s.x, z: s.z, hw: s.w / 2 + 0.6, hd: s.d / 2 + 0.6, h: s.h + 1.8 });
    });

    // Sellable Green Zone Lots (buyable & buildable, persisted in localStorage)
    const lotSavedMap = new Map(savedLotsRef.current.map((sl) => [sl.lotId, sl]));
    const liveLots: WorldLotItem[] = (townConfig.lots || []).map((l) => {
      const saved = lotSavedMap.get(l.id);
      return saved
        ? { ...l, ownerId: saved.ownerId, builtName: saved.builtName, builtCategory: saved.builtCategory }
        : { ...l };
    });
    liveLotsRef.current = liveLots;
    const lotMeshes = new Map<string, THREE.Group>();
    const lotColliders = new Map<string, { x: number; z: number; hw: number; hd: number; h: number }>();

    const mountOrReplaceLot = (lot: WorldLotItem) => {
      const old = lotMeshes.get(lot.id);
      if (old) {
        scene.remove(old);
        const idx = interactables.indexOf(old);
        if (idx >= 0) interactables.splice(idx, 1);
        disposeObject3D(old);
      }
      const mesh = buildLotMesh(lot);
      mesh.position.set(lot.x, 0, lot.z);
      tagInteractable(mesh, { type: 'lot', id: lot.id });
      scene.add(mesh);
      lotMeshes.set(lot.id, mesh);
      if (lot.ownerId && lot.builtName) {
        lotColliders.set(lot.id, { x: lot.x, z: lot.z, hw: lot.w / 2 - 0.5, hd: lot.d / 2 - 0.5, h: 7.5 });
      }
    };
    liveLots.forEach(mountOrReplaceLot);
    rebuildLotRef.current = (lotId: string, builtName: string, builtCategory: string) => {
      const lot = liveLots.find((l) => l.id === lotId);
      if (!lot) return;
      lot.ownerId = playerId;
      lot.builtName = builtName;
      lot.builtCategory = builtCategory;
      mountOrReplaceLot(lot);
      spawnStarBurst(lot.x, 4, lot.z, '#16b84e', 14, 7);
    };

    const hitsAnySolid = (nx: number, nz: number, py: number, extraPad = 0) => {
      if (colliders.some((c) => py < c.h - 0.5 && Math.abs(nx - c.x) < c.hw + extraPad && Math.abs(nz - c.z) < c.hd + extraPad)) {
        return true;
      }
      for (const lc of lotColliders.values()) {
        if (py < lc.h - 0.5 && Math.abs(nx - lc.x) < lc.hw + extraPad && Math.abs(nz - lc.z) < lc.hd + extraPad) {
          return true;
        }
      }
      return false;
    };

    // Mission keys
    const keys = townConfig.keys.map((k, idx) => ({
      ...k,
      collected: idx < missionsRef.current.keysFound,
    }));
    const keyMeshes = new Map<string, THREE.Group>();
    keys.forEach((k) => {
      const mesh = buildKeyMesh(k.label);
      mesh.position.set(k.x, 0, k.z);
      mesh.visible = !k.collected;
      tagInteractable(mesh, { type: 'key', id: k.id });
      scene.add(mesh);
      keyMeshes.set(k.id, mesh);
    });

    // Floating money pickups (ground + rooftops)
    const cashPickups = townConfig.moneyPickups.map((m) => ({ ...m }));
    const cashMeshes = new Map<string, THREE.Group>();
    cashPickups.forEach((m) => {
      const mesh = buildCashPickupMesh(m.amount);
      mesh.position.set(m.x, m.y, m.z);
      tagInteractable(mesh, { type: 'cash', id: m.id });
      scene.add(mesh);
      cashMeshes.set(m.id, mesh);
    });

    // Helper: spawn dropped cash bundles when defeating a bandit!
    const spawnDroppedCash = (x: number, z: number, amount: number, idx: number) => {
      const id = `drop_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
      const angle = idx * 2.1 + Math.random();
      const cx = x + Math.cos(angle) * 1.9;
      const cz = z + Math.sin(angle) * 1.9;
      const item = {
        id,
        label: 'Botín de bandido',
        amount,
        x: cx,
        y: 0.2,
        z: cz,
        collectedAt: null as number | null,
        dynamic: true,
      };
      cashPickups.push(item);
      const mesh = buildCashPickupMesh(amount);
      mesh.position.set(cx, 0.2, cz);
      scene.add(mesh);
      cashMeshes.set(id, mesh);
    };

    // Dog food bags around town
    const dogFoods = (townConfig.dogFoods || []).map((f) => ({ ...f }));
    const foodMeshes = new Map<string, THREE.Group>();
    dogFoods.forEach((f) => {
      const mesh = buildDogFoodMesh(f.label);
      mesh.position.set(f.x, 0, f.z);
      tagInteractable(mesh, { type: 'food', id: f.id });
      scene.add(mesh);
      foodMeshes.set(f.id, mesh);
    });

    // Doors
    const doors = townConfig.doors.map((d, idx) => ({
      ...d,
      opened: idx < missionsRef.current.doorsOpened,
    }));
    const doorRigs = new Map<string, { group: THREE.Group; hinge: THREE.Group }>();
    doors.forEach((d) => {
      const rig = buildDoorMesh(d.label);
      rig.group.position.set(d.x, 0, d.z);
      rig.group.rotation.y = d.angle;
      rig.hinge.rotation.y = d.opened ? -Math.PI * 0.58 : 0;
      scene.add(rig.group);
      doorRigs.set(d.id, rig);
    });

    // NPC bandits
    const bandits = townConfig.bandits.map((b, idx) => ({
      ...b,
      defeated: idx < missionsRef.current.banditsDefeated,
    }));
    const banditRigs = new Map<string, { group: THREE.Group; bodyMat: THREE.MeshStandardMaterial }>();
    bandits.forEach((b) => {
      const rig = buildBanditMesh(b.name);
      rig.group.position.set(b.x, 0, b.z);
      rig.group.visible = !b.defeated;
      tagInteractable(rig.group, { type: 'bandit', id: b.id });
      scene.add(rig.group);
      banditRigs.set(b.id, rig);
    });

    // Puppies (only 1 dog may be adopted at a time!)
    const puppies = townConfig.puppies.map((p) => ({
      ...p,
      adopted: petCareRef.current.adoptedDogId === p.id,
    }));
    const puppyRigs = new Map<string, { group: THREE.Group; tail: THREE.Mesh }>();
    puppies.forEach((p) => {
      const rig = buildPuppyMesh(p.color, p.collarColor, p.name);
      rig.group.position.set(p.x, 0, p.z);
      rig.group.rotation.y = p.angle;
      tagInteractable(rig.group, { type: 'dog', id: p.id });
      scene.add(rig.group);
      puppyRigs.set(p.id, rig);
    });

    // Cats wandering around La Cruz
    const cats = (townConfig.cats || []).map((c) => ({ ...c, homeX: c.x, homeZ: c.z, wanderT: Math.random() * Math.PI * 2 }));
    const catRigs = new Map<string, { group: THREE.Group; tail: THREE.Mesh }>();
    cats.forEach((c) => {
      const rig = buildCatMesh(c.color, c.name);
      rig.group.position.set(c.x, 0, c.z);
      rig.group.rotation.y = c.angle;
      tagInteractable(rig.group, { type: 'cat', id: c.id });
      scene.add(rig.group);
      catRigs.set(c.id, rig);
    });

    // Rideable vehicles
    const vehicles = townConfig.vehicles.map((v) => ({ ...v }));
    const vehicleMeshes = new Map<string, THREE.Group>();
    vehicles.forEach((v) => {
      const mesh = buildVehicleMesh(v.kind, v.color);
      mesh.position.set(v.x, 0, v.z);
      mesh.rotation.y = v.angle;
      tagInteractable(mesh, { type: 'vehicle', id: v.id });
      scene.add(mesh);
      vehicleMeshes.set(v.id, mesh);
    });

    mountVehicleByIdRef.current = (vehicleId: string) => {
      const target = vehicles.find((v) => v.id === vehicleId);
      if (!target) return;
      flyingRef.current = false;
      setIsFlying(false);
      currentVehicleIdRef.current = target.id;
      setActiveVehicleKind(target.kind);
      playerPosRef.current.x = target.x;
      playerPosRef.current.z = target.z;
      playerPosRef.current.angle = target.angle;
      arcadeSfx.moveClick(mutedRef.current);
      notifyInfo(`Subiste a ${target.label}`, 'Los vehículos motorizados circulan solo por las calles.');
    };

    adoptDogByIdRef.current = (dogId: string) => {
      const target = puppies.find((pup) => pup.id === dogId);
      if (!target) return false;
      if (petCareRef.current.adoptedDogId && petCareRef.current.adoptedDogId !== dogId) {
        notifyInfo('Solo 1 perro adoptado', `Ya adoptaste a ${petCareRef.current.adoptedDogName || 'tu cachorro'}. ¡Cuídalo primero!`);
        return false;
      }
      if (target.adopted) {
        playBarkSfx(mutedRef.current);
        setShowPetModal(true);
        return true;
      }
      target.adopted = true;
      playBarkSfx(mutedRef.current);
      const nextPet: PetCareState = {
        adoptedDogId: target.id,
        adoptedDogName: target.name,
        hunger: 85,
        hygiene: 90,
        energy: 95,
        affection: 90,
        sleeping: false,
      };
      petCareRef.current = nextPet;
      setPetCare(nextPet);
      spawnStarBurst(target.x, 1, target.z, '#38bdf8', 12, 6);
      updateMissionState((prev) => ({ ...prev, puppiesAdopted: 1 }));
      addMoney(25000, `Cachorro adoptado: ${target.name}`, 'mission');
      notifySuccess(`¡${target.name} ladra feliz! (+$25.000)`, 'Ahora te sigue. Aliméntalo, báñalo, cuídalo y hazlo dormir.');
      return true;
    };

    townConfig.drivers.forEach((d) => {
      const tag = createNameTagSprite(`🛵 ${d.name}`, 'rgba(13,59,32,0.88)', '#ffffff', d.color, 3.0, 0.56);
      tag.position.set(d.x, 3.4, d.z);
      scene.add(tag);
    });

    // Local Player Avatar
    let localRig: AvatarRig = buildAvatarMesh(avatarRef.current);
    scene.add(localRig.group);
    rebuildLocalAvatarRef.current = () => {
      scene.remove(localRig.group);
      disposeObject3D(localRig.group);
      localRig = buildAvatarMesh(avatarRef.current);
      localRig.group.position.set(playerPosRef.current.x, playerPosRef.current.y, playerPosRef.current.z);
      localRig.group.rotation.y = playerPosRef.current.angle;
      localRig.flyHalo.visible = flyingRef.current;
      scene.add(localRig.group);
    };

    // Remote Multiplayer Avatars with signature tracking for live outfit updates
    const remoteRigs = new Map<string, { rig: AvatarRig; sig: string }>();

    // Star / firework burst particles
    const burstParticles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }> = [];
    const spawnStarBurst = (x: number, y: number, z: number, color = '#ffd62e', count = 8, speed = 5) => {
      const pMat = new THREE.MeshBasicMaterial({ color });
      const pGeo = new THREE.OctahedronGeometry(0.24, 0);
      for (let i = 0; i < count; i += 1) {
        const m = new THREE.Mesh(pGeo, pMat);
        m.position.set(x, y, z);
        scene.add(m);
        const a = (i / count) * Math.PI * 2;
        burstParticles.push({
          mesh: m,
          vx: Math.cos(a) * speed * (0.7 + Math.random() * 0.5),
          vy: 3.5 + Math.random() * speed,
          vz: Math.sin(a) * speed * (0.7 + Math.random() * 0.5),
          life: 0.75,
        });
      }
    };
    spawnStarBurstRef.current = (x, y, z, color) => spawnStarBurst(x, y, z, color, 10, 6);
    spawnFireworksRef.current = () => {
      const palette = ['#ffd62e', '#16b84e', '#ef3340', '#38bdf8', '#ec4899'];
      for (let i = 0; i < 5; i += 1) {
        const fx = (Math.random() - 0.5) * 34;
        const fz = (Math.random() - 0.5) * 34;
        const fy = 15 + Math.random() * 14;
        window.setTimeout(() => {
          if (disposed) return;
          spawnStarBurst(fx, fy, fz, palette[i % palette.length], 14, 9);
          arcadeSfx.scorePoint(mutedRef.current);
        }, i * 320);
      }
    };

    teleportPlayerRef.current = (x: number, z: number, y = 0) => {
      playerPosRef.current.x = x;
      playerPosRef.current.z = z;
      playerPosRef.current.y = y;
      playerPosRef.current.vy = 0;
      if (y > 0.5) {
        flyingRef.current = true;
        setIsFlying(true);
      }
      spawnStarBurst(x, y + 1.5, z, '#38bdf8', 12, 6);
    };

    getNearestTargetRef.current = () => {
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;
      let best: { label: string; x: number; z: number; dist: number } | null = null;
      keys.forEach((k) => {
        if (k.collected) return;
        const d = Math.hypot(k.x - px, k.z - pz);
        if (!best || d < best.dist) best = { label: `🔑 ${k.label}`, x: k.x, z: k.z, dist: d };
      });
      if (!best) {
        cashPickups.forEach((c) => {
          if (c.collectedAt) return;
          const d = Math.hypot(c.x - px, c.z - pz);
          if (!best || d < best.dist) best = { label: `💵 ${formatMoney(c.amount)}`, x: c.x, z: c.z, dist: d };
        });
      }
      if (!best) return null;
      const t = best as { label: string; x: number; z: number; dist: number };
      const dx = t.x - px;
      const dz = t.z - pz;
      const dir =
        Math.abs(dx) > Math.abs(dz)
          ? dx > 0 ? 'Oriente' : 'Occidente'
          : dz > 0 ? 'Sur' : 'Norte';
      return { label: t.label, dist: t.dist, dir };
    };

    const updateMissionState = (updater: (prev: MissionProgress) => MissionProgress) => {
      const next = updater(missionsRef.current);
      missionsRef.current = next;
      setMissions(next);

      const allDone =
        next.keysFound >= 5 &&
        next.doorsOpened >= 5 &&
        next.banditsDefeated >= 5 &&
        next.puppiesAdopted >= 5 &&
        next.visitedSectorIds.length >= townConfig.sectors.length;
      if (allDone && !next.allCompleteAnnounced) {
        const finalized = { ...next, allCompleteAnnounced: true };
        missionsRef.current = finalized;
        setMissions(finalized);
        arcadeSfx.victory(mutedRef.current);
        addMoney(100000, 'Gran premio: 5 misiones completadas', 'mission');
        showAppPopup({
          tone: 'victory',
          badge: `The Cross Matrix · ${townConfig.municipality}`,
          title: '¡COMPLETASTE LAS 5 MISIONES!',
          body: `Ganaste $100.000 extra por conquistar ${townConfig.townLabel}. ¡Sigue volando, comprando ropa y explorando!`,
        });
        onMatchFinishRef.current?.('win', 1000);
      }
    };

    const drawRadar = () => {
      const rc = radarCanvasRef.current;
      if (!rc) return;
      const ctx = rc.getContext('2d');
      if (!ctx) return;
      const size = rc.width;
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#253c28';
      ctx.fillRect(0, 0, size, size);

      const toR = (v: number) => ((v + WORLD_RADIUS) / (WORLD_RADIUS * 2)) * size;
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
      ctx.lineWidth = 2;
      STREET_LINES.forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(toR(-108), toR(s));
        ctx.lineTo(toR(108), toR(s));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(toR(s), toR(-108));
        ctx.lineTo(toR(s), toR(108));
        ctx.stroke();
      });

      // Green zone lots
      liveLots.forEach((lot) => {
        ctx.fillStyle = lot.ownerId ? '#10b981' : '#86efac';
        ctx.fillRect(toR(lot.x) - 2.6, toR(lot.z) - 2.6, 5.2, 5.2);
      });

      townConfig.stores.forEach((s) => {
        ctx.fillStyle =
          s.hubKind === 'ropa'
            ? '#f472b6'
            : s.hubKind === 'banco'
              ? '#2dd4bf'
              : s.hubKind === 'actividades'
                ? '#38bdf8'
                : s.hubKind === 'cubiculo'
                  ? '#a78bfa'
                  : '#f59e0b';
        ctx.fillRect(toR(s.x) - 2, toR(s.z) - 2, 4, 4);
      });

      // Cash bundles (bright emerald squares)
      ctx.fillStyle = '#4ade80';
      cashPickups.forEach((c) => {
        if (!c.collectedAt) ctx.fillRect(toR(c.x) - 1.8, toR(c.z) - 1.8, 3.6, 3.6);
      });

      // Uncollected keys
      ctx.fillStyle = '#ffd62e';
      keys.forEach((k) => {
        if (!k.collected) ctx.fillRect(toR(k.x) - 2.6, toR(k.z) - 2.6, 5.2, 5.2);
      });

      // Active bandits
      ctx.fillStyle = '#ef3340';
      bandits.forEach((b) => {
        if (!b.defeated) {
          ctx.beginPath();
          ctx.arc(toR(b.x), toR(b.z), 3, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Unadopted puppies
      ctx.fillStyle = '#38bdf8';
      puppies.forEach((p) => {
        if (!p.adopted) {
          ctx.beginPath();
          ctx.arc(toR(p.x), toR(p.z), 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Remote players
      ctx.fillStyle = '#a855f7';
      remotePlayersRef.current.forEach((rp) => {
        ctx.beginPath();
        ctx.arc(toR(rp.x), toR(rp.z), 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Player dot
      ctx.fillStyle = flyingRef.current ? '#38bdf8' : '#16b84e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toR(playerPosRef.current.x), toR(playerPosRef.current.z), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    if (!isSoftwareGl) renderer.compile(scene, camera);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastPrompt = '';
    let lastSector = 'Parque Principal';
    let walkPhase = 0;
    let radarTick = 0;
    let attackSwingTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      if (pausedRef.current) {
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }
      elapsed += dt;

      const k = keysHeldRef.current;
      const dp = dpadRef.current;
      const moveForward = (k['w'] || k['arrowup'] || dp.up ? 1 : 0) - (k['s'] || k['arrowdown'] || dp.down ? 1 : 0);
      const turnInput = (k['a'] || k['arrowleft'] || dp.left ? 1 : 0) - (k['d'] || k['arrowright'] || dp.right ? 1 : 0);
      const ascendInput = (k[' '] || dp.ascend ? 1 : 0) - (k['shift'] || k['c'] || dp.descend ? 1 : 0);

      // Sync sky, fog, sun, hemi & rain with real-time Colombia clock + Open-Meteo weather
      const wx = weatherRef.current;
      const targetBgHex =
        wx.phase === 'noche' || wx.phase === 'madrugada'
          ? wx.isRaining ? '#0b1422' : '#0f1d33'
          : wx.phase === 'amanecer'
            ? '#f0b892'
            : wx.phase === 'atardecer'
              ? '#d98c64'
              : wx.isRaining ? '#7b93a8' : '#9ec9e8';
      const targetBg = new THREE.Color(targetBgHex);
      (scene.background as THREE.Color).lerp(targetBg, dt * 1.2);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetBg, dt * 1.2);
        const fogDensity = wx.isRaining ? 0.0082 : wx.phase === 'noche' || wx.phase === 'madrugada' ? 0.0068 : 0.004;
        scene.fog.density = THREE.MathUtils.damp(scene.fog.density, fogDensity, 1.5, dt);
      }
      const targetSunInt =
        wx.phase === 'noche' || wx.phase === 'madrugada' ? 0.35 : wx.phase === 'amanecer' || wx.phase === 'atardecer' ? 1.1 : wx.isRaining ? 0.85 : 1.65;
      sun.intensity = THREE.MathUtils.damp(sun.intensity, targetSunInt, 1.5, dt);
      hemi.intensity = THREE.MathUtils.damp(
        hemi.intensity,
        wx.phase === 'noche' || wx.phase === 'madrugada' ? 0.48 : 0.88,
        1.5,
        dt
      );
      rainPoints.visible = wx.isRaining;
      if (wx.isRaining) {
        const rpAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i += 1) {
          let ry = rpAttr.getY(i) - dt * 36;
          if (ry < 0) ry = 42;
          rpAttr.setY(i, ry);
        }
        rpAttr.needsUpdate = true;
        rainPoints.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
      }

      const p = playerPosRef.current;
      const turboBoost = Date.now() < turboUntilRef.current ? 1.75 : 1;
      const activeVeh = currentVehicleIdRef.current
        ? vehicles.find((v) => v.id === currentVehicleIdRef.current) || null
        : null;

      // Toggle Flying Mode (G or dock button)
      if (pendingFlyToggleRef.current) {
        pendingFlyToggleRef.current = false;
        if (activeVeh) {
          currentVehicleIdRef.current = null;
          setActiveVehicleKind(null);
          activeVeh.speed = 0;
        }
        flyingRef.current = !flyingRef.current;
        setIsFlying(flyingRef.current);
        if (flyingRef.current && p.y < 2.2) {
          p.y = 4.2;
          p.vy = 0;
          spawnStarBurst(p.x, p.y, p.z, '#16b84e', 10, 5);
          notifyInfo('Jetpack activo', 'Usa Subir/Bajar (Espacio / Shift) para volar sobre los techos.');
        } else if (!flyingRef.current) {
          p.vy = 0;
        }
        arcadeSfx.moveClick(mutedRef.current);
      }

      // Movement physics (strict street-only for motor vehicles + solid building/lot wall collisions!)
      let speedNow = 0;
      if (activeVeh) {
        activeVeh.speed = THREE.MathUtils.damp(
          activeVeh.speed,
          moveForward * activeVeh.maxSpeed * turboBoost,
          moveForward !== 0 ? 4.5 : 3.2,
          dt
        );
        if (Math.abs(activeVeh.speed) > 0.4) {
          const dirSign = activeVeh.speed >= 0 ? 1 : -1;
          activeVeh.angle += turnInput * activeVeh.turnRate * dt * dirSign;
        }
        const nx = THREE.MathUtils.clamp(activeVeh.x + Math.sin(activeVeh.angle) * activeVeh.speed * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        const nz = THREE.MathUtils.clamp(activeVeh.z + Math.cos(activeVeh.angle) * activeVeh.speed * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        const wallHit = hitsAnySolid(nx, nz, 0, 1.3);
        const needsStreet = activeVeh.kind !== 'bicicleta';
        const roadAllowed = !needsStreet || isOnStreet(nx, nz, 0.35) || !isOnStreet(activeVeh.x, activeVeh.z, 0.35);
        if (!wallHit && roadAllowed) {
          activeVeh.x = nx;
          activeVeh.z = nz;
        } else {
          activeVeh.speed *= -0.22;
        }
        const vMesh = vehicleMeshes.get(activeVeh.id);
        if (vMesh) {
          vMesh.position.set(activeVeh.x, 0, activeVeh.z);
          vMesh.rotation.y = activeVeh.angle;
        }
        p.x = activeVeh.x;
        p.z = activeVeh.z;
        p.angle = activeVeh.angle;
        p.y = activeVeh.kind === 'bicicleta' ? 0.55 : activeVeh.kind === 'moto' ? 0.62 : 1.05;
        speedNow = Math.abs(activeVeh.speed);
      } else if (flyingRef.current) {
        if (turnInput !== 0) p.angle += turnInput * 3.0 * dt;
        const flySpeed = 20 * turboBoost;
        const nx = THREE.MathUtils.clamp(p.x + Math.sin(p.angle) * moveForward * flySpeed * dt, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const nz = THREE.MathUtils.clamp(p.z + Math.cos(p.angle) * moveForward * flySpeed * dt, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const hit = hitsAnySolid(nx, nz, p.y, 0);
        if (!hit) {
          p.x = nx;
          p.z = nz;
        }
        if (ascendInput !== 0) {
          p.y = THREE.MathUtils.clamp(p.y + ascendInput * 15 * turboBoost * dt, 0.2, MAX_FLY_HEIGHT);
        } else {
          p.y = Math.max(0.2, p.y + Math.sin(elapsed * 3.2) * 0.015);
        }
        if (p.y <= 0.25 && ascendInput < 0) {
          p.y = 0;
          flyingRef.current = false;
          setIsFlying(false);
        }
        speedNow = Math.abs(moveForward) * flySpeed;
      } else {
        if (turnInput !== 0) p.angle += turnInput * 2.8 * dt;
        const walkSpeed = 12.8 * turboBoost;
        const nx = THREE.MathUtils.clamp(p.x + Math.sin(p.angle) * moveForward * walkSpeed * dt, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const nz = THREE.MathUtils.clamp(p.z + Math.cos(p.angle) * moveForward * walkSpeed * dt, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const hit = hitsAnySolid(nx, nz, p.y, 0);
        if (!hit) {
          p.x = nx;
          p.z = nz;
        }
        if (pendingJumpRef.current && p.y <= 0.04) {
          p.vy = 10.2;
          arcadeSfx.moveClick(mutedRef.current);
        }
        p.vy -= 24 * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
        if (p.y === 0) p.vy = 0;
        speedNow = Math.abs(moveForward) * walkSpeed;
      }
      pendingJumpRef.current = false;

      // Update local avatar rig (seated/hidden in cab so no roof clipping + jetpack flames when flying!)
      localRig.group.position.set(p.x, p.y, p.z);
      localRig.group.rotation.y = p.angle;
      const inEnclosedCab = Boolean(activeVeh && (activeVeh.kind === 'carro' || activeVeh.kind === 'camion' || activeVeh.kind === 'volqueta'));
      localRig.bodyPivot.visible = !inEnclosedCab;
      localRig.flyHalo.visible = flyingRef.current && !activeVeh;
      localRig.jetpackGroup.visible = flyingRef.current && !activeVeh;
      if (flyingRef.current && !activeVeh) {
        localRig.flyHalo.rotation.z = elapsed * 2.6;
        const flameBoost = ascendInput > 0 ? 1.55 : moveForward !== 0 ? 1.25 : 0.9;
        const fL = flameBoost + Math.sin(elapsed * 42) * 0.24;
        const fR = flameBoost + Math.cos(elapsed * 45) * 0.24;
        localRig.jetFlameLeft.scale.set(1, fL, 1);
        localRig.jetFlameRight.scale.set(1, fR, 1);
        localRig.bodyPivot.rotation.x = THREE.MathUtils.damp(
          localRig.bodyPivot.rotation.x,
          moveForward !== 0 ? 0.42 * Math.sign(moveForward) : 0.08,
          7,
          dt
        );
        localRig.leftLeg.rotation.x = THREE.MathUtils.damp(localRig.leftLeg.rotation.x, -0.35, 8, dt);
        localRig.rightLeg.rotation.x = THREE.MathUtils.damp(localRig.rightLeg.rotation.x, -0.25, 8, dt);
        localRig.leftArm.rotation.x = THREE.MathUtils.damp(localRig.leftArm.rotation.x, -0.5, 8, dt);
      } else if (activeVeh && !inEnclosedCab) {
        // Seated pose on moto / bicicleta
        localRig.bodyPivot.rotation.x = THREE.MathUtils.damp(localRig.bodyPivot.rotation.x, 0.2, 8, dt);
        localRig.leftLeg.rotation.x = -0.95;
        localRig.rightLeg.rotation.x = -0.95;
        localRig.leftArm.rotation.x = -0.6;
        localRig.rightArm.rotation.x = -0.6;
      } else {
        localRig.bodyPivot.rotation.x = THREE.MathUtils.damp(localRig.bodyPivot.rotation.x, 0, 9, dt);
        if (!activeVeh && speedNow > 0.5 && p.y <= 0.06) {
          walkPhase += dt * 11;
          const swing = Math.sin(walkPhase) * 0.58;
          localRig.leftLeg.rotation.x = swing;
          localRig.rightLeg.rotation.x = -swing;
          localRig.leftArm.rotation.x = -swing * 0.7;
          if (attackSwingTimer <= 0) {
            localRig.rightArm.rotation.x = swing * 0.5;
            localRig.rightArm.rotation.y = 0;
          }
        } else {
          localRig.leftLeg.rotation.x = THREE.MathUtils.damp(localRig.leftLeg.rotation.x, 0, 10, dt);
          localRig.rightLeg.rotation.x = THREE.MathUtils.damp(localRig.rightLeg.rotation.x, 0, 10, dt);
          localRig.leftArm.rotation.x = THREE.MathUtils.damp(localRig.leftArm.rotation.x, 0, 10, dt);
          if (attackSwingTimer <= 0) {
            localRig.rightArm.rotation.x = THREE.MathUtils.damp(localRig.rightArm.rotation.x, 0, 10, dt);
            localRig.rightArm.rotation.y = THREE.MathUtils.damp(localRig.rightArm.rotation.y, 0, 10, dt);
          }
        }
      }

      // Smooth damped Palo / Bate swing animation
      if (attackSwingTimer > 0) {
        attackSwingTimer = Math.max(0, attackSwingTimer - dt);
        const phase = 1 - attackSwingTimer / 0.34;
        localRig.rightArm.rotation.x = -1.6 + Math.sin(phase * Math.PI) * 0.9;
        localRig.rightArm.rotation.y = Math.cos(phase * Math.PI) * 1.15;
      }

      // Smooth damped chase camera
      const camDist = activeVeh ? 19.5 : flyingRef.current ? 16.5 : 13.5;
      const camHeight = activeVeh ? 9.5 : flyingRef.current ? 7.8 : 6.8;
      _camDesired.set(
        p.x - Math.sin(p.angle) * camDist,
        Math.max(2.5, p.y + camHeight),
        p.z - Math.cos(p.angle) * camDist
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camDesired.x, 5.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camDesired.y, 5.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camDesired.z, 5.5, dt);
      _camTarget.set(p.x, p.y + 1.8, p.z);
      camera.lookAt(_camTarget);

      // Animate floating keys
      keys.forEach((keyItem) => {
        const km = keyMeshes.get(keyItem.id);
        if (!km || keyItem.collected) return;
        km.rotation.y = elapsed * 2.2;
        km.position.y = Math.sin(elapsed * 3.5) * 0.25;
        if (Math.hypot(p.x - keyItem.x, p.z - keyItem.z) < 3.0 && Math.abs(p.y) < 3.8) {
          keyItem.collected = true;
          km.visible = false;
          spawnStarBurst(keyItem.x, 1.5, keyItem.z, '#ffd62e', 10, 6);
          arcadeSfx.scorePoint(mutedRef.current);
          const count = keys.filter((x) => x.collected).length;
          updateMissionState((prev) => ({ ...prev, keysFound: count }));
          addMoney(25000, `Llave encontrada: ${keyItem.label}`, 'mission');
          notifySuccess('¡Llave encontrada! (+$25.000)', `Llevas ${count}/5 llaves (${keyItem.label}).`);
        }
      });

      // Animate & collect cash bundles (including rooftop bonuses & bandit drops!)
      const nowMs = Date.now();
      cashPickups.forEach((cash) => {
        const cm = cashMeshes.get(cash.id);
        if (!cm) return;
        if (cash.collectedAt && !cash.dynamic && nowMs - cash.collectedAt > CASH_RESPAWN_MS) {
          cash.collectedAt = null;
          cm.visible = true;
        }
        if (cash.collectedAt) return;
        cm.rotation.y = elapsed * 1.8;
        cm.position.y = cash.y + Math.sin(elapsed * 3 + cash.x) * 0.28;
        const distXZ = Math.hypot(p.x - cash.x, p.z - cash.z);
        const distY = Math.abs(p.y - cash.y);
        if (distXZ < 3.0 && distY < 3.4) {
          cash.collectedAt = nowMs;
          cm.visible = false;
          spawnStarBurst(cash.x, cash.y + 1.2, cash.z, '#16b84e', 10, 6);
          arcadeSfx.scorePoint(mutedRef.current);
          addMoney(cash.amount, `Encontraste: ${cash.label}`, 'pickup');
          notifySuccess(`¡+${formatMoney(cash.amount)} encontrados!`, cash.label);
        }
      });

      // Animate & collect dog food bags
      dogFoods.forEach((food) => {
        const fm = foodMeshes.get(food.id);
        if (!fm) return;
        if (food.collectedAt && nowMs - food.collectedAt > CASH_RESPAWN_MS) {
          food.collectedAt = null;
          fm.visible = true;
        }
        if (food.collectedAt) return;
        fm.rotation.y = elapsed * 1.4;
        fm.position.y = Math.sin(elapsed * 2.8 + food.z) * 0.18;
        if (Math.hypot(p.x - food.x, p.z - food.z) < 2.8 && p.y < 3.2) {
          food.collectedAt = nowMs;
          fm.visible = false;
          applyWallet((prev) => ({ ...prev, foodCount: prev.foodCount + 1 }));
          spawnStarBurst(food.x, 1, food.z, '#fb923c', 8, 5);
          arcadeSfx.scorePoint(mutedRef.current);
          notifySuccess('¡Alimento recogido!', `Tienes ${walletRef.current.foodCount} bolsa(s) para tus cachorros.`);
        }
      });

      // Doors swing smoothly
      doors.forEach((d) => {
        const rig = doorRigs.get(d.id);
        if (!rig) return;
        const target = d.opened ? -Math.PI * 0.58 : 0;
        rig.hinge.rotation.y = THREE.MathUtils.damp(rig.hinge.rotation.y, target, 6, dt);
      });

      // NPC bandits patrol
      bandits.forEach((b) => {
        const rig = banditRigs.get(b.id);
        if (!rig || b.defeated) return;
        b.patrolAngle += dt * 0.7;
        b.x = b.homeX + Math.cos(b.patrolAngle) * 4.5;
        b.z = b.homeZ + Math.sin(b.patrolAngle) * 4.5;
        rig.group.position.set(b.x, 0, b.z);
        rig.group.rotation.y = -b.patrolAngle;
        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt);
          rig.bodyMat.emissive.set(b.hitFlash > 0 ? '#ffffff' : '#000000');
          rig.bodyMat.emissiveIntensity = b.hitFlash > 0 ? 0.65 : 0;
        }
      });

      // Adopted dog follows player (only 1 adopted dog at a time, rests when sleeping!)
      puppies.forEach((pup) => {
        const rig = puppyRigs.get(pup.id);
        if (!rig) return;
        const isMine = pup.adopted || petCareRef.current.adoptedDogId === pup.id;
        rig.tail.rotation.z = petCareRef.current.sleeping && isMine ? 0.05 : Math.sin(elapsed * 12) * 0.45;
        if (isMine && !petCareRef.current.sleeping) {
          const distBack = 2.9;
          const side = 0.85;
          const tx = p.x - Math.sin(p.angle) * distBack + Math.cos(p.angle) * side;
          const tz = p.z - Math.cos(p.angle) * distBack - Math.sin(p.angle) * side;
          pup.x = THREE.MathUtils.damp(pup.x, tx, 4.2, dt);
          pup.z = THREE.MathUtils.damp(pup.z, tz, 4.2, dt);
          rig.group.position.set(pup.x, 0, pup.z);
          rig.group.rotation.y = Math.atan2(p.x - pup.x, p.z - pup.z);
        }
      });

      // Gentle wandering cats
      cats.forEach((c) => {
        const rig = catRigs.get(c.id);
        if (!rig) return;
        c.wanderT += dt * 0.55;
        c.x = c.homeX + Math.cos(c.wanderT) * 2.8;
        c.z = c.homeZ + Math.sin(c.wanderT * 0.8) * 2.8;
        rig.group.position.set(c.x, 0, c.z);
        rig.group.rotation.y = -c.wanderT;
        rig.tail.rotation.x = -0.35 + Math.sin(elapsed * 5 + c.homeX) * 0.25;
      });

      // Sector discovery
      for (const sec of townConfig.sectors) {
        if (Math.hypot(p.x - sec.x, p.z - sec.z) <= sec.radius) {
          if (sec.label !== lastSector) {
            lastSector = sec.label;
            setCurrentSectorLabel(sec.label);
          }
          if (!missionsRef.current.visitedSectorIds.includes(sec.id)) {
            const nextVisited = [...missionsRef.current.visitedSectorIds, sec.id];
            updateMissionState((prev) => ({ ...prev, visitedSectorIds: nextVisited }));
            addMoney(10000, `Sector descubierto: ${sec.label}`, 'mission');
            notifyInfo('Sector descubierto (+$10.000)', `${sec.label} (${nextVisited.length}/${townConfig.sectors.length})`);
          }
          break;
        }
      }

      // Context prompt
      let prompt: string | null = null;
      const nearVehicle = !activeVeh && p.y < 3
        ? vehicles.find((v) => Math.hypot(p.x - v.x, p.z - v.z) < 4.5)
        : null;
      const nearDoor = p.y < 4 ? doors.find((d) => !d.opened && Math.hypot(p.x - d.x, p.z - d.z) < 4.5) : null;
      const nearPuppy = p.y < 4 ? puppies.find((pup) => !pup.adopted && Math.hypot(p.x - pup.x, p.z - pup.z) < 3.6) : null;
      const nearAdoptedPuppy = p.y < 4 ? puppies.find((pup) => pup.adopted && Math.hypot(p.x - pup.x, p.z - pup.z) < 3.8) : null;
      const nearBandit = p.y < 4.5 ? bandits.find((b) => !b.defeated && Math.hypot(p.x - b.x, p.z - b.z) < 5.8) : null;
      const nearStore = p.y < 4
        ? townConfig.stores.find((s) => Math.hypot(p.x - s.x, p.z - (s.z + s.d / 2 + 1.5)) < 6.2)
        : null;

      if (activeVeh) prompt = `Conduciendo ${VEHICLE_LABELS[activeVeh.kind]} · Pulsa Vehículo (V) para bajar`;
      else if (flyingRef.current) prompt = `Volando (${Math.round(p.y)} m) · Espacio sube · Shift baja · G aterriza`;
      else if (nearDoor) prompt = `Abrir ${nearDoor.label} (E)`;
      else if (nearPuppy) prompt = `Adoptar a ${nearPuppy.name} (E)`;
      else if (nearBandit) prompt = `¡${nearBandit.name} cerca! Usa tu Palo (F)`;
      else if (nearVehicle) prompt = `Subir a ${nearVehicle.label} (V)`;
      else if (nearStore) {
        prompt =
          nearStore.hubKind === 'ropa'
            ? `Entrar a ${nearStore.name} · Comprar Ropa y Palos (E)`
            : nearStore.hubKind === 'banco'
              ? `Entrar a ${nearStore.name} · Dar/Prestar Dinero (E)`
              : nearStore.hubKind === 'actividades'
                ? `Entrar a ${nearStore.name} · Actividades (E)`
                : `Abrir puerta y entrar a ${nearStore.name} (E)`;
      } else if (nearAdoptedPuppy && walletRef.current.foodCount > 0) {
        prompt = `Alimentar a ${nearAdoptedPuppy.name} (E) · Alimento: ${walletRef.current.foodCount}`;
      }

      if ((prompt || '') !== lastPrompt) {
        lastPrompt = prompt || '';
        setNearPrompt(prompt);
      }

      // Safe Vehicle mount/dismount (finds collision-free spot on exit)
      if (pendingVehicleToggleRef.current) {
        pendingVehicleToggleRef.current = false;
        if (activeVeh) {
          currentVehicleIdRef.current = null;
          setActiveVehicleKind(null);
          const offsets = [
            [2.8, 0], [-2.8, 0], [0, 2.8], [0, -2.8],
          ];
          const free = offsets.find(([ox, oz]) => {
            const tx = activeVeh.x + ox;
            const tz = activeVeh.z + oz;
            return (
              Math.abs(tx) < WORLD_RADIUS - 6 &&
              Math.abs(tz) < WORLD_RADIUS - 6 &&
              !colliders.some((c) => Math.abs(tx - c.x) < c.hw && Math.abs(tz - c.z) < c.hd)
            );
          }) || [0, 0];
          p.x = activeVeh.x + free[0];
          p.z = activeVeh.z + free[1];
          p.y = 0;
          activeVeh.speed = 0;
          arcadeSfx.moveClick(mutedRef.current);
        } else if (nearVehicle) {
          flyingRef.current = false;
          setIsFlying(false);
          currentVehicleIdRef.current = nearVehicle.id;
          setActiveVehicleKind(nearVehicle.kind);
          arcadeSfx.moveClick(mutedRef.current);
          notifyInfo(`Subiste a ${nearVehicle.label}`, 'Usa las flechas o D-pad para conducir.');
        }
      }

      // Context action
      if (pendingActionRef.current) {
        pendingActionRef.current = false;
        if (nearDoor) {
          const keysCollected = keys.filter((x) => x.collected).length;
          const openedNow = doors.filter((x) => x.opened).length;
          if (keysCollected > openedNow) {
            nearDoor.opened = true;
            spawnStarBurst(nearDoor.x, 2, nearDoor.z, '#16b84e', 12, 6);
            arcadeSfx.victory(mutedRef.current);
            updateMissionState((prev) => ({ ...prev, doorsOpened: openedNow + 1 }));
            addMoney(30000, `Puerta abierta: ${nearDoor.label}`, 'mission');
            notifySuccess('¡Puerta abierta! (+$30.000)', `${nearDoor.label} (${openedNow + 1}/5).`);
          } else {
            notifyInfo('Necesitas una llave', 'Encuentra una llave dorada primero para abrir esta puerta.');
          }
        } else if (nearPuppy) {
          adoptDogByIdRef.current?.(nearPuppy.id);
        } else if (nearStore) {
          setSelectedObj({ type: 'store', id: nearStore.id });
        } else if (nearAdoptedPuppy) {
          playBarkSfx(mutedRef.current);
          setShowPetModal(true);
        }
      }

      // Palo / Bate swing combat (arcade non-graphic K.O. — drops real cash bundles on street!)
      if (pendingAttackRef.current) {
        pendingAttackRef.current = false;
        attackSwingTimer = 0.34;
        arcadeSfx.moveClick(mutedRef.current);
        const stickMeta = STICK_CATALOG.find((s) => s.id === avatarRef.current.equippedStick) || STICK_CATALOG[0];
        if (nearBandit) {
          nearBandit.hp -= stickMeta.damage;
          nearBandit.hitFlash = 0.28;
          spawnStarBurst(nearBandit.x, 1.8, nearBandit.z, stickMeta.color, 10, 6);
          arcadeSfx.captureOrHit(mutedRef.current);
          if (nearBandit.hp <= 0) {
            nearBandit.defeated = true;
            const bRig = banditRigs.get(nearBandit.id);
            if (bRig) bRig.group.visible = false;
            // Drop 2–3 glowing cash bundles right onto the street!
            spawnDroppedCash(nearBandit.x, nearBandit.z, 12000, 0);
            spawnDroppedCash(nearBandit.x, nearBandit.z, stickMeta.id === 'titanio' ? 20000 : 15000, 1);
            const count = bandits.filter((x) => x.defeated).length;
            updateMissionState((prev) => ({ ...prev, banditsDefeated: count }));
            notifySuccess(`¡Bandido fuera! Soltó dinero`, `Recoge los billetes en el suelo (${count}/5 bandidos).`);
          }
        }
      }

      // Animate burst particles & dispose when finished
      for (let i = burstParticles.length - 1; i >= 0; i -= 1) {
        const bp = burstParticles[i];
        bp.life -= dt;
        bp.vy -= 14 * dt;
        bp.mesh.position.x += bp.vx * dt;
        bp.mesh.position.y += bp.vy * dt;
        bp.mesh.position.z += bp.vz * dt;
        bp.mesh.rotation.x += dt * 8;
        if (bp.life <= 0) {
          scene.remove(bp.mesh);
          bp.mesh.geometry.dispose();
          burstParticles.splice(i, 1);
        }
      }

      // Sync remote multiplayer players smoothly (including height y & flying & outfit changes)
      remotePlayersRef.current.forEach((rp, id) => {
        const sig = avatarSignature(rp.avatar);
        let entry = remoteRigs.get(id);
        if (!entry || entry.sig !== sig) {
          if (entry) {
            scene.remove(entry.rig.group);
            disposeObject3D(entry.rig.group);
          }
          const rig = buildAvatarMesh(rp.avatar);
          rig.group.position.set(rp.x, rp.y || 0, rp.z);
          scene.add(rig.group);
          entry = { rig, sig };
          remoteRigs.set(id, entry);
        }
        _tmpVec.set(rp.x, rp.y || 0, rp.z);
        entry.rig.group.position.lerp(_tmpVec, Math.min(1, dt * 8));
        entry.rig.group.rotation.y = rp.angle;
        entry.rig.flyHalo.visible = Boolean(rp.flying);
        entry.rig.jetpackGroup.visible = Boolean(rp.flying);
        if (rp.flying) entry.rig.flyHalo.rotation.z = elapsed * 2.5;
      });
      remoteRigs.forEach((entry, id) => {
        if (!remotePlayersRef.current.has(id)) {
          scene.remove(entry.rig.group);
          disposeObject3D(entry.rig.group);
          remoteRigs.delete(id);
        }
      });

      radarTick += 1;
      if (radarTick % (isSoftwareGl ? 2 : 4) === 0) drawRadar();

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    // Raycaster: click/tap ANY 3D object to open its contextual action card!
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 9) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactables, true);
      for (const hit of hits) {
        const meta = hit.object.userData?.vvObj as ClickedObjectMeta | undefined;
        if (meta) {
          arcadeSfx.moveClick(mutedRef.current);
          setSelectedObj(meta);
          return;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObs?.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      resizeObs?.disconnect();
      disposeObject3D(scene);
      satTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [townConfig, addMoney, applyWallet]);

  // Economy & Shop Handlers
  const handleBuyOrEquipClothing = (item: ShopClothingItem) => {
    const owned = walletRef.current.ownedItemIds.includes(item.id);
    if (owned) {
      setAvatar((a) => ({ ...a, ...item.apply }));
      notifySuccess('Prenda equipada', `${item.name} ya está puesta en tu avatar.`);
      return;
    }
    if (walletRef.current.balance < item.price) {
      notifyInfo('Saldo insuficiente', `Necesitas ${formatMoney(item.price)} para comprar ${item.name}.`);
      return;
    }
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance - item.price,
      ownedItemIds: [...prev.ownedItemIds, item.id],
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'purchase', label: `Compra: ${item.name}`, amount: -item.price, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    setAvatar((a) => ({ ...a, ...item.apply }));
    arcadeSfx.scorePoint(mutedRef.current);
    notifySuccess('¡Ropa comprada y equipada!', `Compraste ${item.name} por ${formatMoney(item.price)}.`);
  };

  const handleBuyOrEquipStick = (stick: ShopStickItem) => {
    const key = `stick:${stick.id}`;
    const owned = stick.price === 0 || walletRef.current.ownedItemIds.includes(key);
    if (owned) {
      setAvatar((a) => ({ ...a, equippedStick: stick.id }));
      notifySuccess('Palo equipado', `Ahora llevas ${stick.name} en tu mano.`);
      return;
    }
    if (walletRef.current.balance < stick.price) {
      notifyInfo('Saldo insuficiente', `Necesitas ${formatMoney(stick.price)} para comprar ${stick.name}.`);
      return;
    }
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance - stick.price,
      ownedItemIds: [...prev.ownedItemIds, key],
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'purchase', label: `Palo: ${stick.name}`, amount: -stick.price, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    setAvatar((a) => ({ ...a, equippedStick: stick.id }));
    arcadeSfx.scorePoint(mutedRef.current);
    notifySuccess('¡Palo comprado!', `Equipaste ${stick.name}.`);
  };

  const handleGiveMoney = (targetId: string, targetName: string, amount: number, isNpc: boolean) => {
    if (walletRef.current.balance < amount) {
      notifyInfo('Saldo insuficiente', 'Encuentra billetes en el mapa o pide un préstamo.');
      return;
    }
    addMoney(-amount, `Regalo enviado a ${targetName}`, 'gift_sent');
    if (!isNpc) {
      const ev: WorldMoneyEvent = {
        id: `mny_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'gift',
        fromId: playerId,
        fromName: avatar.displayName || defaultName,
        toId: targetId,
        toName: targetName,
        amount,
        createdAt: Date.now(),
      };
      channelRef.current?.send({ type: 'broadcast', event: 'ow:money', payload: ev }).catch(() => {});
    }
    arcadeSfx.scorePoint(mutedRef.current);
    notifySuccess('¡Dinero entregado!', `Le diste ${formatMoney(amount)} a ${targetName}.`);
  };

  const handleLendMoney = (targetId: string, targetName: string, amount: number, isNpc: boolean) => {
    if (walletRef.current.balance < amount) {
      notifyInfo('Saldo insuficiente', 'No tienes suficiente saldo para este préstamo.');
      return;
    }
    const loanId = `loan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const totalDue = Math.round(amount * 1.1);
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance - amount,
      loans: [
        {
          id: loanId,
          direction: 'lent',
          counterpartyId: targetId,
          counterpartyName: targetName,
          principal: amount,
          totalDue,
          createdAt: Date.now(),
          isNpc,
          settled: false,
        },
        ...prev.loans,
      ],
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'loan_given', label: `Préstamo a ${targetName}`, amount: -amount, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    if (!isNpc) {
      const ev: WorldMoneyEvent = {
        id: `mny_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'loan',
        fromId: playerId,
        fromName: avatar.displayName || defaultName,
        toId: targetId,
        toName: targetName,
        amount,
        loanId,
        createdAt: Date.now(),
      };
      channelRef.current?.send({ type: 'broadcast', event: 'ow:money', payload: ev }).catch(() => {});
    }
    notifySuccess('Préstamo realizado', `Prestaste ${formatMoney(amount)} a ${targetName} (recibirás ${formatMoney(totalDue)}).`);
  };

  const handleBorrowBank = (amount: number) => {
    const loanId = `bank_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const totalDue = Math.round(amount * 1.1);
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance + amount,
      loans: [
        {
          id: loanId,
          direction: 'borrowed',
          counterpartyId: 'banco-cross',
          counterpartyName: 'Banco Cross Matrix',
          principal: amount,
          totalDue,
          createdAt: Date.now(),
          isNpc: true,
          settled: false,
        },
        ...prev.loans,
      ],
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'loan_taken', label: 'Préstamo de Banco Cross Matrix', amount, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    arcadeSfx.scorePoint(mutedRef.current);
    notifySuccess('¡Préstamo aprobado!', `Recibiste ${formatMoney(amount)}. Total a pagar: ${formatMoney(totalDue)}.`);
  };

  const handleRepayLoan = (loanId: string) => {
    const loan = walletRef.current.loans.find((l) => l.id === loanId && !l.settled);
    if (!loan || walletRef.current.balance < loan.totalDue) return;
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance - loan.totalDue,
      loans: prev.loans.map((l) => (l.id === loanId ? { ...l, settled: true } : l)),
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'loan_repaid', label: `Pago préstamo: ${loan.counterpartyName}`, amount: -loan.totalDue, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    if (!loan.isNpc) {
      const ev: WorldMoneyEvent = {
        id: `mny_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'repay',
        fromId: playerId,
        fromName: avatar.displayName || defaultName,
        toId: loan.counterpartyId,
        toName: loan.counterpartyName,
        amount: loan.totalDue,
        loanId: loan.id,
        createdAt: Date.now(),
      };
      channelRef.current?.send({ type: 'broadcast', event: 'ow:money', payload: ev }).catch(() => {});
    }
    notifySuccess('¡Deuda pagada!', `Pagaste ${formatMoney(loan.totalDue)} a ${loan.counterpartyName}.`);
  };

  const handleCollectNpcLoan = (loanId: string) => {
    const loan = walletRef.current.loans.find((l) => l.id === loanId && !l.settled && l.isNpc);
    if (!loan) return;
    applyWallet((prev) => ({
      ...prev,
      balance: prev.balance + loan.totalDue,
      loans: prev.loans.map((l) => (l.id === loanId ? { ...l, settled: true } : l)),
      transactions: [
        { id: `tx_${Date.now()}`, kind: 'loan_collected', label: `Cobro préstamo: ${loan.counterpartyName}`, amount: loan.totalDue, createdAt: Date.now() },
        ...prev.transactions.slice(0, 39),
      ],
    }));
    arcadeSfx.victory(mutedRef.current);
    notifySuccess('¡Préstamo cobrado!', `${loan.counterpartyName} te devolvió ${formatMoney(loan.totalDue)} (+10%).`);
  };

  const handleRunActivity = (activity: ActivityOption) => {
    if (walletRef.current.balance < activity.price) {
      notifyInfo('Saldo insuficiente', `Necesitas ${formatMoney(activity.price)} para ${activity.name}.`);
      return;
    }
    addMoney(-activity.price, `Actividad: ${activity.name}`, 'activity');

    if (activity.id === 'mototaxi') {
      const nextKey = townConfig.keys[Math.min(missionsRef.current.keysFound, townConfig.keys.length - 1)];
      teleportPlayerRef.current?.(nextKey ? nextKey.x + 2 : 0, nextKey ? nextKey.z + 2 : 12, 0);
      setEconomyTab(null);
      notifySuccess('¡Llegaste en Mototaxi Express!', `Ahora estás cerca de ${nextKey?.label || 'Parque Principal'}.`);
    } else if (activity.id === 'turbo') {
      turboUntilRef.current = Date.now() + 45_000;
      setTurboSecondsLeft(45);
      setEconomyTab(null);
      notifySuccess('¡Turbo Aéreo activado!', 'Velocidad multiplicada por 45 segundos.');
    } else if (activity.id === 'cafe') {
      spawnStarBurstRef.current?.(playerPosRef.current.x, playerPosRef.current.y + 2, playerPosRef.current.z, '#ffd62e');
      onMatchFinishRef.current?.('win', 120);
      notifySuccess('¡Delicioso café de La Cruz!', 'Ganaste energía y +120 puntos en el ranking.');
    } else if (activity.id === 'rifa') {
      const prizes = [0, 5000, 10000, 15000, 25000, 40000, 60000];
      const won = prizes[Math.floor(Math.random() * prizes.length)];
      if (won > 0) {
        addMoney(won, 'Premio Rifa Rápida Matrix', 'raffle_win');
        arcadeSfx.victory(mutedRef.current);
        notifySuccess(`¡Ganaste ${formatMoney(won)} en la Rifa!`, 'El premio ya se sumó a tu saldo.');
      } else {
        notifyInfo('Casi ganas', 'Sigue participando en la Rifa Matrix.');
      }
    } else if (activity.id === 'cachorros') {
      spawnStarBurstRef.current?.(playerPosRef.current.x, playerPosRef.current.y + 1.5, playerPosRef.current.z, '#ec4899');
      onMatchFinishRef.current?.('win', 150);
      notifySuccess('¡Cachorros felices!', 'Tus mascotas saltaron de alegría (+150 puntos).');
    } else if (activity.id === 'radar') {
      radarUntilRef.current = Date.now() + 60_000;
      setEconomyTab(null);
      notifySuccess('Radar activado (60 s)', 'Mira arriba la dirección de la llave o billete más cercano.');
    } else if (activity.id === 'fuegos') {
      spawnFireworksRef.current?.();
      setEconomyTab(null);
      notifySuccess('¡Fuegos artificiales en el Parque!', 'Mira al cielo sobre el Parque Principal.');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    const msg: WorldChatMessage = {
      id: `owc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      senderId: playerId,
      senderName: avatar.displayName || defaultName,
      text: clean,
      createdAt: Date.now(),
    };
    setChatLog((prev) => [...prev.slice(-39), msg]);
    setChatDraft('');
    channelRef.current
      ?.send({ type: 'broadcast', event: 'ow:chat', payload: msg })
      .catch(() => {});
  };

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  const setDpad = useCallback((dir: keyof typeof dpadRef.current, active: boolean) => {
    dpadRef.current[dir] = active;
  }, []);

  const handlePetAction = (action: 'alimentar' | 'banar' | 'cuidar' | 'descansar' | 'dormir' | 'ladrar') => {
    const cur = petCareRef.current;
    if (!cur.adoptedDogId) return;
    if (action === 'ladrar') {
      playBarkSfx(mutedRef.current);
      notifySuccess(`¡${cur.adoptedDogName || 'Tu perro'} dice: Guau, guau!`, 'Está feliz de acompañarte por La Cruz.');
      return;
    }
    if (action === 'alimentar') {
      if (walletRef.current.foodCount > 0) {
        applyWallet((prev) => ({ ...prev, foodCount: Math.max(0, prev.foodCount - 1) }));
      } else if (walletRef.current.balance >= 6000) {
        addMoney(-6000, `Comida para ${cur.adoptedDogName || 'perrito'}`, 'purchase');
      } else {
        notifyInfo('Sin alimento', 'Necesitas una bolsa de croquetas o $6.000 para alimentar a tu perro.');
        return;
      }
      playBarkSfx(mutedRef.current);
      setPetCare((p) => ({ ...p, hunger: Math.min(100, p.hunger + 30), affection: Math.min(100, p.affection + 10), sleeping: false }));
      notifySuccess(`¡Alimentaste a ${cur.adoptedDogName}!`, 'Hambre y felicidad subieron.');
    } else if (action === 'banar') {
      setPetCare((p) => ({ ...p, hygiene: 100, affection: Math.min(100, p.affection + 12), sleeping: false }));
      arcadeSfx.scorePoint(mutedRef.current);
      notifySuccess(`¡${cur.adoptedDogName} quedó reluciente!`, 'Higiene al 100%.');
    } else if (action === 'cuidar') {
      playBarkSfx(mutedRef.current);
      setPetCare((p) => ({ ...p, affection: Math.min(100, p.affection + 25), energy: Math.min(100, p.energy + 10), sleeping: false }));
      notifySuccess(`¡Cuidaste a ${cur.adoptedDogName}!`, 'Cariño al máximo.');
    } else if (action === 'descansar') {
      setPetCare((p) => ({ ...p, energy: Math.min(100, p.energy + 30), sleeping: false }));
      notifyInfo(`${cur.adoptedDogName} descansó`, 'Ya recuperó energía para caminar contigo.');
    } else if (action === 'dormir') {
      const nextSleep = !cur.sleeping;
      setPetCare((p) => ({ ...p, sleeping: nextSleep, energy: nextSleep ? Math.min(100, p.energy + 40) : p.energy }));
      notifyInfo(
        nextSleep ? `${cur.adoptedDogName} está durmiendo 💤` : `¡${cur.adoptedDogName} despertó!`,
        nextSleep ? 'Toca Despertar cuando quieras que vuelva a seguirte.' : '¡Listo para recorrer The Cross Matrix!'
      );
    }
  };

  const handleBuyAndBuildLot = (lot: WorldLotItem) => {
    const cleanName = lotBuildName.trim() || `Mi Local ${lot.label}`;
    if (walletRef.current.balance < lot.price) {
      notifyInfo('Saldo insuficiente', `Necesitas ${formatMoney(lot.price)} para comprar ${lot.label}.`);
      return;
    }
    addMoney(-lot.price, `Compra y construcción: ${cleanName}`, 'purchase');
    const nextRec: SavedLotRecord = {
      lotId: lot.id,
      ownerId: playerId,
      builtName: cleanName,
      builtCategory: lotBuildCategory,
    };
    setSavedLots((prev) => [...prev.filter((x) => x.lotId !== lot.id), nextRec]);
    rebuildLotRef.current?.(lot.id, cleanName, lotBuildCategory);
    setLotBuildName('');
    setSelectedObj(null);
    arcadeSfx.victory(mutedRef.current);
    notifySuccess(`¡${cleanName} construido!`, `Ya tienes tu propio local en la zona verde de La Cruz.`);
  };

  const persistStoreEdits = useCallback(
    (updater: (prev: WorldStoreEdits) => WorldStoreEdits) => {
      setStoreEdits((prev) => {
        const next = updater(prev);
        saveWorldStoreEdits(townKey, next);
        return next;
      });
    },
    [townKey]
  );

  const openEditStoreForm = useCallback(
    (store: WorldStore) => {
      const gps =
        typeof store.lat === 'number' && typeof store.lng === 'number'
          ? { lat: store.lat, lng: store.lng }
          : worldToLatLng(store.x, store.z, townConfig.centerLat, townConfig.centerLng);
      setEditingStoreId(store.id);
      setStoreForm({
        name: store.name,
        category: store.category,
        address: store.address,
        phone: store.phone || '',
        description: store.description || '',
        wallColor: store.wallColor,
        roofColor: store.roofColor,
        linkedScreen: store.linkedScreen || 'mall',
        lat: String(gps.lat),
        lng: String(gps.lng),
        x: String(Number(store.x.toFixed(1))),
        z: String(Number(store.z.toFixed(1))),
      });
    },
    [townConfig.centerLat, townConfig.centerLng]
  );

  const openCreateStoreForm = useCallback(() => {
    const px = Number(playerPosRef.current.x.toFixed(1));
    const pz = Number(playerPosRef.current.z.toFixed(1));
    const gps = worldToLatLng(px, pz, townConfig.centerLat, townConfig.centerLng);
    setEditingStoreId(null);
    setStoreForm({
      name: '',
      category: 'Comercio Local',
      address: `${townConfig.municipality}, ${townConfig.department}`,
      phone: '',
      description: '',
      wallColor: '#f8fafc',
      roofColor: '#16b84e',
      linkedScreen: 'mall',
      lat: String(gps.lat),
      lng: String(gps.lng),
      x: String(px),
      z: String(pz),
    });
    setGestorTab('create');
    setShowGestorModal(true);
  }, [townConfig.centerLat, townConfig.centerLng, townConfig.municipality, townConfig.department]);

  const handleUseCurrentGps = useCallback(() => {
    if (!navigator.geolocation) {
      notifyInfo('GPS no disponible', 'Tu dispositivo no permite geolocalización en este navegador.');
      return;
    }
    setGpsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const world = latLngToWorld(lat, lng, townConfig.centerLat, townConfig.centerLng);
        setStoreForm((f) => ({
          ...f,
          lat: String(lat),
          lng: String(lng),
          x: String(Number(world.x.toFixed(1))),
          z: String(Number(world.z.toFixed(1))),
        }));
        setGpsLocating(false);
        notifySuccess('GPS sincronizado', `Coordenadas reales capturadas: ${lat}, ${lng}`);
      },
      () => {
        setGpsLocating(false);
        notifyInfo('No se pudo leer el GPS', 'Activa el permiso de ubicación o escribe Lat/Lng manualmente.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }, [townConfig.centerLat, townConfig.centerLng]);

  const handleSaveStoreEdit = useCallback(
    (targetId: string) => {
      if (!isGestorTotal) return;
      const name = storeForm.name.trim();
      if (!name) {
        notifyInfo('Nombre requerido', 'Escribe el nombre de la tienda o cubículo.');
        return;
      }
      const parsedLat = Number(storeForm.lat);
      const parsedLng = Number(storeForm.lng);
      const hasGps = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && storeForm.lat.trim() !== '' && storeForm.lng.trim() !== '';
      let x = Number(storeForm.x);
      let z = Number(storeForm.z);
      let lat = hasGps ? Number(parsedLat.toFixed(6)) : undefined;
      let lng = hasGps ? Number(parsedLng.toFixed(6)) : undefined;
      if (hasGps) {
        const proj = latLngToWorld(parsedLat, parsedLng, townConfig.centerLat, townConfig.centerLng);
        x = proj.x;
        z = proj.z;
      } else if (Number.isFinite(x) && Number.isFinite(z)) {
        const c = worldToLatLng(x, z, townConfig.centerLat, townConfig.centerLng);
        lat = c.lat;
        lng = c.lng;
      } else {
        x = 0;
        z = 0;
      }

      persistStoreEdits((prev) => {
        const isCustom = prev.customStores.some((s) => s.id === targetId);
        if (isCustom) {
          return {
            ...prev,
            customStores: prev.customStores.map((s) =>
              s.id === targetId
                ? {
                    ...s,
                    name,
                    category: storeForm.category.trim() || s.category,
                    address: storeForm.address.trim() || s.address,
                    phone: storeForm.phone.trim() || undefined,
                    description: storeForm.description.trim() || s.description,
                    wallColor: storeForm.wallColor,
                    roofColor: storeForm.roofColor,
                    linkedScreen: storeForm.linkedScreen,
                    x,
                    z,
                    lat,
                    lng,
                  }
                : s
            ),
          };
        }
        return {
          ...prev,
          overrides: {
            ...prev.overrides,
            [targetId]: {
              id: targetId,
              name,
              category: storeForm.category.trim() || undefined,
              address: storeForm.address.trim() || undefined,
              phone: storeForm.phone.trim(),
              description: storeForm.description.trim() || undefined,
              wallColor: storeForm.wallColor,
              roofColor: storeForm.roofColor,
              linkedScreen: storeForm.linkedScreen,
              x,
              z,
              lat,
              lng,
            },
          },
        };
      });
      setEditingStoreId(null);
      arcadeSfx.scorePoint(mutedRef.current);
      notifySuccess('Tienda actualizada en 3D', `${name} se actualizó con su nueva ubicación GPS y características.`);
    },
    [isGestorTotal, storeForm, townConfig.centerLat, townConfig.centerLng, persistStoreEdits]
  );

  const handleCreateCustomStore = useCallback(() => {
    if (!isGestorTotal) return;
    const name = storeForm.name.trim();
    if (!name) {
      notifyInfo('Nombre requerido', 'Escribe el nombre de la nueva tienda o cubículo.');
      return;
    }
    const parsedLat = Number(storeForm.lat);
    const parsedLng = Number(storeForm.lng);
    const hasGps = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && storeForm.lat.trim() !== '' && storeForm.lng.trim() !== '';
    let x = Number(storeForm.x);
    let z = Number(storeForm.z);
    if (!Number.isFinite(x)) x = playerPosRef.current.x;
    if (!Number.isFinite(z)) z = playerPosRef.current.z;
    if (hasGps) {
      const proj = latLngToWorld(parsedLat, parsedLng, townConfig.centerLat, townConfig.centerLng);
      x = proj.x;
      z = proj.z;
    }
    const finalGps = hasGps
      ? { lat: Number(parsedLat.toFixed(6)), lng: Number(parsedLng.toFixed(6)) }
      : worldToLatLng(x, z, townConfig.centerLat, townConfig.centerLng);

    const newStore: WorldStore = {
      id: `custom-${Date.now()}`,
      name: name.slice(0, 32),
      category: storeForm.category.trim() || 'Comercio Gestor',
      address: storeForm.address.trim() || townConfig.municipality,
      phone: storeForm.phone.trim() || undefined,
      zone: townConfig.municipality,
      x,
      z,
      w: 10.5,
      d: 8.8,
      h: 6.8,
      wallColor: storeForm.wallColor,
      roofColor: storeForm.roofColor,
      isSupermarket: storeForm.linkedScreen === 'marketplace',
      isRealRegistered: true,
      hubKind: 'cubiculo',
      linkedScreen: storeForm.linkedScreen,
      district: 'Creados por Gestor',
      description: storeForm.description.trim() || `Módulo creado por Gestor Total en The Cross Matrix.`,
      lat: finalGps.lat,
      lng: finalGps.lng,
    };
    persistStoreEdits((prev) => ({
      ...prev,
      customStores: [...prev.customStores, newStore],
    }));
    teleportPlayerRef.current?.(x, z + newStore.d / 2 + 4, 0);
    setShowGestorModal(false);
    arcadeSfx.victory(mutedRef.current);
    notifySuccess(`¡${newStore.name} creado en 3D!`, `Ubicado en GPS ${finalGps.lat}, ${finalGps.lng}.`);
  }, [isGestorTotal, storeForm, townConfig.centerLat, townConfig.centerLng, townConfig.municipality, persistStoreEdits]);

  const handleDeleteStore = useCallback(
    (storeId: string, storeName: string) => {
      if (!isGestorTotal) return;
      persistStoreEdits((prev) => {
        const isCustom = prev.customStores.some((s) => s.id === storeId);
        if (isCustom) {
          return { ...prev, customStores: prev.customStores.filter((s) => s.id !== storeId) };
        }
        return {
          ...prev,
          deletedIds: prev.deletedIds.includes(storeId) ? prev.deletedIds : [...prev.deletedIds, storeId],
        };
      });
      setSelectedObj(null);
      setEditingStoreId(null);
      arcadeSfx.moveClick(mutedRef.current);
      notifyInfo('Tienda eliminada de 3D', `${storeName} fue retirada de The Cross Matrix (puedes restaurarla desde Gestor 3D).`);
    },
    [isGestorTotal, persistStoreEdits]
  );

  const handleRestoreStore = useCallback(
    (storeId: string) => {
      if (!isGestorTotal) return;
      persistStoreEdits((prev) => ({
        ...prev,
        deletedIds: prev.deletedIds.filter((id) => id !== storeId),
      }));
      notifySuccess('Tienda restaurada', 'Ya volvió a aparecer en The Cross Matrix.');
    },
    [isGestorTotal, persistStoreEdits]
  );

  const groupedCubicles = useMemo(() => {
    const groups = new Map<string, WorldStore[]>();
    townConfig.stores.forEach((s) => {
      if (!s.linkedScreen && s.hubKind !== 'cubiculo') return;
      const key = s.district || (s.isRealRegistered ? 'Tiendas Registradas' : 'Lugares Emblemáticos');
      const arr = groups.get(key) || [];
      arr.push(s);
      groups.set(key, arr);
    });
    return Array.from(groups.entries());
  }, [townConfig.stores]);

  const sectorPct = Math.round(
    (Math.min(missions.visitedSectorIds.length, townConfig.sectors.length) /
      townConfig.sectors.length) *
      100
  );
  const completedMissionsCount =
    (missions.keysFound >= 5 ? 1 : 0) +
    (missions.doorsOpened >= 5 ? 1 : 0) +
    (missions.banditsDefeated >= 5 ? 1 : 0) +
    (petCare.adoptedDogId ? 1 : 0) +
    (sectorPct >= 100 ? 1 : 0);

  return (
    <div
      className={`flex flex-col w-full overflow-hidden bg-[#0d1c14] shadow-xl select-none ${
        fullscreen ? 'fixed inset-0 z-[80] h-[100dvh] w-[100vw] rounded-none border-0' : 'h-[620px] sm:h-[700px] rounded-3xl border border-emerald-500/40'
      }`}
    >
      {/* 3D Viewport & Floating HUD overlays */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {/* Isolated WebGL mount */}
        <div ref={mountRef} className="w-full h-full" />

        {isPaused && (
          <div className="absolute inset-0 z-30 bg-slate-950/55 flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
            <span className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-lg">
              Juego en pausa
            </span>
            <p className="text-xs text-slate-200 font-semibold">Pulsa Play / Start o Seguir en el control para continuar.</p>
          </div>
        )}

      {/* Top-Left Spec Badge + Live Weather/Clock + Balance + Missions */}
      <div className="pointer-events-auto absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-20 max-w-[74%]">
        <div className="rounded-2xl bg-slate-950/90 border border-emerald-400/50 px-3 py-1.5 text-white shadow-lg">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#ffd62e] leading-none">
            The Cross Matrix · {townConfig.municipality}
          </p>
          <p className="text-xs font-bold leading-tight">
            {currentSectorLabel} · {remotePlayersCount + 1} en línea
            {turboSecondsLeft > 0 ? ` · Turbo ${turboSecondsLeft}s` : ''}
          </p>
        </div>

        <div className="min-h-[34px] px-2.5 py-1 rounded-2xl bg-slate-950/88 border border-sky-400/40 text-sky-100 text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg">
          {liveWeather.isRaining ? (
            <CloudRain className="w-3.5 h-3.5 text-sky-300" />
          ) : liveWeather.phase === 'noche' || liveWeather.phase === 'madrugada' ? (
            <Moon className="w-3.5 h-3.5 text-amber-200" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-[#ffd62e]" />
          )}
          <span>{liveWeather.tempC}°C · {liveWeather.label} · {liveWeather.hourLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => setEconomyTab('dinero')}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-emerald-950/92 hover:bg-emerald-900 border border-[#16b84e]/80 text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <Wallet className="w-3.5 h-3.5" />
          <span>{formatMoney(wallet.balance)}</span>
        </button>

        {petCare.adoptedDogId && (
          <button
            type="button"
            onClick={() => setShowPetModal(true)}
            className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-amber-950/92 hover:bg-amber-900 border border-amber-400/70 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>{petCare.adoptedDogName}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowMissions((v) => !v)}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-slate-950/90 hover:bg-slate-900 border border-[#ffd62e]/60 text-[#ffd62e] text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Misiones {completedMissionsCount}/5</span>
        </button>

        <button
          type="button"
          onClick={() => setEconomyTab('ropa')}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-pink-700 hover:bg-pink-600 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <Shirt className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tienda</span>
        </button>

        <button
          type="button"
          onClick={() => setShowAvatarEditor(true)}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-slate-950/90 hover:bg-slate-800 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <UserCircle2 className="w-3.5 h-3.5 text-[#ffd62e]" />
          <span className="hidden sm:inline">Avatar</span>
        </button>

        <button
          type="button"
          onClick={() => setShowChat((v) => !v)}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-slate-950/90 hover:bg-slate-800 border border-sky-400/50 text-sky-200 text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden sm:inline">Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setShowModulesModal(true)}
          className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-indigo-950/92 hover:bg-indigo-900 border border-indigo-400/70 text-indigo-100 text-xs font-extrabold inline-flex items-center gap-1 shadow-lg cursor-pointer"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#ffd62e]" />
          <span className="hidden sm:inline">Cubículos App</span>
        </button>

        {isGestorTotal && (
          <button
            type="button"
            onClick={() => {
              setEditingStoreId(null);
              setGestorTab('manage');
              setShowGestorModal(true);
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-2xl bg-[#ffd62e] hover:bg-amber-300 border border-slate-900/40 text-slate-950 text-xs font-black inline-flex items-center gap-1 shadow-lg cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Gestor 3D</span>
          </button>
        )}
      </div>

      {/* Top-Right Mini-Radar + Real Satellite Modal + Fullscreen Toggle */}
      <div className="pointer-events-auto absolute top-3 right-3 flex flex-col items-end gap-1.5 z-20">
        <div className="flex items-start gap-1.5">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={() => (fullscreen && onExitFullscreen ? onExitFullscreen() : onToggleFullscreen())}
              aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              className="min-h-[32px] px-2.5 py-1 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-white/25 text-white text-[10.5px] font-bold inline-flex items-center gap-1 shadow-lg cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{fullscreen ? 'Salir' : 'Completa'}</span>
            </button>
          )}
          <div className="rounded-2xl overflow-hidden border-2 border-[#ffd62e]/80 bg-slate-950 shadow-lg">
            <canvas ref={radarCanvasRef} width={96} height={96} className="block w-[76px] h-[76px] sm:w-[96px] sm:h-[96px]" />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowSatelliteModal(true)}
          className="min-h-[28px] px-2.5 py-1 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-[10.5px] font-bold inline-flex items-center gap-1 shadow cursor-pointer"
        >
          <Globe2 className="w-3 h-3" />
          <span>Satélite GPS</span>
        </button>
      </div>

      {/* GTA-Style Vehicle Radio Strip (shown whenever riding a vehicle!) */}
      {activeVehicleKind && radioStations.length > 0 && (
        <div className="pointer-events-auto absolute top-20 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-950/92 border border-[#16b84e]/60 px-2.5 py-1.5 text-white shadow-xl max-w-[90vw]">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-black uppercase text-[#ffd62e] mr-1">
            <Radio className="w-3.5 h-3.5" />
            <span>Radio</span>
          </span>
          {radioStations.slice(0, 3).map((st) => {
            const isCurrent = activeRadio?.id === st.id && radioPlaying;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => (isCurrent ? onStopRadio?.() : onPlayRadio?.(st))}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer truncate max-w-[115px] ${
                  isCurrent
                    ? 'bg-[#16b84e] text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {st.name}
              </button>
            );
          })}
          {radioPlaying && (
            <button
              type="button"
              onClick={() => onStopRadio?.()}
              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
            >
              Off
            </button>
          )}
        </div>
      )}

      {/* Radar Hint / Context Prompt */}
      {(radarHint || nearPrompt) && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[90vw]">
          {radarHint && (
            <div className="px-3 py-1 rounded-full bg-emerald-950/95 border border-[#4ade80]/70 text-[#4ade80] text-[11px] font-extrabold shadow-lg whitespace-nowrap">
              Radar: {radarHint}
            </div>
          )}
          {nearPrompt && (
            <div className="px-3.5 py-1.5 rounded-full bg-slate-950/92 border border-[#ffd62e]/70 text-[#ffd62e] text-xs font-extrabold shadow-lg whitespace-nowrap truncate max-w-full">
              {nearPrompt}
            </div>
          )}
        </div>
      )}

      {/* Compact Altitude Helper when Flying */}
      {isFlying && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => setDpad('ascend', true)}
            onPointerUp={() => setDpad('ascend', false)}
            onPointerLeave={() => setDpad('ascend', false)}
            onPointerCancel={() => setDpad('ascend', false)}
            className="touch-none min-h-[34px] px-3 rounded-full bg-emerald-600/95 border border-emerald-200/80 text-white text-[11px] font-extrabold shadow-lg cursor-pointer"
          >
            ↑ Subir
          </button>
          <button
            type="button"
            onPointerDown={() => setDpad('descend', true)}
            onPointerUp={() => setDpad('descend', false)}
            onPointerLeave={() => setDpad('descend', false)}
            onPointerCancel={() => setDpad('descend', false)}
            className="touch-none min-h-[34px] px-3 rounded-full bg-amber-600/95 border border-amber-200/80 text-white text-[11px] font-extrabold shadow-lg cursor-pointer"
          >
            ↓ Bajar
          </button>
        </div>
      )}
      </div>

      {/* Unified Retro Gamepad Controller — exact same control as all other Vértice Vivo games */}
      <RetroGamepad
        fullscreen={fullscreen}
        paused={isPaused}
        centerLabel={
          isPaused
            ? 'EN PAUSA'
            : isFlying
              ? 'JETPACK'
              : activeVehicleKind
                ? VEHICLE_LABELS[activeVehicleKind]
                : currentSectorLabel
        }
        onStart={() => {
          if (isPaused) {
            setIsPaused(false);
          } else {
            pendingActionRef.current = true;
          }
        }}
        onPause={() => setIsPaused((v) => !v)}
        dpadLabels={{ up: 'Avanzar', down: 'Retroceder', left: 'Izquierda', right: 'Derecha' }}
        onDirectionHoldStart={(dir) => setDpad(dir, true)}
        onDirectionHoldEnd={(dir) => setDpad(dir, false)}
        actions={[
          {
            id: 'use',
            label: 'Usar',
            keyBadge: 'A',
            onPress: () => {
              pendingActionRef.current = true;
            },
          },
          {
            id: 'stick',
            label: 'Palo',
            keyBadge: 'B',
            onPress: () => {
              pendingAttackRef.current = true;
            },
          },
          {
            id: 'vehicle',
            label: activeVehicleKind ? 'Bajar' : 'Vehíc.',
            keyBadge: 'X',
            active: Boolean(activeVehicleKind),
            onPress: () => {
              pendingVehicleToggleRef.current = true;
            },
          },
          {
            id: 'fly',
            label: isFlying ? 'Tierra' : 'Volar',
            keyBadge: 'Y',
            active: isFlying,
            onPress: () => {
              pendingFlyToggleRef.current = true;
            },
          },
          {
            id: 'jump_up',
            label: isFlying ? 'Subir' : 'Saltar',
            keyBadge: 'C',
            onHoldStart: () => {
              if (isFlying) {
                setDpad('ascend', true);
              } else {
                pendingJumpRef.current = true;
              }
            },
            onHoldEnd: () => {
              setDpad('ascend', false);
            },
          },
        ]}
      />

      {/* Economy Modal (Ropa / Palos / Dinero & Préstamos / Actividades) */}
      {economyTab && (
        <EconomyModal
          initialTab={economyTab}
          townLabel={townConfig.townLabel}
          wallet={wallet}
          avatar={avatar}
          remotePlayers={remotePlayersList}
          onClose={() => setEconomyTab(null)}
          onBuyOrEquipClothing={handleBuyOrEquipClothing}
          onBuyOrEquipStick={handleBuyOrEquipStick}
          onGiveMoney={handleGiveMoney}
          onLendMoney={handleLendMoney}
          onBorrowBank={handleBorrowBank}
          onRepayLoan={handleRepayLoan}
          onCollectNpcLoan={handleCollectNpcLoan}
          onRunActivity={handleRunActivity}
          onBuyDogFood={() => {
            if (walletRef.current.balance < 6000) {
              notifyInfo('Saldo insuficiente', 'Necesitas $6.000 para comprar croquetas.');
              return;
            }
            applyWallet((prev) => ({
              ...prev,
              balance: prev.balance - 6000,
              foodCount: (prev.foodCount || 0) + 1,
              transactions: [
                { id: `tx_${Date.now()}`, kind: 'purchase', label: 'Compra: Croquetas para cachorro', amount: -6000, createdAt: Date.now() },
                ...prev.transactions.slice(0, 39),
              ],
            }));
            arcadeSfx.scorePoint(mutedRef.current);
            notifySuccess('¡Alimento comprado!', `Ahora tienes ${walletRef.current.foodCount} bolsa(s) para tus perritos.`);
          }}
        />
      )}

      {/* Missions Modal */}
      {showMissions && (
        <div className="fixed inset-0 z-[105] bg-black/65 flex items-center justify-center p-4" onClick={() => setShowMissions(false)}>
          <div
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-[#ffd62e]/60 p-5 text-white space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base flex items-center gap-2 text-[#ffd62e]">
                <Compass className="w-5 h-5" />
                <span>5 Misiones · The Cross Matrix</span>
              </h3>
              <button type="button" onClick={() => setShowMissions(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { icon: <KeyRound className="w-4 h-4 text-[#ffd62e]" />, label: '1. Encontrar 5 llaves doradas', val: `${Math.min(5, missions.keysFound)}/5`, done: missions.keysFound >= 5 },
                { icon: <DoorOpen className="w-4 h-4 text-amber-400" />, label: '2. Abrir las 5 puertas del pueblo', val: `${Math.min(5, missions.doorsOpened)}/5`, done: missions.doorsOpened >= 5 },
                { icon: <Shield className="w-4 h-4 text-[#ef3340]" />, label: '3. Derrotar 5 bandidos (con palo)', val: `${Math.min(5, missions.banditsDefeated)}/5`, done: missions.banditsDefeated >= 5 },
                { icon: <Heart className="w-4 h-4 text-sky-400" />, label: '4. Adoptar y cuidar tu perro fiel', val: petCare.adoptedDogId ? '1/1' : '0/1', done: Boolean(petCare.adoptedDogId) },
                { icon: <Compass className="w-4 h-4 text-[#16b84e]" />, label: '5. Recorrer todo el pueblo', val: `${sectorPct}%`, done: sectorPct >= 100 },
              ].map((m) => (
                <div
                  key={m.label}
                  className={`rounded-2xl border p-3 flex items-center justify-between ${
                    m.done
                      ? 'bg-emerald-950/70 border-[#16b84e] text-emerald-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-bold">
                    {m.icon}
                    <span>{m.label}</span>
                  </span>
                  <span className="font-mono font-black text-sm">{m.done ? '✓' : m.val}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Radar: amarillo = llaves, verde claro = billetes, rosa = ropa, turquesa = banco, rojo = bandidos, azul = cachorros. ¡Vuela (G) para recoger fajos grandes en los techos!
            </p>
          </div>
        </div>
      )}

      {/* Avatar Customizer Modal */}
      {showAvatarEditor && (
        <div className="fixed inset-0 z-[105] bg-black/65 flex items-center justify-center p-4" onClick={() => setShowAvatarEditor(false)}>
          <div
            className="w-full max-w-lg max-h-[86vh] overflow-y-auto rounded-3xl bg-slate-900 border border-emerald-400/60 p-5 text-white space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base flex items-center gap-2 text-[#16b84e]">
                <UserCircle2 className="w-5 h-5" />
                <span>Personalizar Avatar 3D</span>
              </h3>
              <button type="button" onClick={() => setShowAvatarEditor(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Nombre visible</label>
                <input
                  type="text"
                  maxLength={24}
                  value={avatar.displayName}
                  onChange={(e) => setAvatar((a) => ({ ...a, displayName: e.target.value }))}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Figura / Género</label>
                  <div className="flex gap-1.5">
                    {(['masculino', 'femenino'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setAvatar((a) => ({ ...a, gender: g }))}
                        className={`flex-1 py-1.5 rounded-xl font-bold capitalize cursor-pointer ${
                          avatar.gender === g ? 'bg-[#16b84e] text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Edad / Estatura</label>
                  <div className="flex gap-1">
                    {(['joven', 'adulto', 'mayor'] as const).map((age) => (
                      <button
                        key={age}
                        type="button"
                        onClick={() => setAvatar((a) => ({ ...a, ageGroup: age }))}
                        className={`flex-1 py-1.5 rounded-xl font-bold capitalize text-[11px] cursor-pointer ${
                          avatar.ageGroup === age ? 'bg-[#ffd62e] text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {age}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {profile?.avatar_url && (
                <button
                  type="button"
                  onClick={() =>
                    setAvatar((a) => ({
                      ...a,
                      photoUrl: a.photoUrl ? null : profile.avatar_url || null,
                    }))
                  }
                  className={`w-full min-h-[34px] rounded-xl font-bold text-[11px] border cursor-pointer ${
                    avatar.photoUrl
                      ? 'bg-emerald-950 border-[#16b84e] text-emerald-200'
                      : 'bg-slate-800 border-slate-600 text-slate-200'
                  }`}
                >
                  {avatar.photoUrl ? '✓ Usando tu foto real en el rostro (tocar para quitar)' : 'Usar mi foto de perfil en el rostro del muñeco'}
                </button>
              )}
              <div>
                <label className="block font-bold text-slate-300 mb-1">Rostro / Expresión</label>
                <div className="flex flex-wrap gap-1.5">
                  {FACE_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, face: f.id }))}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${avatar.face === f.id ? 'bg-[#16b84e] text-white' : 'bg-slate-800 text-slate-300'}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Tono de piel</label>
                <div className="flex flex-wrap gap-2">
                  {SKIN_TONES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, skinColor: c }))}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${avatar.skinColor === c ? 'border-[#ffd62e] scale-110' : 'border-white/30'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Peinado</label>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_STYLE_OPTIONS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, hairStyle: h.id }))}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${avatar.hairStyle === h.id ? 'bg-[#ffd62e] text-slate-950' : 'bg-slate-800 text-slate-300'}`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Color de cabello</label>
                <div className="flex flex-wrap gap-2">
                  {HAIR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, hairColor: c }))}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${avatar.hairColor === c ? 'border-[#ffd62e] scale-110' : 'border-white/30'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Ropa base</label>
                <div className="flex flex-wrap gap-1.5">
                  {OUTFIT_STYLE_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, outfitStyle: o.id }))}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${avatar.outfitStyle === o.id ? 'bg-[#16b84e] text-white' : 'bg-slate-800 text-slate-300'}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Color ropa</label>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTFIT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatar((a) => ({ ...a, shirtColor: c }))}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${avatar.shirtColor === c ? 'border-[#ffd62e]' : 'border-white/30'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Color pantalón</label>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTFIT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatar((a) => ({ ...a, pantsColor: c }))}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${avatar.pantsColor === c ? 'border-[#ffd62e]' : 'border-white/30'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Accesorio</label>
                <div className="flex flex-wrap gap-1.5">
                  {ACCESSORY_OPTIONS.map((ac) => (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, accessory: ac.id }))}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${avatar.accessory === ac.id ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                    >
                      {ac.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAvatarEditor(false);
                  setEconomyTab('ropa');
                }}
                className="flex-1 min-h-[42px] rounded-2xl bg-pink-700 hover:bg-pink-600 text-white font-extrabold text-xs cursor-pointer"
              >
                Ir a Tienda de Ropa
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAvatarEditor(false);
                  notifySuccess('Avatar actualizado', 'Tu estilo ya aparece en The Cross Matrix.');
                }}
                className="flex-1 min-h-[42px] rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-xs cursor-pointer"
              >
                Guardar y jugar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Local World Chat & Direct Call Drawer */}
      {showChat && (
        <div className="absolute bottom-28 left-3 z-40 w-[min(92vw,330px)] rounded-2xl bg-slate-950/94 border border-sky-400/50 p-3 text-white shadow-2xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-sky-300 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat y Llamadas · The Cross Matrix</span>
            </span>
            <button type="button" onClick={() => setShowChat(false)} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {remotePlayersList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-1 border-b border-white/10">
              {remotePlayersList.map((rp) => (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => setCallingContact({ id: rp.id, name: rp.name })}
                  className="px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Phone className="w-3 h-3" />
                  <span>Llamar {rp.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className="max-h-36 overflow-y-auto space-y-1 text-xs pr-1">
            {chatLog.length === 0 ? (
              <p className="text-slate-400 text-[11px]">Saluda a otros vecinos con avatar en el pueblo.</p>
            ) : (
              chatLog.map((m) => (
                <div key={m.id} className="rounded-lg bg-white/10 px-2 py-1">
                  <span className="font-bold text-[#ffd62e]">{m.senderName}: </span>
                  <span className="break-words">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-1.5">
            <input
              type="text"
              maxLength={140}
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Escribe un mensaje..."
              className="flex-1 min-h-[34px] px-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <button type="submit" className="min-h-[34px] px-3 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Interactive 3D Object Action Modal (Raycaster Click on ANY Object!) */}
      {selectedObj && (() => {
        const store = selectedObj.type === 'store' ? townConfig.stores.find((s) => s.id === selectedObj.id) : null;
        const veh = selectedObj.type === 'vehicle' ? townConfig.vehicles.find((v) => v.id === selectedObj.id) : null;
        const dog = selectedObj.type === 'dog' ? townConfig.puppies.find((p) => p.id === selectedObj.id) : null;
        const cat = selectedObj.type === 'cat' ? (townConfig.cats || []).find((c) => c.id === selectedObj.id) : null;
        const lot = selectedObj.type === 'lot'
          ? (liveLotsRef.current.find((l) => l.id === selectedObj.id) || (townConfig.lots || []).find((l) => l.id === selectedObj.id))
          : null;
        const bandit = selectedObj.type === 'bandit' ? townConfig.bandits.find((b) => b.id === selectedObj.id) : null;
        const keyItem = selectedObj.type === 'key' ? townConfig.keys.find((k) => k.id === selectedObj.id) : null;
        const cashItem = selectedObj.type === 'cash' ? townConfig.moneyPickups.find((m) => m.id === selectedObj.id) : null;
        const foodItem = selectedObj.type === 'food' ? (townConfig.dogFoods || []).find((f) => f.id === selectedObj.id) : null;

        const goToScreen = (screen: AppScreen) => {
          setSelectedObj(null);
          onExitFullscreen?.();
          onNavigate?.(screen);
        };

        return (
          <div className="fixed inset-0 z-[110] bg-black/70 flex items-center justify-center p-4" onClick={() => setSelectedObj(null)}>
            <div
              className="w-full max-w-md max-h-[86vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e] p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  {store?.hubKind === 'iglesia' && <Mountain className="w-5 h-5 text-amber-500" />}
                  {store && store.hubKind !== 'iglesia' && <Store className="w-5 h-5 text-[#16b84e]" />}
                  {veh && <Car className="w-5 h-5 text-sky-600" />}
                  {dog && <Heart className="w-5 h-5 text-amber-500" />}
                  {cat && <Heart className="w-5 h-5 text-sky-500" />}
                  {lot && <Store className="w-5 h-5 text-emerald-600" />}
                  {bandit && <Swords className="w-5 h-5 text-rose-500" />}
                  {keyItem && <KeyRound className="w-5 h-5 text-amber-500" />}
                  {cashItem && <Wallet className="w-5 h-5 text-emerald-500" />}
                  {foodItem && <Heart className="w-5 h-5 text-orange-500" />}
                  <span>
                    {store?.name || veh?.label || dog?.name || cat?.name || lot?.builtName || lot?.label || bandit?.name || keyItem?.label || cashItem?.label || foodItem?.label || 'Objeto'}
                  </span>
                </h3>
                <button type="button" onClick={() => setSelectedObj(null)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {store && (() => {
                const storeGps =
                  typeof store.lat === 'number' && typeof store.lng === 'number'
                    ? { lat: store.lat, lng: store.lng }
                    : worldToLatLng(store.x, store.z, townConfig.centerLat, townConfig.centerLng);
                const isEditingThis = isGestorTotal && editingStoreId === store.id;

                return (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {store.description || `${store.category} · ${store.address}`}
                    </p>
                    <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-bold">
                        <MapPin className="w-3.5 h-3.5 text-sky-600" />
                        <span>GPS: {storeGps.lat}, {storeGps.lng}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildGoogleEarthUrl(storeGps.lat, storeGps.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-lg bg-sky-600 text-white font-bold inline-flex items-center gap-1"
                        >
                          <Globe2 className="w-3 h-3" />
                          <span>Google Earth</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedObj(null);
                            setShowSatelliteModal(true);
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-700 text-white font-bold cursor-pointer"
                        >
                          Mapa GPS
                        </button>
                      </div>
                    </div>

                    {/* Iglesia / Parroquia: PHOTOS ONLY — strictly zero selling or messaging! */}
                    {store.noCommerce ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(store.photos && store.photos.length > 0
                            ? store.photos
                            : ['/assets/aistudio/iglesia.png_a9fdf3d9.png', '/assets/aistudio/pueblo.png_7044268c.jpg']
                          ).map((imgUrl, idx) => (
                            <img
                              key={imgUrl}
                              src={imgUrl}
                              alt={`${store.name} foto ${idx + 1}`}
                              className="w-full h-36 object-cover rounded-2xl border border-slate-200 dark:border-slate-700"
                            />
                          ))}
                        </div>
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 text-center">
                          Patrimonio cultural y espiritual de La Cruz, Nariño · Solo galería fotográfica.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {store.hubKind === 'ropa' && (
                            <button type="button" onClick={() => { setSelectedObj(null); setEconomyTab('ropa'); }} className="min-h-[40px] rounded-xl bg-pink-700 text-white text-xs font-extrabold cursor-pointer">
                              Comprar Ropa y Palos
                            </button>
                          )}
                          {store.hubKind === 'banco' && (
                            <button type="button" onClick={() => { setSelectedObj(null); setEconomyTab('dinero'); }} className="min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-extrabold cursor-pointer">
                              Banco y Préstamos
                            </button>
                          )}
                          {store.hubKind === 'actividades' && (
                            <button type="button" onClick={() => { setSelectedObj(null); setEconomyTab('actividades'); }} className="min-h-[40px] rounded-xl bg-sky-600 text-white text-xs font-extrabold cursor-pointer">
                              Ver Actividades
                            </button>
                          )}
                          {store.linkedScreen && onNavigate && (
                            <button
                              type="button"
                              onClick={() => goToScreen(store.linkedScreen!)}
                              className="min-h-[40px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer sm:col-span-2"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Abrir {APP_MODULE_LABELS[store.linkedScreen] || store.name}</span>
                            </button>
                          )}
                          {!store.linkedScreen && !store.hubKind && onNavigate && (
                            <button type="button" onClick={() => goToScreen('mall')} className="min-h-[40px] rounded-xl bg-[#16b84e] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Centro Comercial Virtual</span>
                            </button>
                          )}
                        </div>
                        {store.phone && (
                          <a
                            href={`https://wa.me/57${store.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                              `Hola ${store.name}, te encontré en The Cross Matrix de Vértice Vivo.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <span>Contactar por WhatsApp</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Exclusive Gestor Total 3D Editing & GPS Relocation */}
                    {isGestorTotal && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        {!isEditingThis ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => openEditStoreForm(store)}
                              className="min-h-[38px] rounded-xl bg-[#ffd62e] hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar / GPS</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStore(store.id, store.name)}
                              className="min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Eliminar tienda</span>
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2 rounded-2xl bg-amber-50/90 dark:bg-slate-800/90 border border-amber-400/70 p-3 text-xs">
                            <p className="font-black text-slate-900 dark:text-[#ffd62e] uppercase text-[10px]">
                              Editor Gestor Total · {store.id}
                            </p>
                            <input
                              type="text"
                              value={storeForm.name}
                              onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                              placeholder="Nombre visible"
                              className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={storeForm.category}
                                onChange={(e) => setStoreForm((f) => ({ ...f, category: e.target.value }))}
                                placeholder="Categoría"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />
                              <input
                                type="text"
                                value={storeForm.phone}
                                onChange={(e) => setStoreForm((f) => ({ ...f, phone: e.target.value }))}
                                placeholder="Teléfono"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />
                            </div>
                            <input
                              type="text"
                              value={storeForm.address}
                              onChange={(e) => setStoreForm((f) => ({ ...f, address: e.target.value }))}
                              placeholder="Dirección"
                              className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            />
                            <textarea
                              rows={2}
                              value={storeForm.description}
                              onChange={(e) => setStoreForm((f) => ({ ...f, description: e.target.value }))}
                              placeholder="Descripción o características heredadas..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px]"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <label className="flex items-center justify-between rounded-lg bg-white/80 dark:bg-slate-900 px-2.5 py-1.5 border border-slate-300 dark:border-slate-600 text-[11px]">
                                <span>Pared</span>
                                <input type="color" value={storeForm.wallColor} onChange={(e) => setStoreForm((f) => ({ ...f, wallColor: e.target.value }))} />
                              </label>
                              <label className="flex items-center justify-between rounded-lg bg-white/80 dark:bg-slate-900 px-2.5 py-1.5 border border-slate-300 dark:border-slate-600 text-[11px]">
                                <span>Techo</span>
                                <input type="color" value={storeForm.roofColor} onChange={(e) => setStoreForm((f) => ({ ...f, roofColor: e.target.value }))} />
                              </label>
                            </div>
                            <select
                              value={storeForm.linkedScreen}
                              onChange={(e) => setStoreForm((f) => ({ ...f, linkedScreen: e.target.value as AppScreen }))}
                              className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            >
                              {(Object.keys(APP_MODULE_LABELS) as AppScreen[])
                                .filter((s) => s !== 'splash' && s !== 'auth')
                                .map((s) => (
                                  <option key={s} value={s}>
                                    Vincular a: {APP_MODULE_LABELS[s]}
                                  </option>
                                ))}
                            </select>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={storeForm.lat}
                                onChange={(e) => setStoreForm((f) => ({ ...f, lat: e.target.value }))}
                                placeholder="Latitud GPS"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-[11px]"
                              />
                              <input
                                type="text"
                                value={storeForm.lng}
                                onChange={(e) => setStoreForm((f) => ({ ...f, lng: e.target.value }))}
                                placeholder="Longitud GPS"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-[11px]"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={handleUseCurrentGps}
                                className="min-h-[32px] rounded-lg bg-sky-600 text-white font-bold text-[11px] cursor-pointer"
                              >
                                {gpsLocating ? 'Leyendo GPS...' : 'Usar mi GPS actual'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const px = Number(playerPosRef.current.x.toFixed(1));
                                  const pz = Number(playerPosRef.current.z.toFixed(1));
                                  const g = worldToLatLng(px, pz, townConfig.centerLat, townConfig.centerLng);
                                  setStoreForm((f) => ({
                                    ...f,
                                    x: String(px),
                                    z: String(pz),
                                    lat: String(g.lat),
                                    lng: String(g.lng),
                                  }));
                                }}
                                className="min-h-[32px] rounded-lg bg-slate-700 text-white font-bold text-[11px] cursor-pointer"
                              >
                                Mover a mi avatar
                              </button>
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSaveStoreEdit(store.id)}
                                className="flex-1 min-h-[36px] rounded-xl bg-[#16b84e] text-white font-extrabold cursor-pointer"
                              >
                                Guardar cambios
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStoreId(null)}
                                className="px-3 min-h-[36px] rounded-xl bg-slate-300 dark:bg-slate-700 text-slate-900 dark:text-white font-bold cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {veh && (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-300">
                    Tipo: <b>{VEHICLE_LABELS[veh.kind]}</b> · Velocidad máx.: <b>{veh.maxSpeed} km/u</b>.
                    {veh.kind !== 'bicicleta' ? ' Respeta las calles del pueblo (solo asfalto).' : ' Ideal para ciclorrutas y el parque.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      mountVehicleByIdRef.current?.(veh.id);
                      setSelectedObj(null);
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold cursor-pointer"
                  >
                    Subir y conducir
                  </button>
                </div>
              )}

              {dog && (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-300">
                    {petCare.adoptedDogId === dog.id
                      ? `¡${dog.name} es tu perro fiel! Puedes alimentarlo, bañarlo, cuidarlo, hacerlo descansar o dormir.`
                      : 'Solo puedes adoptar 1 perro a la vez para darle todo tu cariño y cuidado.'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playBarkSfx(mutedRef.current);
                        notifySuccess(`¡${dog.name} ladra!`, 'Guau, guau 🐶');
                      }}
                      className="min-h-[40px] rounded-xl bg-amber-500 text-slate-950 font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Hacer ladrar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ok = adoptDogByIdRef.current?.(dog.id);
                        if (ok) setSelectedObj(null);
                      }}
                      className="min-h-[40px] rounded-xl bg-[#16b84e] text-white font-extrabold cursor-pointer"
                    >
                      {petCare.adoptedDogId === dog.id ? 'Cuidar mascota' : 'Adoptar perro'}
                    </button>
                  </div>
                </div>
              )}

              {cat && (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-300">
                    Gato tranquilo de La Cruz. ¡Acarícialo para hacerlo ronronear y sumar alegría!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      playPurrSfx(mutedRef.current);
                      addMoney(2000, `Alegría por acariciar a ${cat.name}`, 'mission');
                      notifySuccess(`¡${cat.name} ronronea feliz! (+$2.000)`, 'Miau 🐱');
                      setSelectedObj(null);
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-sky-600 text-white font-extrabold cursor-pointer"
                  >
                    Acariciar gatito
                  </button>
                </div>
              )}

              {lot && (
                <div className="space-y-3 text-xs">
                  {lot.ownerId && lot.builtName ? (
                    <p className="text-slate-600 dark:text-slate-300">
                      Este lote ya tiene construido <b>{lot.builtName}</b> ({lot.builtCategory || 'Comercio local'}) en la zona verde expandida de La Cruz.
                    </p>
                  ) : (
                    <>
                      <p className="text-slate-600 dark:text-slate-300">
                        Parcela en venta ({lot.w}m × {lot.d}m) en la zona verde expandida. Precio: <b>{formatMoney(lot.price)}</b>. ¡Construye tu propio local 3D!
                      </p>
                      <input
                        type="text"
                        maxLength={28}
                        value={lotBuildName}
                        onChange={(e) => setLotBuildName(e.target.value)}
                        placeholder="Nombre de tu local (ej. Café Mirador)"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <select
                        value={lotBuildCategory}
                        onChange={(e) => setLotBuildCategory(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        <option>Tienda local</option>
                        <option>Cafetería / Panadería</option>
                        <option>Restaurante</option>
                        <option>Barbería / Moda</option>
                        <option>Taller / Tecnología</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleBuyAndBuildLot(lot)}
                        className="w-full min-h-[42px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold cursor-pointer"
                      >
                        Comprar y construir ({formatMoney(lot.price)})
                      </button>
                    </>
                  )}
                </div>
              )}

              {bandit && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Bandido arcade del reto #3. Acércate y usa tu <b>Palo (F)</b> para derrotarlo y recoger los billetes que suelta.
                </p>
              )}
              {keyItem && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Llave dorada del reto #1. Acércate caminando o volando para recogerla (+$25.000).
                </p>
              )}
              {cashItem && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Fajo de <b>{formatMoney(cashItem.amount)}</b>. Acércate (o vuela si está en un techo) para recogerlo.
                </p>
              )}
              {foodItem && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Bolsa de alimento para cuidar y alimentar a tu perro adoptado.
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Single Adopted Dog Care Modal */}
      {showPetModal && petCare.adoptedDogId && (
        <div className="fixed inset-0 z-[110] bg-black/70 flex items-center justify-center p-4" onClick={() => setShowPetModal(false)}>
          <div
            className="w-full max-w-md rounded-3xl bg-slate-900 border-2 border-amber-400 p-5 text-white space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base flex items-center gap-2 text-amber-300">
                <Heart className="w-5 h-5" />
                <span>Cuidar a {petCare.adoptedDogName}</span>
              </h3>
              <button type="button" onClick={() => setShowPetModal(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { label: 'Hambre / Comida', val: petCare.hunger, color: 'bg-emerald-500' },
                { label: 'Higiene / Baño', val: petCare.hygiene, color: 'bg-sky-400' },
                { label: 'Energía / Descanso', val: petCare.energy, color: 'bg-amber-400' },
                { label: 'Cariño / Cuidado', val: petCare.affection, color: 'bg-pink-500' },
              ].map((stat) => (
                <div key={stat.label} className="space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{stat.label}</span>
                    <span>{Math.round(stat.val)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full ${stat.color} transition-all`} style={{ width: `${Math.min(100, Math.max(0, stat.val))}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-300">
              Estado: <b>{petCare.sleeping ? 'Durmiendo tranquilo 💤' : 'Despierto y siguiéndote 🐶'}</b> · Alimento disponible: <b>{wallet.foodCount} bolsa(s)</b>.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-extrabold">
              <button type="button" onClick={() => handlePetAction('alimentar')} className="min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 cursor-pointer">
                Alimentar
              </button>
              <button type="button" onClick={() => handlePetAction('banar')} className="min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 inline-flex items-center justify-center gap-1 cursor-pointer">
                <Droplets className="w-3.5 h-3.5" />
                <span>Bañar</span>
              </button>
              <button type="button" onClick={() => handlePetAction('cuidar')} className="min-h-[38px] rounded-xl bg-pink-600 hover:bg-pink-500 cursor-pointer">
                Cuidar
              </button>
              <button type="button" onClick={() => handlePetAction('descansar')} className="min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-500 cursor-pointer">
                Descansar
              </button>
              <button type="button" onClick={() => handlePetAction('dormir')} className="min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-500 cursor-pointer">
                {petCare.sleeping ? 'Despertar' : 'Dormir'}
              </button>
              <button type="button" onClick={() => handlePetAction('ladrar')} className="min-h-[38px] rounded-xl bg-[#ffd62e] text-slate-950 hover:bg-amber-300 inline-flex items-center justify-center gap-1 cursor-pointer">
                <Volume2 className="w-3.5 h-3.5" />
                <span>Ladrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Store Interior Visit Modal */}
      {activeStore && (
        <div className="fixed inset-0 z-[105] bg-black/65 flex items-center justify-center p-4" onClick={() => setActiveStore(null)}>
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e] p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#16b84e] flex items-center justify-center">
                  <Store className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-[10px] font-black uppercase text-[#16b84e]">
                    {activeStore.isRealRegistered ? 'Tienda registrada en Vértice Vivo' : activeStore.category}
                  </p>
                  <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                    {activeStore.name}
                  </h3>
                </div>
              </div>
              <button type="button" onClick={() => setActiveStore(null)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Estás dentro de <b>{activeStore.name}</b> ({activeStore.category}) en <b>{activeStore.address}</b>.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveStore(null);
                  setEconomyTab('ropa');
                }}
                className="min-h-[38px] rounded-xl bg-pink-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Comprar ropa
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveStore(null);
                  setEconomyTab('actividades');
                }}
                className="min-h-[38px] rounded-xl bg-sky-600 text-white text-xs font-extrabold cursor-pointer"
              >
                Actividades
              </button>
            </div>
            {activeStore.phone && (
              <a
                href={`https://wa.me/57${activeStore.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                  `Hola ${activeStore.name}, te visité en The Cross Matrix de Vértice Vivo.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[40px] rounded-xl bg-[#16b84e] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <span>Escribir por WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setActiveStore(null)}
              className="w-full min-h-[40px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Salir a The Cross Matrix
            </button>
          </div>
        </div>
      )}

      {/* Real Google Satellite / Earth Modal */}
      {showSatelliteModal && (
        <div className="fixed inset-0 z-[105] bg-black/75 flex items-center justify-center p-4" onClick={() => setShowSatelliteModal(false)}>
          <div
            className="w-full max-w-2xl rounded-3xl bg-white dark:bg-[#161f27] border border-sky-400 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Globe2 className="w-5 h-5 text-sky-600" />
                <span>Vista Satelital Real · {townConfig.townLabel}</span>
              </h3>
              <button type="button" onClick={() => setShowSatelliteModal(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <LaCruzGoogleMap
              items={townConfig.stores.map((s) => {
                const coords =
                  typeof s.lat === 'number' && typeof s.lng === 'number'
                    ? { lat: s.lat, lng: s.lng }
                    : worldToLatLng(s.x, s.z, townConfig.centerLat, townConfig.centerLng);
                return {
                  id: s.id,
                  kind: 'store',
                  title: s.name,
                  subtitle: s.district ? `${s.district} · ${s.category}` : s.category,
                  lat: coords.lat,
                  lng: coords.lng,
                  zone: s.zone,
                };
              })}
              defaultMapType="satellite"
              heightClass="h-[340px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                Tu GPS actual: {(() => {
                  const pGps = worldToLatLng(playerPosRef.current.x, playerPosRef.current.z, townConfig.centerLat, townConfig.centerLng);
                  return `${pGps.lat}, ${pGps.lng}`;
                })()} · {townConfig.stores.length} ubicaciones
              </span>
              <a
                href={(() => {
                  const pGps = worldToLatLng(playerPosRef.current.x, playerPosRef.current.z, townConfig.centerLat, townConfig.centerLng);
                  return buildGoogleEarthUrl(pGps.lat, pGps.lng);
                })()}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-bold inline-flex items-center gap-1"
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span>Abrir mi punto en Google Earth</span>
              </a>
            </div>
          </div>
        </div>
      )}
      {/* All Vértice Vivo App Cubículos Directory Modal */}
      {showModulesModal && (
        <div className="fixed inset-0 z-[108] bg-black/75 flex items-center justify-center p-4" onClick={() => setShowModulesModal(false)}>
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border-2 border-indigo-400/70 p-5 text-white shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base flex items-center gap-2 text-[#ffd62e]">
                  <LayoutGrid className="w-5 h-5" />
                  <span>Cubículos Vértice Vivo · Todo el Ecosistema</span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  Teletranspórtate frente a cualquier módulo en 3D o ábrelo directamente con todas sus funciones heredadas.
                </p>
              </div>
              <button type="button" onClick={() => setShowModulesModal(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {groupedCubicles.map(([district, items]) => (
                <div key={district} className="space-y-2">
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-300 border-b border-white/10 pb-1">
                    {district} ({items.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {items.map((st) => (
                      <div
                        key={st.id}
                        className="rounded-2xl bg-slate-800/90 border border-slate-700 p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                              style={{ backgroundColor: st.roofColor }}
                            />
                            <p className="text-xs font-extrabold text-white truncate">{st.name}</p>
                          </div>
                          <p className="text-[10.5px] text-slate-300 line-clamp-2 mt-0.5">{st.category}</p>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              teleportPlayerRef.current?.(st.x, st.z + st.d / 2 + 4.5, 0);
                              setShowModulesModal(false);
                              notifyInfo(`Llegaste a ${st.name}`, 'Toca el cubículo o pulsa Usar (E) para interactuar.');
                            }}
                            className="flex-1 min-h-[30px] rounded-lg bg-slate-700 hover:bg-slate-600 text-[10.5px] font-bold cursor-pointer"
                          >
                            Ir en 3D
                          </button>
                          {st.linkedScreen && onNavigate && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowModulesModal(false);
                                onExitFullscreen?.();
                                onNavigate(st.linkedScreen!);
                              }}
                              className="flex-1 min-h-[30px] rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-[10.5px] font-extrabold cursor-pointer"
                            >
                              Abrir
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Exclusive Gestor Total 3D Management Console */}
      {isGestorTotal && showGestorModal && (
        <div className="fixed inset-0 z-[109] bg-black/78 flex items-center justify-center p-4" onClick={() => setShowGestorModal(false)}>
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border-2 border-[#ffd62e] p-5 text-white shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base flex items-center gap-2 text-[#ffd62e]">
                  <Settings2 className="w-5 h-5" />
                  <span>Panel Gestor Total · Control 3D & GPS</span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  Crea, edita, renombra, reubica con GPS / Google Earth o elimina tiendas y cubículos de The Cross Matrix.
                </p>
              </div>
              <button type="button" onClick={() => setShowGestorModal(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setGestorTab('manage')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${gestorTab === 'manage' ? 'bg-[#ffd62e] text-slate-950' : 'bg-slate-800 text-slate-200'}`}
              >
                Activas ({townConfig.stores.length})
              </button>
              <button
                type="button"
                onClick={openCreateStoreForm}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${gestorTab === 'create' ? 'bg-[#16b84e] text-white' : 'bg-slate-800 text-slate-200'}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva tienda / cubículo</span>
              </button>
              <button
                type="button"
                onClick={() => setGestorTab('deleted')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${gestorTab === 'deleted' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200'}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Eliminadas ({storeEdits.deletedIds.length})</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-2">
              {gestorTab === 'manage' && (
                <>
                  <input
                    type="text"
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                    placeholder="Buscar tienda, cubículo o distrito..."
                    className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white"
                  />
                  {townConfig.stores
                    .filter((s) =>
                      `${s.name} ${s.category} ${s.district || ''}`.toLowerCase().includes(storeSearch.toLowerCase())
                    )
                    .map((s) => {
                      const gps =
                        typeof s.lat === 'number' && typeof s.lng === 'number'
                          ? { lat: s.lat, lng: s.lng }
                          : worldToLatLng(s.x, s.z, townConfig.centerLat, townConfig.centerLng);
                      return (
                        <div key={s.id} className="rounded-2xl bg-slate-800/90 border border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-extrabold text-white truncate">{s.name}</p>
                            <p className="text-[10.5px] text-slate-300">
                              {s.category}{s.district ? ` · ${s.district}` : ''} · GPS {gps.lat}, {gps.lng}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                teleportPlayerRef.current?.(s.x, s.z + s.d / 2 + 4.5, 0);
                                setShowGestorModal(false);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-[10.5px] font-bold cursor-pointer"
                            >
                              Ir
                            </button>
                            <a
                              href={buildGoogleEarthUrl(gps.lat, gps.lng)}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-[10.5px] font-bold inline-flex items-center gap-1"
                            >
                              <Globe2 className="w-3 h-3" />
                              <span>Earth</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                openEditStoreForm(s);
                                setShowGestorModal(false);
                                setSelectedObj({ type: 'store', id: s.id });
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#ffd62e] text-slate-950 text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStore(s.id, s.name)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </>
              )}

              {gestorTab === 'create' && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Nombre</label>
                      <input
                        type="text"
                        value={storeForm.name}
                        onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Ej. Droguería Central"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Categoría</label>
                      <input
                        type="text"
                        value={storeForm.category}
                        onChange={(e) => setStoreForm((f) => ({ ...f, category: e.target.value }))}
                        placeholder="Ej. Comercio / Servicio"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Dirección</label>
                      <input
                        type="text"
                        value={storeForm.address}
                        onChange={(e) => setStoreForm((f) => ({ ...f, address: e.target.value }))}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Teléfono / WhatsApp</label>
                      <input
                        type="text"
                        value={storeForm.phone}
                        onChange={(e) => setStoreForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="300..."
                        className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Módulo de la App vinculado</label>
                    <select
                      value={storeForm.linkedScreen}
                      onChange={(e) => setStoreForm((f) => ({ ...f, linkedScreen: e.target.value as AppScreen }))}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white"
                    >
                      {(Object.keys(APP_MODULE_LABELS) as AppScreen[])
                        .filter((s) => s !== 'splash' && s !== 'auth')
                        .map((s) => (
                          <option key={s} value={s}>
                            {APP_MODULE_LABELS[s]}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Latitud GPS</label>
                      <input
                        type="text"
                        value={storeForm.lat}
                        onChange={(e) => setStoreForm((f) => ({ ...f, lat: e.target.value }))}
                        className="w-full min-h-[36px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Longitud GPS</label>
                      <input
                        type="text"
                        value={storeForm.lng}
                        onChange={(e) => setStoreForm((f) => ({ ...f, lng: e.target.value }))}
                        className="w-full min-h-[36px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentGps}
                      className="flex-1 min-h-[36px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
                    >
                      {gpsLocating ? 'Obteniendo GPS...' : 'Usar mi GPS actual'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const px = Number(playerPosRef.current.x.toFixed(1));
                        const pz = Number(playerPosRef.current.z.toFixed(1));
                        const g = worldToLatLng(px, pz, townConfig.centerLat, townConfig.centerLng);
                        setStoreForm((f) => ({ ...f, x: String(px), z: String(pz), lat: String(g.lat), lng: String(g.lng) }));
                      }}
                      className="flex-1 min-h-[36px] rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold cursor-pointer"
                    >
                      Colocar donde está mi avatar
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between rounded-xl bg-slate-800 px-3 py-2">
                      <span>Color pared</span>
                      <input type="color" value={storeForm.wallColor} onChange={(e) => setStoreForm((f) => ({ ...f, wallColor: e.target.value }))} />
                    </label>
                    <label className="flex items-center justify-between rounded-xl bg-slate-800 px-3 py-2">
                      <span>Color techo</span>
                      <input type="color" value={storeForm.roofColor} onChange={(e) => setStoreForm((f) => ({ ...f, roofColor: e.target.value }))} />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateCustomStore}
                    className="w-full min-h-[42px] rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-sm cursor-pointer"
                  >
                    Crear en The Cross Matrix y vincular GPS
                  </button>
                </div>
              )}

              {gestorTab === 'deleted' && (
                <div className="space-y-2 text-xs">
                  {storeEdits.deletedIds.length === 0 ? (
                    <p className="text-slate-400 text-center py-6">No hay tiendas eliminadas actualmente.</p>
                  ) : (
                    storeEdits.deletedIds.map((id) => (
                      <div key={id} className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex items-center justify-between">
                        <span className="font-mono text-slate-200">{id}</span>
                        <button
                          type="button"
                          onClick={() => handleRestoreStore(id)}
                          className="px-3 py-1.5 rounded-lg bg-[#16b84e] text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Direct In-World Player Voice Call Widget */}
      {callingContact && (
        <SmartphoneCallBar
          channelKey={`cm_${townConfig.townKey}_${[playerId, callingContact.id].sort().join('_')}`}
          currentUserId={playerId}
          currentUserName={avatar.displayName || defaultName}
          showPreGamePrompt={false}
          directTargetName={callingContact.name}
          onCloseDirect={() => setCallingContact(null)}
        />
      )}
    </div>
  );
};
