import React, { useCallback, useState } from 'react';
import { Crown, RotateCcw, Sparkles, Star, Trophy, AlertTriangle } from 'lucide-react';
import { ASSETS } from '../../constants/assets';
import { RetroGamepad } from './RetroGamepad';
import { showAppPopup } from '../../lib/appNotice';

function playCardSfx(freq = 520, dur = 0.06, type: OscillatorType = 'triangle') {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.45), ctx.currentTime + dur);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // ignore audio restrictions
  }
}

interface Card {
  suit: '♠' | '♥' | '♦' | '♣';
  rank: string;
  value: number;
}

function buildDeck(): Card[] {
  const suits: Card['suit'][] = ['♠', '♥', '♦', '♣'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      const value = rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank);
      deck.push({ suit, rank, value });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handTotal(cards: Card[]): number {
  let total = cards.reduce((sum, c) => sum + c.value, 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

interface BlackjackGameProps {
  playerName?: string;
  playerAvatar?: string | null;
  onMatchFinish: (result: 'win' | 'loss' | 'draw', chips: number) => void;
}

export const BlackjackGame: React.FC<BlackjackGameProps> = ({
  playerName = 'Jugador',
  playerAvatar = null,
  onMatchFinish,
}) => {
  const [deck, setDeck] = useState<Card[]>([]);
  const [hands, setHands] = useState<Card[][]>([]);
  const [handBets, setHandBets] = useState<number[]>([]);
  const [activeHandIdx, setActiveHandIdx] = useState<number>(0);
  const [handStatuses, setHandStatuses] = useState<('play' | 'stand' | 'bust')[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [chips, setChips] = useState<number>(500);
  const [bet, setBet] = useState<number>(50);
  const [phase, setPhase] = useState<'bet' | 'play' | 'done'>('bet');
  const [isPaused, setIsPaused] = useState(false);
  const [outcome, setOutcome] = useState<'win' | 'loss' | 'draw' | null>(null);
  const [outcomeDelta, setOutcomeDelta] = useState<number>(0);
  const [showOverlay, setShowOverlay] = useState(false);
  const [showBrokeModal, setShowBrokeModal] = useState(false);
  const [declinedRestart, setDeclinedRestart] = useState(false);
  const [message, setMessage] = useState<string>('Elige tu apuesta y pide cartas para acercarte a 21.');

  const totalStaked = handBets.reduce((sum, v) => sum + v, 0);
  const isInitialPair =
    phase === 'play' &&
    hands.length === 1 &&
    hands[0].length === 2 &&
    hands[0][0].rank === hands[0][1].rank;

  const canDoubleHand = (hIdx: number) =>
    phase === 'play' &&
    handStatuses[hIdx] === 'play' &&
    (hands[hIdx]?.length || 0) === 2 &&
    chips >= totalStaked + (handBets[hIdx] || bet);

  const settleAllHands = (finalHands: Card[][], finalBets: number[], startDealer: Card[], curDeck: Card[]) => {
    const copyDeck = [...curDeck];
    const dHand = [...startDealer];
    const anyAlive = finalHands.some((h) => handTotal(h) <= 21);
    while (anyAlive && handTotal(dHand) < 17 && copyDeck.length > 0) {
      dHand.push(copyDeck.pop()!);
    }
    setDeck(copyDeck);
    setDealerHand(dHand);

    const dTotal = handTotal(dHand);
    let delta = 0;
    const summaryParts: string[] = [];
    finalHands.forEach((h, idx) => {
      const pTotal = handTotal(h);
      const stake = finalBets[idx] || bet;
      const label = finalHands.length > 1 ? `Mano ${idx + 1} (${pTotal})` : `Tú ${pTotal}`;
      if (pTotal > 21) {
        delta -= stake;
        summaryParts.push(`${label}: pasaste`);
      } else if (dTotal > 21 || pTotal > dTotal) {
        delta += stake;
        summaryParts.push(`${label}: gana`);
      } else if (pTotal < dTotal) {
        delta -= stake;
        summaryParts.push(`${label}: pierde`);
      } else {
        summaryParts.push(`${label}: empate`);
      }
    });

    const nextChips = Math.max(0, chips + delta);
    setChips(nextChips);
    setOutcomeDelta(delta);
    setPhase('done');
    setShowOverlay(true);

    if (delta > 0) {
      setOutcome('win');
      setMessage(`¡GANASTE +${delta} fichas! ${summaryParts.join(' · ')} vs Casa ${dTotal}.`);
      showAppPopup({
        tone: 'victory',
        badge: 'Blackjack 21',
        title: `¡GANASTE +${delta} fichas!`,
        body: `${summaryParts.join(' · ')} vs Casa ${dTotal}.`,
      });
      onMatchFinish('win', nextChips);
    } else if (delta < 0) {
      setOutcome('loss');
      setMessage(`PERDISTE ${delta} fichas. ${summaryParts.join(' · ')} vs Casa ${dTotal}.`);
      onMatchFinish('loss', nextChips);
      if (nextChips <= 0) {
        setShowBrokeModal(true);
        showAppPopup({
          tone: 'defeat',
          badge: 'Sin fichas',
          title: '¡Te quedaste sin fichas!',
          body: 'Recarga el bono para volver a jugar Blackjack.',
        });
      } else {
        showAppPopup({
          tone: 'defeat',
          badge: 'Blackjack 21',
          title: `¡PERDISTE ${delta} fichas!`,
          body: `${summaryParts.join(' · ')} vs Casa ${dTotal}.`,
        });
      }
    } else {
      setOutcome('draw');
      setMessage(`Empate (${summaryParts.join(' · ')} vs Casa ${dTotal}). Recuperas tu apuesta.`);
      showAppPopup({
        tone: 'info',
        badge: 'Blackjack 21',
        title: '¡EMPATE!',
        body: `${summaryParts.join(' · ')} vs Casa ${dTotal}. Recuperas tu apuesta.`,
      });
      onMatchFinish('draw', nextChips);
    }
  };

  const getSingleHandOutcome = (hand: Card[]): 'win' | 'loss' | 'draw' | null => {
    if (phase !== 'done' || dealerHand.length === 0) return null;
    const pTotal = handTotal(hand);
    const dTotal = handTotal(dealerHand);
    if (pTotal > 21) return 'loss';
    if (dTotal > 21 || pTotal > dTotal) return 'win';
    if (pTotal < dTotal) return 'loss';
    return 'draw';
  };

  const dealNewHand = () => {
    if (chips <= 0) {
      setShowBrokeModal(true);
      return;
    }
    const stake = Math.min(bet, chips);
    const fresh = buildDeck();
    const p = [fresh.pop()!, fresh.pop()!];
    const d = [fresh.pop()!, fresh.pop()!];
    setDeck(fresh);
    setHands([p]);
    setHandBets([stake]);
    setActiveHandIdx(0);
    setHandStatuses(['play']);
    setDealerHand(d);
    setOutcome(null);
    setOutcomeDelta(0);
    setShowOverlay(false);
    setDeclinedRestart(false);

    const pTotal = handTotal(p);
    if (pTotal === 21) {
      const bonus = Math.round(stake * 1.5);
      const nextChips = chips + bonus;
      setChips(nextChips);
      setOutcome('win');
      setOutcomeDelta(bonus);
      setPhase('done');
      setShowOverlay(true);
      setMessage(`¡BLACKJACK! Ganaste +${bonus} fichas (3 a 2).`);
      onMatchFinish('win', nextChips);
    } else if (p[0].rank === p[1].rank) {
      setPhase('play');
      setMessage(`¡Par de ${p[0].rank}! Separa las cartas para jugar 2 manos independientes.`);
    } else {
      setPhase('play');
      setMessage('¿Pides carta, doblas apuesta o te plantas?');
    }
  };

  const advanceHandOrSettle = (
    nextHands: Card[][],
    nextBets: number[],
    nextStatuses: ('play' | 'stand' | 'bust')[],
    curDeck: Card[]
  ) => {
    const nextOpenIdx = nextStatuses.findIndex((st) => st === 'play');
    if (nextOpenIdx !== -1) {
      setActiveHandIdx(nextOpenIdx);
      setMessage(`Puedes seguir jugando Mano ${nextOpenIdx + 1} (${handTotal(nextHands[nextOpenIdx])}).`);
    } else {
      settleAllHands(nextHands, nextBets, dealerHand, curDeck);
    }
  };

  const handleHit = (targetIdx: number = activeHandIdx) => {
    if (phase !== 'play' || handStatuses[targetIdx] !== 'play') return;
    const copyDeck = [...deck];
    const card = copyDeck.pop();
    if (!card) return;
    const nextHands = hands.map((h, i) => (i === targetIdx ? [...h, card] : h));
    const total = handTotal(nextHands[targetIdx]);
    setDeck(copyDeck);
    setHands(nextHands);
    setActiveHandIdx(targetIdx);

    if (total > 21) {
      const nextStatuses = [...handStatuses];
      nextStatuses[targetIdx] = 'bust';
      setHandStatuses(nextStatuses);
      advanceHandOrSettle(nextHands, handBets, nextStatuses, copyDeck);
    }
  };

  const handleStand = (targetIdx: number = activeHandIdx) => {
    if (phase !== 'play' || handStatuses[targetIdx] !== 'play') return;
    const nextStatuses = [...handStatuses];
    nextStatuses[targetIdx] = 'stand';
    setHandStatuses(nextStatuses);
    advanceHandOrSettle(hands, handBets, nextStatuses, deck);
  };

  const handleDoubleDown = (targetIdx: number = activeHandIdx) => {
    if (!canDoubleHand(targetIdx)) return;
    const copyDeck = [...deck];
    const card = copyDeck.pop();
    if (!card) return;
    const nextBets = handBets.map((b, i) => (i === targetIdx ? b * 2 : b));
    const nextHands = hands.map((h, i) => (i === targetIdx ? [...h, card] : h));
    const total = handTotal(nextHands[targetIdx]);
    const nextStatuses = [...handStatuses];
    nextStatuses[targetIdx] = total > 21 ? 'bust' : 'stand';
    setDeck(copyDeck);
    setHandBets(nextBets);
    setHands(nextHands);
    setHandStatuses(nextStatuses);
    advanceHandOrSettle(nextHands, nextBets, nextStatuses, copyDeck);
  };

  const handleSplitPair = () => {
    if (!isInitialPair) return;
    const extraStake = handBets[0];
    if (chips < extraStake * 2) return;
    const copyDeck = [...deck];
    const c1 = copyDeck.pop();
    const c2 = copyDeck.pop();
    if (!c1 || !c2) return;
    const h1 = [hands[0][0], c1];
    const h2 = [hands[0][1], c2];
    setDeck(copyDeck);
    setHands([h1, h2]);
    setHandBets([extraStake, extraStake]);
    setHandStatuses(['play', 'play']);
    setActiveHandIdx(0);
    setMessage('¡Pares separados! Cada mano tiene sus propios botones para pedir carta o plantarse.');
  };

  const renderCard = (card: Card, hidden = false) => {
    if (hidden) {
      return (
        <div className="relative overflow-hidden w-13 h-20 sm:w-16 sm:h-24 rounded-xl bg-gradient-to-br from-[#0f291c] via-[#173f2a] to-[#06120c] border-2 border-[#f4d37a] shadow-[0_10px_20px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.28)] flex flex-col items-center justify-center p-1 transition-all duration-500 vv-pop-in">
          <img
            src={ASSETS.APP_LOGO}
            alt="Vértice Vivo"
            className="w-10 h-10 sm:w-12 sm:h-12 object-contain mix-blend-screen opacity-90 drop-shadow-[0_0_6px_rgba(255,214,46,0.5)]"
          />
          <span className="text-[6.5px] font-black uppercase tracking-widest text-[#ffd62e]/85 leading-none">
            Vértice
          </span>
        </div>
      );
    }
    const isRed = card.suit === '♥' || card.suit === '♦';
    return (
      <div
        onMouseEnter={() => playCardSfx(620, 0.03)}
        className={`w-13 h-20 sm:w-16 sm:h-24 rounded-xl bg-gradient-to-b from-white via-slate-50 to-slate-200 border border-slate-300 shadow-[0_10px_18px_rgba(0,0,0,0.52),0_2px_0_#94a3b8] p-1.5 flex flex-col justify-between font-display font-extrabold transition-all duration-300 ease-out hover:-translate-y-1.5 vv-pop-in ${
          isRed ? 'text-[#d9212e]' : 'text-slate-900'
        }`}
      >
        <span className="text-sm leading-none">{card.rank}</span>
        <span className="text-xl sm:text-2xl text-center leading-none drop-shadow-xs">{card.suit}</span>
        <span className="text-xs text-right leading-none rotate-180">{card.rank}</span>
      </div>
    );
  };

  return (
    <div className="rounded-[34px] p-2.5 sm:p-3.5 bg-gradient-to-b from-slate-300 via-slate-600 to-slate-900 border-2 border-white/50 shadow-[0_22px_45px_rgba(0,0,0,0.7),inset_0_2px_2px_rgba(255,255,255,0.45)]">
      {/* Inner Casino Felt Surface */}
      <div className="relative rounded-[26px] overflow-hidden bg-[radial-gradient(ellipse_at_top,#17964d_0%,#0c5c2d_52%,#042612_100%)] border-2 border-amber-300/70 p-4 sm:p-6 text-white space-y-5 shadow-[inset_0_0_60px_rgba(0,0,0,0.65)]">
        {/* Decorative Casino Felt Arc Legend */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none flex flex-col items-center justify-center absolute inset-x-6 top-[40%] opacity-25"
        >
          <div className="w-full max-w-md border-t-2 border-dashed border-[#ffd62e] rounded-t-full pt-2 text-center">
            <p className="font-display text-[10px] sm:text-xs font-black tracking-[0.22em] text-[#ffd62e] uppercase">
              Blackjack paga 3 a 2 · La casa se planta en 17
            </p>
          </div>
        </div>

        {/* Table Header */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold flex items-center gap-2 drop-shadow">
              <Trophy className="w-5 h-5 text-[#ffd62e]" />
              <span>Mesa Blackjack 21 · Casino La Cruz</span>
            </h3>
            <p className="text-xs text-emerald-100/90 mt-0.5">{message}</p>
          </div>
          <div className="flex items-center gap-2">
            {phase === 'play' && (
              <div className="rounded-2xl bg-black/40 border border-[#ffd62e]/45 px-3 py-1.5 text-right shadow-md">
                <p className="text-[10px] uppercase text-amber-200 font-bold">En mesa</p>
                <p className="font-display text-base sm:text-lg font-extrabold text-white tabular-nums">{totalStaked}</p>
              </div>
            )}
            <div className="rounded-2xl bg-black/40 border border-[#d4af37]/60 px-3.5 py-1.5 text-right shadow-md">
              <p className="text-[10px] uppercase text-emerald-200 font-bold">Tus fichas</p>
              <p className="font-display text-lg sm:text-xl font-extrabold text-[#ffd62e] tabular-nums">{chips}</p>
            </div>
          </div>
        </div>

        {/* Big Dramatic Win / Loss Overlay */}
        {phase === 'done' && outcome && showOverlay && !showBrokeModal && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
            <div
              className={`relative max-w-sm w-full rounded-3xl p-6 text-center border-2 shadow-[0_20px_50px_rgba(0,0,0,0.7)] space-y-3 overflow-hidden ${
                outcome === 'win'
                  ? 'bg-gradient-to-b from-emerald-600 via-emerald-800 to-slate-950 border-[#ffd62e]'
                  : outcome === 'loss'
                    ? 'bg-gradient-to-b from-amber-700 via-amber-900 to-slate-950 border-amber-400'
                    : 'bg-gradient-to-b from-slate-700 to-slate-950 border-slate-300'
              }`}
            >
              {outcome === 'win' && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  {Array.from({ length: 14 }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-4 h-4 text-[#ffd62e] fill-[#ffd62e] absolute animate-ping"
                      style={{
                        left: `${8 + ((i * 19) % 84)}%`,
                        top: `${6 + ((i * 23) % 72)}%`,
                        animationDuration: `${0.9 + (i % 3) * 0.35}s`,
                      }}
                    />
                  ))}
                </div>
              )}

              <div className="relative z-10 flex flex-col items-center gap-1.5">
                {outcome === 'win' ? (
                  <Sparkles className="w-12 h-12 text-[#ffd62e] animate-bounce drop-shadow" />
                ) : outcome === 'loss' ? (
                  <AlertTriangle className="w-12 h-12 text-amber-300 animate-pulse" />
                ) : (
                  <Trophy className="w-11 h-11 text-slate-200" />
                )}

                <p className="font-display text-3xl sm:text-4xl font-black tracking-wide uppercase drop-shadow">
                  {outcome === 'win' ? '¡GANASTE!' : outcome === 'loss' ? 'PERDISTE' : 'EMPATE'}
                </p>

                <p className="text-base sm:text-lg font-extrabold text-[#ffd62e] tabular-nums">
                  {outcomeDelta > 0
                    ? `+${outcomeDelta} fichas ganadas`
                    : outcomeDelta < 0
                      ? `${outcomeDelta} fichas`
                      : 'Recuperaste tu apuesta'}
                </p>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowOverlay(false)}
                    className="min-h-[40px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                  >
                    Ver mesa
                  </button>
                  <button
                    type="button"
                    onClick={dealNewHand}
                    className="min-h-[40px] px-5 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 text-xs font-black cursor-pointer shadow"
                  >
                    Nueva mano
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Broke Modal: ¿Volver a empezar? (Sí / No) */}
        {showBrokeModal && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/78 backdrop-blur-sm p-4">
            <div className="max-w-sm w-full rounded-3xl bg-gradient-to-b from-slate-900 to-black border-2 border-[#ffd62e] p-6 text-center space-y-4 shadow-2xl">
              <AlertTriangle className="w-12 h-12 text-[#ffd62e] mx-auto animate-pulse" />
              <div className="space-y-1">
                <h4 className="font-display text-2xl font-black text-white uppercase">
                  ¡Perdiste todas las fichas!
                </h4>
                <p className="text-sm text-slate-300">¿Deseas volver a empezar con 500 fichas?</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setChips(500);
                    setBet(50);
                    setShowBrokeModal(false);
                    setShowOverlay(false);
                    setDeclinedRestart(false);
                    setHands([]);
                    setDealerHand([]);
                    setPhase('bet');
                    setMessage('¡Volviste a la mesa con 500 fichas! Elige tu apuesta.');
                  }}
                  className="min-h-[44px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-xs cursor-pointer"
                >
                  Sí, empezar (500)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowBrokeModal(false);
                    setShowOverlay(false);
                    setDeclinedRestart(true);
                    setMessage('Te quedaste sin fichas. Pulsa "Recargar 500" cuando quieras volver.');
                  }}
                  className="min-h-[44px] rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs cursor-pointer"
                >
                  No
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dealer Tray Spot */}
        <div className="relative z-10 rounded-2xl bg-black/25 border border-white/15 px-4 py-3 space-y-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-amber-500/25 border border-[#ffd62e]/70 flex items-center justify-center shrink-0">
                <Crown className="w-3.5 h-3.5 text-[#ffd62e]" />
              </div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                Crupier / Casa ({phase === 'play' ? '?' : handTotal(dealerHand)})
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
              Banca
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap justify-center sm:justify-start gap-2 min-h-[82px] sm:min-h-[96px] flex-1">
              {dealerHand.length === 0 ? (
                <div className="w-13 h-20 sm:w-16 sm:h-24 rounded-xl border-2 border-dashed border-white/25 flex items-center justify-center text-[10px] font-bold text-white/40 uppercase">
                  Casa
                </div>
              ) : (
                dealerHand.map((c, idx) => (
                  <React.Fragment key={idx}>{renderCard(c, phase === 'play' && idx === 1)}</React.Fragment>
                ))
              )}
            </div>
            <div
              aria-label="Total de cartas de la casa"
              className="shrink-0 min-w-[64px] sm:min-w-[78px] h-[64px] sm:h-[78px] rounded-2xl bg-black/55 border-2 border-[#d4af37]/80 flex flex-col items-center justify-center shadow-lg"
            >
              <span className="text-[9px] uppercase font-bold tracking-wider text-emerald-200/80">
                Total
              </span>
              <span className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums leading-none">
                {dealerHand.length === 0 ? '-' : phase === 'play' ? `${handTotal([dealerHand[0]])}+` : handTotal(dealerHand)}
              </span>
            </div>
          </div>
        </div>

        {/* Pair Split Prompt */}
        {isInitialPair && (
          <div className="relative z-10 rounded-2xl bg-[#ffd62e]/20 border-2 border-[#ffd62e] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-100 shadow-md">
            <span>
              ¡Par de {hands[0][0].rank} y {hands[0][1].rank}! Separa tus cartas para jugar dos manos independientes.
            </span>
            {chips >= handBets[0] * 2 ? (
              <button
                type="button"
                onClick={handleSplitPair}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-black cursor-pointer shadow"
              >
                Separar par en 2 manos
              </button>
            ) : (
              <span className="text-amber-300">No alcanzan fichas para separar</span>
            )}
          </div>
        )}

        {/* Player Hand Spots — compact player avatar + 3D shadowed cards */}
        <div
          className={`relative z-10 grid gap-3.5 ${
            hands.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {hands.length === 0 ? (
            <div className="rounded-2xl bg-black/20 border-2 border-dashed border-[#ffd62e]/40 p-4 flex flex-col items-center justify-center min-h-[120px] gap-1.5">
              {playerAvatar ? (
                <img
                  src={playerAvatar}
                  alt={playerName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover ring-2 ring-[#ffd62e]"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#16b84e] text-white text-xs font-black flex items-center justify-center ring-2 ring-white/40">
                  {playerName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#ffd62e]">
                {playerName} · Tu puesto en la mesa
              </p>
              <p className="text-[11px] text-emerald-100/75">
                Selecciona tu apuesta abajo y pulsa Repartir cartas
              </p>
            </div>
          ) : (
            hands.map((hand, hIdx) => {
              const status = handStatuses[hIdx] || 'play';
              const isOpen = phase === 'play' && status === 'play';
              const total = handTotal(hand);
              const singleOutcome = getSingleHandOutcome(hand);
              return (
                <div
                  key={hIdx}
                  onClick={() => isOpen && setActiveHandIdx(hIdx)}
                  className={`space-y-3 rounded-2xl p-3.5 border-2 transition-all backdrop-blur-xs shadow-lg ${
                    isOpen && hIdx === activeHandIdx
                      ? 'bg-emerald-950/55 border-[#ffd62e] shadow-[0_0_20px_rgba(239, 51, 64,0.28)]'
                      : singleOutcome === 'win'
                        ? 'bg-emerald-700/35 border-[#ffd62e]'
                        : singleOutcome === 'loss'
                          ? 'bg-amber-900/35 border-amber-400/80'
                          : 'bg-black/25 border-white/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {playerAvatar ? (
                        <img
                          src={playerAvatar}
                          alt={playerName}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded-full object-cover ring-1 ring-[#ffd62e] shrink-0"
                        />
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-[#16b84e] text-white text-[9px] font-black flex items-center justify-center shrink-0">
                          {playerName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#ffd62e]">
                        {hands.length > 1 ? `Mano ${hIdx + 1}` : playerName} ({total})
                      </span>
                      {status === 'bust' && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-600 text-white uppercase">
                          Pasaste
                        </span>
                      )}
                      {status === 'stand' && phase === 'play' && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-400/90 text-slate-950 uppercase">
                          Plantada
                        </span>
                      )}
                      {singleOutcome && (
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                            singleOutcome === 'win'
                              ? 'bg-[#ffd62e] text-slate-950'
                              : singleOutcome === 'loss'
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-200 text-slate-900'
                          }`}
                        >
                          {singleOutcome === 'win'
                            ? 'Ganó'
                            : singleOutcome === 'loss'
                              ? 'Perdió'
                              : 'Empate'}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono font-bold text-emerald-200 bg-black/30 px-2 py-0.5 rounded-lg">
                      Apuesta: {handBets[hIdx] || bet}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2 min-h-[82px] sm:min-h-[96px] flex-1">
                      {hand.map((c, idx) => (
                        <React.Fragment key={idx}>{renderCard(c)}</React.Fragment>
                      ))}
                    </div>
                    <div
                      aria-label={`Total de ${hands.length > 1 ? `Mano ${hIdx + 1}` : playerName}`}
                      className={`shrink-0 min-w-[68px] sm:min-w-[82px] h-[68px] sm:h-[82px] rounded-2xl border-2 flex flex-col items-center justify-center shadow-lg ${
                        total > 21
                          ? 'bg-amber-900/80 border-amber-400 text-amber-100'
                          : total === 21
                            ? 'bg-amber-500/30 border-[#ffd62e] text-[#ffd62e]'
                            : 'bg-black/55 border-[#ffd62e]/85 text-[#ffd62e]'
                      }`}
                    >
                      <span className="text-[9px] uppercase font-bold tracking-wider text-white/85">
                        Puntos
                      </span>
                      <span className="font-display text-3xl sm:text-4xl font-black tabular-nums leading-none">
                        {total}
                      </span>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/15">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleHit(hIdx);
                        }}
                        className="flex-1 min-w-[100px] min-h-[42px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-xs cursor-pointer shadow"
                      >
                        Pedir carta
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStand(hIdx);
                        }}
                        className="flex-1 min-w-[100px] min-h-[42px] px-3 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-extrabold text-xs cursor-pointer shadow"
                      >
                        Plantarme
                      </button>
                      {canDoubleHand(hIdx) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDoubleDown(hIdx);
                          }}
                          className="flex-1 min-w-[100px] min-h-[42px] px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold text-xs cursor-pointer shadow"
                        >
                          Doblar x2
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Betting Rail */}
        {(phase === 'bet' || phase === 'done') && (
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#d4af37]/30">
            {[25, 50, 100, 200].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setBet(v)}
                className={`min-h-[46px] min-w-[68px] px-3.5 rounded-full border-[3px] border-dashed font-black text-xs cursor-pointer tabular-nums shadow-[0_6px_14px_rgba(0,0,0,0.48),inset_0_2px_4px_rgba(255,255,255,0.45)] transition-all duration-150 hover:-translate-y-0.5 active:scale-95 ${
                  bet === v
                    ? 'bg-gradient-to-b from-[#ffe566] to-[#e09d0b] border-white text-slate-950 scale-105 ring-2 ring-[#ffd62e]/70'
                    : v === 25
                      ? 'bg-gradient-to-b from-[#22c55e] to-[#15803d] border-white/80 text-white'
                      : v === 50
                        ? 'bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] border-white/80 text-white'
                        : v === 100
                          ? 'bg-gradient-to-b from-[#334155] to-[#0f172a] border-[#ffd62e]/90 text-[#ffd62e]'
                          : 'bg-gradient-to-b from-[#ef4444] to-[#b91c1c] border-white/80 text-white'
                }`}
              >
                {v}
              </button>
            ))}

            {declinedRestart || chips <= 0 ? (
              <button
                type="button"
                onClick={() => {
                  setChips(500);
                  setDeclinedRestart(false);
                  setShowBrokeModal(false);
                  setPhase('bet');
                  setMessage('¡Recargaste 500 fichas! Suerte en la mesa.');
                }}
                className="min-h-[46px] px-5 py-2 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-black text-sm inline-flex items-center gap-1.5 cursor-pointer ml-auto shadow-lg"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Recargar 500 fichas</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={dealNewHand}
                className="min-h-[46px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer ml-auto shadow-lg border border-emerald-300/40"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{phase === 'done' ? 'Nueva mano' : 'Repartir cartas'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `${chips} FICHAS · AP. ${bet}`}
        onStart={() => {
          if (isPaused) {
            setIsPaused(false);
          } else if (chips <= 0) {
            setChips(500);
            setDeclinedRestart(false);
            setShowBrokeModal(false);
            setPhase('bet');
            setMessage('¡Recargaste 500 fichas! Suerte en la mesa.');
          } else if (phase !== 'play') {
            dealNewHand();
          }
        }}
        onPause={() => setIsPaused((v) => !v)}
        dpadLabels={{ up: 'Mano arriba', down: 'Mano abajo', left: 'Bajar apuesta', right: 'Subir apuesta' }}
        onDirectionPress={(dir) => {
          const bets = [25, 50, 100, 200];
          const idx = Math.max(0, bets.indexOf(bet));
          if (dir === 'left') setBet(bets[Math.max(0, idx - 1)]);
          if (dir === 'right') setBet(bets[Math.min(bets.length - 1, idx + 1)]);
          if (dir === 'up' && hands.length > 1) setActiveHandIdx((i) => Math.max(0, i - 1));
          if (dir === 'down' && hands.length > 1) setActiveHandIdx((i) => Math.min(hands.length - 1, i + 1));
        }}
        actions={[
          {
            id: 'hit',
            label: 'Pedir',
            disabled: phase !== 'play' || handStatuses[activeHandIdx] !== 'play',
            colorClass: 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
            onPress: () => handleHit(activeHandIdx),
          },
          {
            id: 'stand',
            label: 'Plantar',
            disabled: phase !== 'play' || handStatuses[activeHandIdx] !== 'play',
            colorClass: 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
            onPress: () => handleStand(activeHandIdx),
          },
          {
            id: 'double',
            label: 'Doblar',
            disabled: phase !== 'play' || !canDoubleHand(activeHandIdx),
            colorClass: 'bg-amber-600 hover:bg-amber-500 border-amber-200 text-slate-950',
            onPress: () => handleDoubleDown(activeHandIdx),
          },
          {
            id: 'bet_up',
            label: `Apuesta`,
            sublabel: `${bet}`,
            onPress: () => {
              const bets = [25, 50, 100, 200];
              setBet(bets[(bets.indexOf(bet) + 1) % bets.length]);
            },
          },
          {
            id: 'deal',
            label: chips <= 0 ? 'Recarga' : 'Repartir',
            icon: <RotateCcw className="w-4 h-4" />,
            disabled: phase === 'play',
            colorClass: 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
            onPress: () => {
              if (chips <= 0) {
                setChips(500);
                setDeclinedRestart(false);
                setShowBrokeModal(false);
                setPhase('bet');
                setMessage('¡Recargaste 500 fichas! Suerte en la mesa.');
              } else {
                dealNewHand();
              }
            },
          },
        ]}
      />
    </div>
  );
};
