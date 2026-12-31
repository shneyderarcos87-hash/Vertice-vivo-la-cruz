import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Bluetooth, Mic, MicOff, Phone, PhoneCall, PhoneOff, Wifi, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { notifyInfo, notifySuccess } from '../lib/appNotice';

interface VoicePeer {
  id: string;
  name: string;
  muted?: boolean;
  joinedAt: number;
}

interface SmartphoneCallBarProps {
  channelKey: string;
  currentUserId: string;
  currentUserName: string;
  /** When true (before a game starts), shows compact banner with activate button. Once false, disappears cleanly. */
  showPreGamePrompt?: boolean;
  /** Callback invoked after user activates smartphones (e.g., to launch straight into the game). */
  onActivated?: () => void;
  /** Optional direct call target (when tapping a player inside The Cross Matrix). */
  directTargetName?: string | null;
  onCloseDirect?: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export const SmartphoneCallBar: React.FC<SmartphoneCallBarProps> = ({
  channelKey,
  currentUserId,
  currentUserName,
  showPreGamePrompt = true,
  onActivated,
  directTargetName = null,
  onCloseDirect,
}) => {
  const [callActive, setCallActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [btStatus, setBtStatus] = useState<'idle' | 'ok' | 'unsupported'>('idle');
  const [peers, setPeers] = useState<VoicePeer[]>([]);
  const [modeLabel, setModeLabel] = useState<'Wi-Fi / Datos' | 'Bluetooth + Wi-Fi'>('Wi-Fi / Datos');

  const channelRef = useRef<RealtimeChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const cleanupMedia = useCallback(() => {
    pcsRef.current.forEach((pc) => {
      try { pc.close(); } catch { /* ignore */ }
    });
    pcsRef.current.clear();
    audioElsRef.current.forEach((el) => {
      try {
        el.pause();
        el.srcObject = null;
      } catch { /* ignore */ }
    });
    audioElsRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (channelRef.current) {
      channelRef.current
        .send({ type: 'broadcast', event: 'vc:leave', payload: { id: currentUserId } })
        .catch(() => {});
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    setPeers([]);
    setCallActive(false);
    setConnecting(false);
  }, [currentUserId]);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const ensurePeerConnection = useCallback(
    (peerId: string, peerName: string, createOffer: boolean) => {
      if (pcsRef.current.has(peerId)) return pcsRef.current.get(peerId)!;
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcsRef.current.set(peerId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && channelRef.current) {
          channelRef.current
            .send({
              type: 'broadcast',
              event: 'vc:ice',
              payload: { from: currentUserId, to: peerId, candidate: ev.candidate },
            })
            .catch(() => {});
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0];
        if (!stream) return;
        let el = audioElsRef.current.get(peerId);
        if (!el) {
          el = new Audio();
          el.autoplay = true;
          audioElsRef.current.set(peerId, el);
        }
        el.srcObject = stream;
        el.play().catch(() => {});
      };

      setPeers((prev) =>
        prev.some((p) => p.id === peerId)
          ? prev
          : [...prev, { id: peerId, name: peerName, joinedAt: Date.now() }]
      );

      if (createOffer) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            channelRef.current
              ?.send({
                type: 'broadcast',
                event: 'vc:offer',
                payload: { from: currentUserId, fromName: currentUserName, to: peerId, sdp: offer },
              })
              .catch(() => {});
          })
          .catch(() => {});
      }

      return pc;
    },
    [currentUserId, currentUserName]
  );

  const handleActivateSmartphones = async (tryBluetooth: boolean) => {
    if (callActive || connecting) return;
    setConnecting(true);

    if (tryBluetooth) {
      const nav = navigator as Navigator & {
        bluetooth?: { requestDevice: (opts: { acceptAllDevices: boolean }) => Promise<unknown> };
      };
      if (nav.bluetooth?.requestDevice) {
        try {
          await nav.bluetooth.requestDevice({ acceptAllDevices: true });
          setBtStatus('ok');
          setModeLabel('Bluetooth + Wi-Fi');
        } catch {
          setBtStatus('idle');
        }
      } else {
        setBtStatus('unsupported');
        notifyInfo(
          'Usando llamada Wi-Fi / Datos',
          'Este navegador no permite emparejar Bluetooth directo; activamos voz por red Wi-Fi.'
        );
      }
    } else {
      setModeLabel('Wi-Fi / Datos');
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
    } catch {
      notifyInfo('Micrófono sin permiso', 'Podrás escuchar a los demás en la sala mientras activas tu micrófono.');
    }

    const ch = supabase.channel(`vv:voice:${channelKey}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = ch;

    ch.on('broadcast', { event: 'vc:join' }, ({ payload }) => {
      const p = payload as { id?: string; name?: string };
      if (!p?.id || p.id === currentUserId) return;
      ensurePeerConnection(p.id, p.name || 'Jugador', true);
    })
      .on('broadcast', { event: 'vc:offer' }, async ({ payload }) => {
        const p = payload as { from?: string; fromName?: string; to?: string; sdp?: RTCSessionDescriptionInit };
        if (!p?.from || p.to !== currentUserId || !p.sdp) return;
        const pc = ensurePeerConnection(p.from, p.fromName || 'Jugador', false);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ch.send({
            type: 'broadcast',
            event: 'vc:answer',
            payload: { from: currentUserId, to: p.from, sdp: answer },
          }).catch(() => {});
        } catch {
          /* ignore */
        }
      })
      .on('broadcast', { event: 'vc:answer' }, async ({ payload }) => {
        const p = payload as { from?: string; to?: string; sdp?: RTCSessionDescriptionInit };
        if (!p?.from || p.to !== currentUserId || !p.sdp) return;
        const pc = pcsRef.current.get(p.from);
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
        } catch {
          /* ignore */
        }
      })
      .on('broadcast', { event: 'vc:ice' }, async ({ payload }) => {
        const p = payload as { from?: string; to?: string; candidate?: RTCIceCandidateInit };
        if (!p?.from || p.to !== currentUserId || !p.candidate) return;
        const pc = pcsRef.current.get(p.from);
        if (!pc) return;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(p.candidate));
        } catch {
          /* ignore */
        }
      })
      .on('broadcast', { event: 'vc:leave' }, ({ payload }) => {
        const p = payload as { id?: string };
        if (!p?.id) return;
        const pc = pcsRef.current.get(p.id);
        if (pc) {
          try { pc.close(); } catch { /* ignore */ }
          pcsRef.current.delete(p.id);
        }
        setPeers((prev) => prev.filter((x) => x.id !== p.id));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({
            type: 'broadcast',
            event: 'vc:join',
            payload: { id: currentUserId, name: currentUserName },
          }).catch(() => {});
        }
      });

    setConnecting(false);
    setCallActive(true);
    notifySuccess(
      directTargetName ? `Llamando a ${directTargetName}` : 'Smartphones conectados',
      `Canal de voz activo (${tryBluetooth && btStatus === 'ok' ? 'Bluetooth + Wi-Fi' : 'Wi-Fi / Red Local'}).`
    );
    onActivated?.();
  };

  const toggleMute = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  // Auto-open compact active call badge if calling a direct player inside The Cross Matrix
  if (directTargetName && !showPreGamePrompt) {
    return (
      <div className="fixed bottom-28 right-3 z-[108] w-[min(90vw,280px)] rounded-2xl bg-slate-950/95 border-2 border-[#16b84e] p-3 text-white shadow-2xl space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PhoneCall className="w-4 h-4 text-[#16b84e] shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase text-[#ffd62e]">Llamada virtual</p>
              <p className="text-xs font-extrabold truncate">{directTargetName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanupMedia();
              onCloseDirect?.();
            }}
            className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {!callActive ? (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={connecting}
              onClick={() => handleActivateSmartphones(false)}
              className="min-h-[34px] rounded-xl bg-[#16b84e] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>Wi-Fi</span>
            </button>
            <button
              type="button"
              disabled={connecting}
              onClick={() => handleActivateSmartphones(true)}
              className="min-h-[34px] rounded-xl bg-sky-600 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>Bluetooth</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-300 font-bold">
              Conectado ({peers.length + 1})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  micMuted ? 'bg-amber-600' : 'bg-slate-800'
                }`}
              >
                {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  cleanupMedia();
                  onCloseDirect?.();
                }}
                className="w-8 h-8 rounded-full bg-rose-600 flex items-center justify-center cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // After game starts, hide pre-game button cleanly; only show tiny mute/hangup chip if call is active
  if (!showPreGamePrompt) {
    if (!callActive) return null;
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-950/90 border border-[#16b84e]/70 text-white text-[11px] font-bold">
        <PhoneCall className="w-3.5 h-3.5 text-[#4ade80]" />
        <span>Voz ({peers.length + 1})</span>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
          className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
        >
          {micMuted ? <MicOff className="w-3 h-3 text-amber-300" /> : <Mic className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={cleanupMedia}
          aria-label="Colgar llamada"
          className="w-6 h-6 rounded-lg bg-rose-600 hover:bg-rose-500 flex items-center justify-center cursor-pointer"
        >
          <PhoneOff className="w-3 h-3" />
        </button>
      </div>
    );
  }

  // Pre-Game Smartphone Activation Panel (shown BEFORE starting a game, hides after!)
  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#0d3b20] via-[#0f3443] to-[#0d3b20] border border-[#16b84e]/60 px-3.5 py-2.5 text-white flex flex-wrap items-center justify-between gap-2 shadow-md">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-[#16b84e]/25 border border-[#16b84e]/60 flex items-center justify-center shrink-0">
          <Phone className="w-4 h-4 text-[#ffd62e]" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-extrabold leading-tight truncate">
            {callActive ? `Smartphones activos · ${modeLabel}` : 'Activar Smartphones para hablar antes de jugar'}
          </p>
          <p className="text-[11px] text-emerald-100/85 leading-tight">
            {callActive
              ? `${peers.length + 1} en llamada de voz · se oculta al iniciar`
              : 'Conecta por Wi-Fi o Bluetooth para conversar en vivo dentro del juego'}
          </p>
        </div>
      </div>

      {!callActive ? (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={connecting}
            onClick={() => handleActivateSmartphones(false)}
            className="min-h-[34px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{connecting ? 'Conectando...' : 'Llamada Wi-Fi'}</span>
          </button>
          <button
            type="button"
            disabled={connecting}
            onClick={() => handleActivateSmartphones(true)}
            className="min-h-[34px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <Bluetooth className="w-3.5 h-3.5" />
            <span>Bluetooth</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
              micMuted ? 'bg-amber-600 text-white' : 'bg-white/15 text-white'
            }`}
          >
            {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{micMuted ? 'Silenciado' : 'Hablar'}</span>
          </button>
          <button
            type="button"
            onClick={cleanupMedia}
            className="min-h-[34px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>Colgar</span>
          </button>
        </div>
      )}
    </div>
  );
};
