import React, { useState } from 'react';
import { AlertTriangle, Crown, HelpCircle, RotateCcw, Spade, Trophy, X } from 'lucide-react';
import { ASSETS } from '../../constants/assets';
import { RetroGamepad } from './RetroGamepad';
import { showAppPopup } from '../../lib/appNotice';

interface Card {
  suit: '♠' | '♥' | '♦' | '♣';
  rank: string;
  value: number; // 2..14 (A=14)
}

const SUITS: Card['suit'][] = ['♠', '♥', '♦', '♣'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, idx) => {
      deck.push({ suit, rank, value: idx + 2 });
    });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

interface HandEval {
  rank: number; // 1 High Card .. 10 Royal Flush
  name: string;
  tiebreak: number[];
}

function evaluateFiveCards(cards: Card[]): HandEval {
  const vals = cards.map((c) => c.value).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  // Straight detection (including A-2-3-4-5 wheel)
  const unique = Array.from(new Set(vals)).sort((a, b) => b - a);
  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[0] - unique[4] === 4) {
      straightHigh = unique[0];
    } else if (unique[0] === 14 && unique[1] === 5 && unique[2] === 4 && unique[3] === 3 && unique[4] === 2) {
      straightHigh = 5;
    }
  }

  const counts = new Map<number, number>();
  vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  if (isFlush && straightHigh === 14) {
    return { rank: 10, name: 'Escalera Real', tiebreak: [14] };
  }
  if (isFlush && straightHigh > 0) {
    return { rank: 9, name: 'Escalera de Color', tiebreak: [straightHigh] };
  }
  if (groups[0][1] === 4) {
    return { rank: 8, name: 'Póker', tiebreak: [groups[0][0], groups[1][0]] };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { rank: 7, name: 'Full House', tiebreak: [groups[0][0], groups[1][0]] };
  }
  if (isFlush) {
    return { rank: 6, name: 'Color', tiebreak: vals };
  }
  if (straightHigh > 0) {
    return { rank: 5, name: 'Escalera', tiebreak: [straightHigh] };
  }
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return { rank: 4, name: 'Trío', tiebreak: [groups[0][0], ...kickers] };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairHigh = Math.max(groups[0][0], groups[1][0]);
    const pairLow = Math.min(groups[0][0], groups[1][0]);
    return { rank: 3, name: 'Doble Par', tiebreak: [pairHigh, pairLow, groups[2][0]] };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return { rank: 2, name: 'Par', tiebreak: [groups[0][0], ...kickers] };
  }
  return { rank: 1, name: 'Carta Alta', tiebreak: vals };
}

function compareEvals(a: HandEval, b: HandEval): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i += 1) {
    const av = a.tiebreak[i] || 0;
    const bv = b.tiebreak[i] || 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function evaluateBestHand(cards: Card[]): HandEval {
  if (cards.length < 5) {
    return evaluateFiveCards(
      cards.length === 0
        ? [
            { suit: '♠', rank: '2', value: 2 },
            { suit: '♥', rank: '3', value: 3 },
            { suit: '♦', rank: '4', value: 4 },
            { suit: '♣', rank: '5', value: 5 },
            { suit: '♠', rank: '7', value: 7 },
          ]
        : [
            ...cards,
            ...Array.from({ length: Math.max(0, 5 - cards.length) }, (_, idx) => ({
              suit: '♠' as const,
              rank: String(idx + 2),
              value: 2,
            })),
          ]
    );
  }
  let best: HandEval | null = null;
  const n = cards.length;
  for (let i = 0; i < n - 4; i += 1) {
    for (let j = i + 1; j < n - 3; j += 1) {
      for (let k = j + 1; k < n - 2; k += 1) {
        for (let l = k + 1; l < n - 1; l += 1) {
          for (let m = l + 1; m < n; m += 1) {
            const ev = evaluateFiveCards([cards[i], cards[j], cards[k], cards[l], cards[m]]);
            if (!best || compareEvals(ev, best) > 0) best = ev;
          }
        }
      }
    }
  }
  return best!;
}

type Street = 'idle' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

interface CpuSeat {
  id: string;
  name: string;
  color: string;
  cards: Card[];
  folded: boolean;
  chips: number;
  lastAction: string;
}

interface PokerHoldemGameProps {
  playerName?: string;
  playerAvatar?: string | null;
  onMatchFinish: (result: 'win' | 'loss' | 'draw', chips: number) => void;
}

const STREET_LABEL: Record<Street, string> = {
  idle: 'Listo',
  preflop: 'Preflop',
  flop: 'Flop (3 cartas)',
  turn: 'Turn (4ª carta)',
  river: 'River (5ª carta)',
  showdown: 'Showdown',
};

export const PokerHoldemGame: React.FC<PokerHoldemGameProps> = ({
  playerName = 'Jugador',
  playerAvatar = null,
  onMatchFinish,
}) => {
  const [deck, setDeck] = useState<Card[]>([]);
  const [community, setCommunity] = useState<Card[]>([]);
  const [playerCards, setPlayerCards] = useState<Card[]>([]);
  const [cpus, setCpus] = useState<CpuSeat[]>([
    { id: 'c1', name: 'Mateo CPU', color: '#0ea5e9', cards: [], folded: false, chips: 500, lastAction: '' },
    { id: 'c2', name: 'Lucía CPU', color: '#f97316', cards: [], folded: false, chips: 500, lastAction: '' },
  ]);
  const [chips, setChips] = useState(500);
  const [pot, setPot] = useState(0);
  const [toCall, setToCall] = useState(0);
  const [street, setStreet] = useState<Street>('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [message, setMessage] = useState('Pulsa "Repartir mano" para comenzar Texas Hold\'em (ciega 20 fichas).');
  const [winnerSummary, setWinnerSummary] = useState<{ label: string; hand: string; delta: number } | null>(null);
  const [showBrokeModal, setShowBrokeModal] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const renderCard = (card: Card, hidden = false) => {
    if (hidden) {
      return (
        <div className="w-11 h-16 sm:w-14 sm:h-20 rounded-xl bg-gradient-to-br from-[#0e4e27] via-[#0a2f1a] to-[#04140b] border-2 border-[#f4d37a]/90 shadow-lg flex flex-col items-center justify-center p-1 vv-pop-in transition-all duration-500">
          <img
            src={ASSETS.APP_LOGO}
            alt="Vértice Vivo"
            className="w-8 h-8 sm:w-10 sm:h-10 object-contain mix-blend-screen opacity-90"
          />
          <span className="text-[6px] font-black uppercase text-[#ffd62e]/80 leading-none">VV</span>
        </div>
      );
    }
    const isRed = card.suit === '♥' || card.suit === '♦';
    return (
      <div className="w-11 h-16 sm:w-14 sm:h-20 rounded-xl bg-gradient-to-b from-white to-slate-100 border border-slate-300 shadow-lg flex flex-col justify-between p-1.5 select-none vv-pop-in transition-transform duration-300 hover:-translate-y-1">
        <span className={`text-[11px] sm:text-xs font-black leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
          {card.rank}
        </span>
        <span className={`text-lg sm:text-2xl text-center leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
          {card.suit}
        </span>
        <span className={`text-[11px] sm:text-xs font-black leading-none self-end rotate-180 ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
          {card.rank}
        </span>
      </div>
    );
  };

  const dealNewHand = () => {
    if (chips < 20) {
      setShowBrokeModal(true);
      return;
    }
    const fresh = buildDeck();
    const pCards = [fresh.pop()!, fresh.pop()!];
    const c1Cards = [fresh.pop()!, fresh.pop()!];
    const c2Cards = [fresh.pop()!, fresh.pop()!];

    setDeck(fresh);
    setCommunity([]);
    setPlayerCards(pCards);
    setCpus((prev) => [
      { ...prev[0], cards: c1Cards, folded: false, chips: Math.max(0, prev[0].chips - 20), lastAction: 'Ciega 20' },
      { ...prev[1], cards: c2Cards, folded: false, chips: Math.max(0, prev[1].chips - 20), lastAction: 'Ciega 20' },
    ]);
    setChips((c) => c - 20);
    setPot(60);
    setToCall(0);
    setWinnerSummary(null);
    setStreet('preflop');
    setMessage('Tus 2 cartas listas. ¿Pasar, subir apuesta o retirarte?');
  };

  const resolveShowdown = (
    board: Card[],
    finalPot: number,
    curCpus: CpuSeat[],
    playerFolded: boolean,
    curChips: number
  ) => {
    const candidates: Array<{ id: string; name: string; ev: HandEval; isPlayer: boolean }> = [];
    if (!playerFolded) {
      candidates.push({
        id: 'player',
        name: playerName,
        ev: evaluateBestHand([...playerCards, ...board]),
        isPlayer: true,
      });
    }
    curCpus.forEach((c) => {
      if (!c.folded) {
        candidates.push({
          id: c.id,
          name: c.name,
          ev: evaluateBestHand([...c.cards, ...board]),
          isPlayer: false,
        });
      }
    });

    if (candidates.length === 0) return;

    candidates.sort((a, b) => compareEvals(b.ev, a.ev));
    const best = candidates[0];
    const winners = candidates.filter((c) => compareEvals(c.ev, best.ev) === 0);
    const share = Math.floor(finalPot / winners.length);
    const playerWon = winners.some((w) => w.isPlayer);

    let nextChips = curChips;
    if (playerWon) {
      nextChips = curChips + share;
      setChips(nextChips);
    } else {
      setCpus((prev) =>
        prev.map((seat) =>
          winners.some((w) => w.id === seat.id) ? { ...seat, chips: seat.chips + share } : seat
        )
      );
    }

    setStreet('showdown');
    if (winners.length > 1 && playerWon) {
      setWinnerSummary({ label: '¡Empate! Dividen el bote', hand: best.ev.name, delta: share });
      setMessage(`Empate con ${best.ev.name}. Recibes +${share} fichas.`);
      showAppPopup({
        tone: 'info',
        badge: 'Póker Hold’em',
        title: '¡EMPATE! Dividen el bote',
        body: `${best.ev.name} · Recibes +${share} fichas.`,
      });
      onMatchFinish('draw', nextChips);
    } else if (playerWon) {
      setWinnerSummary({ label: '¡Ganaste la mano!', hand: best.ev.name, delta: share });
      setMessage(`¡${best.ev.name}! Te llevas el bote de ${share} fichas.`);
      showAppPopup({
        tone: 'victory',
        badge: 'Póker Hold’em',
        title: '¡GANASTE LA MANO!',
        body: `${best.ev.name} · Bote: +${share} fichas.`,
      });
      onMatchFinish('win', nextChips);
    } else {
      setWinnerSummary({ label: `Ganó ${best.name}`, hand: best.ev.name, delta: -finalPot });
      setMessage(`${best.name} gana con ${best.ev.name}.`);
      showAppPopup({
        tone: 'defeat',
        badge: 'Póker Hold’em',
        title: `Ganó ${best.name}`,
        body: `${best.ev.name} · Perdiste ${finalPot} fichas.`,
      });
      onMatchFinish('loss', nextChips);
      if (nextChips < 20) setShowBrokeModal(true);
    }
  };

  const advanceStreet = (raiseAmount: number, actionLabel: string) => {
    if (street === 'idle' || street === 'showdown') return;
    const pay = Math.min(chips, toCall + raiseAmount);
    const chipsAfter = chips - pay;
    let potNow = pot + pay;
    const deckCopy = [...deck];

    // CPU decisions based on simple hand strength + small randomness
    const nextCpus = cpus.map((cpu) => {
      if (cpu.folded) return cpu;
      const strength = evaluateBestHand([...cpu.cards, ...community]).rank;
      if (raiseAmount >= 80 && strength === 1 && Math.random() < 0.42) {
        return { ...cpu, folded: true, lastAction: 'Se retiró' };
      }
      const cpuPay = Math.min(cpu.chips, raiseAmount > 0 ? raiseAmount : 0);
      potNow += cpuPay;
      return {
        ...cpu,
        chips: Math.max(0, cpu.chips - cpuPay),
        lastAction: raiseAmount > 0 ? `Iguala ${cpuPay}` : 'Pasa',
      };
    });

    setChips(chipsAfter);
    setCpus(nextCpus);
    setPot(potNow);
    setToCall(0);

    // If all CPUs folded, player wins immediately
    if (nextCpus.every((c) => c.folded)) {
      const wonChips = chipsAfter + potNow;
      setChips(wonChips);
      setStreet('showdown');
      setWinnerSummary({ label: '¡Ganaste por retirada!', hand: 'Todos se retiraron', delta: potNow });
      setMessage(`¡Todos los rivales se retiraron! Ganas el bote de ${potNow} fichas.`);
      showAppPopup({
        tone: 'victory',
        badge: 'Póker Hold’em',
        title: '¡GANASTE POR RETIRADA!',
        body: `Todos los rivales se retiraron · Bote: +${potNow} fichas.`,
      });
      onMatchFinish('win', wonChips);
      return;
    }

    if (street === 'preflop') {
      const flop = [deckCopy.pop()!, deckCopy.pop()!, deckCopy.pop()!];
      setDeck(deckCopy);
      setCommunity(flop);
      setStreet('flop');
      setMessage(`${actionLabel}. Se reparte el Flop (3 cartas).`);
    } else if (street === 'flop') {
      const turnCard = deckCopy.pop()!;
      const board = [...community, turnCard];
      setDeck(deckCopy);
      setCommunity(board);
      setStreet('turn');
      setMessage(`${actionLabel}. Llega el Turn (4ª carta).`);
    } else if (street === 'turn') {
      const riverCard = deckCopy.pop()!;
      const board = [...community, riverCard];
      setDeck(deckCopy);
      setCommunity(board);
      setStreet('river');
      setMessage(`${actionLabel}. ¡Última carta: River!`);
    } else if (street === 'river') {
      setDeck(deckCopy);
      resolveShowdown(community, potNow, nextCpus, false, chipsAfter);
    }
  };

  const handleFold = () => {
    if (street === 'idle' || street === 'showdown') return;
    const deckCopy = [...deck];
    const board = [...community];
    while (board.length < 5 && deckCopy.length > 0) board.push(deckCopy.pop()!);
    setCommunity(board);
    setDeck(deckCopy);
    resolveShowdown(board, pot, cpus, true, chips);
  };

  const playerEval = playerCards.length === 2 && community.length >= 3
    ? evaluateBestHand([...playerCards, ...community])
    : null;

  return (
    <div className="space-y-4">
      {/* Rich Oval Felt Casino Table with Glossy Rail & 3D Chip Indicators */}
      <div className="relative rounded-[34px] bg-[radial-gradient(ellipse_at_center,#148543_0%,#0b5a2c_55%,#052f17_100%)] border-[8px] border-slate-500 ring-2 ring-amber-300/80 shadow-[0_18px_45px_rgba(0,0,0,0.65),inset_0_0_40px_rgba(0,0,0,0.45)] p-4 sm:p-6 text-white space-y-4 overflow-hidden">
        <div className="pointer-events-none absolute inset-3 rounded-[24px] border border-[#d4af37]/30" />
        {/* Top HUD with Glossy 3D Chip Stacks + Cómo jugar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="px-3.5 py-1.5 rounded-full bg-gradient-to-b from-[#ffe46b] to-[#d99207] border-2 border-[#fff3bd] text-[#3a2200] font-black shadow-[0_4px_12px_rgba(217,146,7,0.45)] tabular-nums inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-full bg-white/90 border-2 border-dashed border-[#b45309] inline-block" />
            <span>Bote: {pot}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="px-3 py-1 rounded-full bg-black/50 border border-white/25 uppercase tracking-wider text-[11px]">
              {STREET_LABEL[street]}
            </div>
            <button
              type="button"
              onClick={() => setShowRules((v) => !v)}
              className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Cómo jugar</span>
            </button>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-gradient-to-b from-[#34d399] to-[#059669] border-2 border-[#d1fae5] text-white font-black shadow-[0_4px_12px_rgba(5,150,105,0.4)] tabular-nums inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-full bg-white/90 border-2 border-dashed border-[#047857] inline-block" />
            <span>Fichas: {chips}</span>
          </div>
        </div>
        {showRules && (
          <div className="relative z-20 rounded-2xl bg-black/85 border border-[#ffd62e]/60 p-3 text-[11px] text-slate-100 space-y-1.5">
            <div className="flex items-center justify-between">
              <strong className="text-[#ffd62e]">Instrucciones de Texas Hold&apos;em Póker</strong>
              <button type="button" onClick={() => setShowRules(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p>1. Recibes 2 cartas privadas y se revelan 5 cartas comunitarias (Flop 3, Turn 1, River 1).</p>
            <p>2. Usa <b>Pasar / Igualar (Call)</b> para seguir, <b>Subir (Raise)</b> para aumentar el bote o <b>Retirarse (Fold)</b> para salir de la mano.</p>
            <p>3. Jerarquía de menor a mayor: Carta alta · Par · Doble par · Trío · Escalera · Color · Full House · Póker · Escalera de color.</p>
          </div>
        )}

        {/* CPU Opponents Row */}
        <div className="grid grid-cols-2 gap-3">
          {cpus.map((cpu) => {
            const showCards = street === 'showdown' && !cpu.folded;
            const ev = showCards && cpu.cards.length === 2 && community.length === 5
              ? evaluateBestHand([...cpu.cards, ...community])
              : null;
            return (
              <div
                key={cpu.id}
                className={`rounded-2xl bg-black/30 border p-3 flex flex-col items-center gap-2 ${
                  cpu.folded ? 'opacity-45 border-white/10' : 'border-white/20'
                }`}
              >
                <div className="flex items-center gap-2 w-full justify-between">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-white shrink-0 border border-white/40"
                      style={{ backgroundColor: cpu.color }}
                    >
                      {cpu.name.slice(0, 1)}
                    </span>
                    <span className="text-xs font-extrabold truncate">{cpu.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-amber-200 tabular-nums">{cpu.chips}</span>
                </div>
                <div className="flex gap-1.5 min-h-[64px] items-center">
                  {cpu.cards.length === 0 ? (
                    <span className="text-[10px] text-white/40 uppercase">En espera</span>
                  ) : (
                    cpu.cards.map((c, idx) => <React.Fragment key={idx}>{renderCard(c, !showCards)}</React.Fragment>)
                  )}
                </div>
                <span className="text-[10px] font-bold text-emerald-200">
                  {ev ? ev.name : cpu.lastAction || 'Listo'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Community Cards Board */}
        <div className="rounded-2xl bg-black/28 border-2 border-[#d4af37]/45 py-4 px-3 flex flex-col items-center gap-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-extrabold text-[#ffd62e]">
            <Crown className="w-3.5 h-3.5" />
            <span>Cartas comunitarias</span>
          </div>
          <div className="flex flex-wrap justify-center gap-2 min-h-[82px] items-center">
            {[0, 1, 2, 3, 4].map((slot) =>
              community[slot] ? (
                <React.Fragment key={slot}>{renderCard(community[slot])}</React.Fragment>
              ) : (
                <div
                  key={slot}
                  className="w-11 h-16 sm:w-14 sm:h-20 rounded-xl border-2 border-dashed border-white/25 flex items-center justify-center text-[10px] font-bold text-white/30"
                >
                  {slot < 3 ? 'F' : slot === 3 ? 'T' : 'R'}
                </div>
              )
            )}
          </div>
        </div>

        {/* Player Seat */}
        <div className="rounded-2xl bg-black/35 border-2 border-[#ffd62e]/65 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {playerAvatar ? (
              <img
                src={playerAvatar}
                alt={playerName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover ring-2 ring-[#ffd62e] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#16b84e] text-white font-black text-sm flex items-center justify-center ring-2 ring-[#ffd62e] shrink-0">
                {playerName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-xs sm:text-sm font-black text-[#ffd62e]">{playerName}</p>
              <p className="text-[11px] font-semibold text-emerald-200">
                {playerEval ? `Mano actual: ${playerEval.name}` : 'Tus cartas privadas'}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            {playerCards.length === 0 ? (
              <div className="h-16 sm:h-20 flex items-center text-[11px] text-white/50">
                Pulsa &ldquo;Repartir mano&rdquo;
              </div>
            ) : (
              playerCards.map((c, idx) => <React.Fragment key={idx}>{renderCard(c)}</React.Fragment>)
            )}
          </div>
        </div>

        {/* Winner Banner */}
        {street === 'showdown' && winnerSummary && (
          <div className="rounded-2xl bg-black/75 border-2 border-[#ffd62e] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-8 h-8 text-[#ffd62e] shrink-0" />
              <div>
                <p className="font-display font-black text-base text-white">{winnerSummary.label}</p>
                <p className="text-xs text-[#ffd62e] font-bold">{winnerSummary.hand}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dealNewHand}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Repartir otra mano</span>
            </button>
          </div>
        )}

        {/* Broke Modal */}
        {showBrokeModal && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="max-w-sm w-full rounded-3xl bg-slate-900 border-2 border-[#ffd62e] p-6 text-center space-y-4">
              <AlertTriangle className="w-11 h-11 text-[#ffd62e] mx-auto" />
              <h4 className="font-display text-xl font-black">¡Sin fichas suficientes!</h4>
              <p className="text-xs text-slate-300">¿Deseas recargar 500 fichas y seguir jugando Póker?</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setChips(500);
                    setShowBrokeModal(false);
                    setStreet('idle');
                    setPlayerCards([]);
                    setCommunity([]);
                    setMessage('¡Recargaste 500 fichas! Reparte una nueva mano.');
                  }}
                  className="min-h-[42px] rounded-xl bg-[#16b84e] font-black text-xs cursor-pointer"
                >
                  Recargar 500
                </button>
                <button
                  type="button"
                  onClick={() => setShowBrokeModal(false)}
                  className="min-h-[42px] rounded-xl bg-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 text-center">{message}</p>

        {street === 'idle' || street === 'showdown' ? (
          <button
            type="button"
            onClick={dealNewHand}
            className="w-full min-h-[46px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Spade className="w-4 h-4" />
            <span>Repartir mano (Ciega 20)</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              onClick={handleFold}
              className="min-h-[42px] px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-xs cursor-pointer"
            >
              Fold (Retirarse)
            </button>
            <button
              type="button"
              onClick={() => advanceStreet(0, toCall > 0 ? 'Igualas' : 'Pasas (Check)')}
              className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs cursor-pointer"
            >
              {toCall > 0 ? `Call ${toCall}` : 'Check / Pasar'}
            </button>
            <button
              type="button"
              disabled={chips < 20}
              onClick={() => advanceStreet(20, 'Subes +20')}
              className="min-h-[42px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-xs cursor-pointer disabled:opacity-40"
            >
              Raise +20
            </button>
            <button
              type="button"
              disabled={chips < 50}
              onClick={() => advanceStreet(50, 'Subes +50')}
              className="min-h-[42px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs cursor-pointer disabled:opacity-40"
            >
              Raise +50
            </button>
            <button
              type="button"
              disabled={chips < 100}
              onClick={() => advanceStreet(100, 'Subes +100')}
              className="col-span-2 sm:col-span-1 min-h-[42px] px-3 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-black text-xs cursor-pointer disabled:opacity-40"
            >
              Raise +100
            </button>
          </div>
        )}
      </div>

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `${chips} FICHAS`}
        onStart={() => {
          if (isPaused) {
            setIsPaused(false);
          } else if (street === 'idle' || street === 'showdown') {
            dealNewHand();
          }
        }}
        onPause={() => setIsPaused((v) => !v)}
        dpadLabels={{ up: 'Subir +100', down: 'Pasar / Call', left: 'Fold', right: 'Subir +20' }}
        onDirectionPress={(dir) => {
          if (street === 'idle' || street === 'showdown') return;
          if (dir === 'left') handleFold();
          if (dir === 'down') advanceStreet(0, toCall > 0 ? 'Igualas' : 'Pasas (Check)');
          if (dir === 'right' && chips >= 20) advanceStreet(20, 'Subes +20');
          if (dir === 'up' && chips >= 100) advanceStreet(100, 'Subes +100');
        }}
        actions={[
          {
            id: 'fold',
            label: 'Fold',
            disabled: street === 'idle' || street === 'showdown',
            colorClass: 'bg-orange-600 hover:bg-orange-500 border-orange-200 text-white',
            onPress: handleFold,
          },
          {
            id: 'call',
            label: toCall > 0 ? `Call ${toCall}` : 'Check',
            disabled: street === 'idle' || street === 'showdown',
            colorClass: 'bg-slate-700 hover:bg-slate-600 border-slate-300 text-white',
            onPress: () => advanceStreet(0, toCall > 0 ? 'Igualas' : 'Pasas (Check)'),
          },
          {
            id: 'r20',
            label: '+20',
            disabled: street === 'idle' || street === 'showdown' || chips < 20,
            colorClass: 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
            onPress: () => advanceStreet(20, 'Subes +20'),
          },
          {
            id: 'r50',
            label: '+50',
            disabled: street === 'idle' || street === 'showdown' || chips < 50,
            colorClass: 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
            onPress: () => advanceStreet(50, 'Subes +50'),
          },
          {
            id: 'deal',
            label: street === 'idle' || street === 'showdown' ? 'Repartir' : '+100',
            icon: street === 'idle' || street === 'showdown' ? <Spade className="w-4 h-4" /> : undefined,
            disabled: street !== 'idle' && street !== 'showdown' && chips < 100,
            colorClass: 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
            onPress:
              street === 'idle' || street === 'showdown'
                ? dealNewHand
                : () => advanceStreet(100, 'Subes +100'),
          },
        ]}
      />
    </div>
  );
};
