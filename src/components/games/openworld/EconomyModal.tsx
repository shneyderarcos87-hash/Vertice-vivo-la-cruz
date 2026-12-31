import React, { useState } from 'react';
import {
  Activity,
  Banknote,
  Check,
  Coins,
  Gift,
  HandCoins,
  Shirt,
  Sparkles,
  Swords,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACTIVITY_CATALOG,
  ActivityOption,
  AvatarConfig,
  CLOTHING_SHOP_CATALOG,
  NPC_NEIGHBORS,
  RemoteWorldPlayer,
  STICK_CATALOG,
  ShopClothingItem,
  ShopStickItem,
  WalletState,
  formatMoney,
} from './types';

export type EconomyTab = 'ropa' | 'palos' | 'dinero' | 'actividades';

interface EconomyModalProps {
  initialTab: EconomyTab;
  townLabel: string;
  wallet: WalletState;
  avatar: AvatarConfig;
  remotePlayers: RemoteWorldPlayer[];
  onClose: () => void;
  onBuyOrEquipClothing: (item: ShopClothingItem) => void;
  onBuyOrEquipStick: (item: ShopStickItem) => void;
  onGiveMoney: (targetId: string, targetName: string, amount: number, isNpc: boolean) => void;
  onLendMoney: (targetId: string, targetName: string, amount: number, isNpc: boolean) => void;
  onBorrowBank: (amount: number) => void;
  onRepayLoan: (loanId: string) => void;
  onCollectNpcLoan: (loanId: string) => void;
  onRunActivity: (activity: ActivityOption) => void;
  onBuyDogFood?: () => void;
}

const PRESET_AMOUNTS = [5000, 10000, 20000, 50000];

export const EconomyModal: React.FC<EconomyModalProps> = ({
  initialTab,
  townLabel,
  wallet,
  avatar,
  remotePlayers,
  onClose,
  onBuyOrEquipClothing,
  onBuyOrEquipStick,
  onGiveMoney,
  onLendMoney,
  onBorrowBank,
  onRepayLoan,
  onCollectNpcLoan,
  onRunActivity,
  onBuyDogFood,
}) => {
  const [tab, setTab] = useState<EconomyTab>(initialTab);
  const [selectedTarget, setSelectedTarget] = useState<string>('npc-rosa');
  const [amountInput, setAmountInput] = useState<number>(10000);

  const recipients = [
    ...remotePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      role: 'Jugador en línea',
      isNpc: false,
    })),
    ...NPC_NEIGHBORS.map((n) => ({
      id: n.id,
      name: n.name,
      role: n.role,
      isNpc: true,
    })),
  ];

  const activeRecipient =
    recipients.find((r) => r.id === selectedTarget) || recipients[0];

  const activeLoans = wallet.loans.filter((l) => !l.settled);
  const lentTotal = activeLoans
    .filter((l) => l.direction === 'lent')
    .reduce((acc, l) => acc + l.totalDue, 0);
  const debtTotal = activeLoans
    .filter((l) => l.direction === 'borrowed')
    .reduce((acc, l) => acc + l.totalDue, 0);

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/70 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border-2 border-[#ffd62e]/60 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-slate-950 border-b border-white/10">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[#ffd62e]">
              The Cross Matrix · {townLabel}
            </p>
            <h3 className="font-display font-extrabold text-base flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#16b84e]" />
              <span>Saldo: <span className="text-[#16b84e]">{formatMoney(wallet.balance)}</span></span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 grid grid-cols-4 gap-1 p-2 bg-slate-950/70 border-b border-white/10 text-[11px] font-extrabold">
          {[
            { id: 'ropa' as const, label: 'Ropa', icon: <Shirt className="w-3.5 h-3.5" /> },
            { id: 'palos' as const, label: 'Palos', icon: <Swords className="w-3.5 h-3.5" /> },
            { id: 'dinero' as const, label: 'Dinero', icon: <Banknote className="w-3.5 h-3.5" /> },
            { id: 'actividades' as const, label: 'Actividades', icon: <Activity className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#16b84e] text-white'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
          {tab === 'ropa' && (
            <div className="space-y-3">
              <p className="text-slate-300">
                Compra ropa, peinados y accesorios exclusivos en <b>Tienda Cross Style</b> con el dinero que encuentres o ganes. Una vez comprados son tuyos para siempre.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CLOTHING_SHOP_CATALOG.map((item) => {
                  const owned = wallet.ownedItemIds.includes(item.id);
                  const affordable = wallet.balance >= item.price;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 ${
                        owned
                          ? 'bg-emerald-950/50 border-[#16b84e]/70'
                          : 'bg-slate-800/80 border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className="w-9 h-9 rounded-xl shrink-0 border-2 border-white/30"
                          style={{ backgroundColor: item.swatch }}
                        />
                        <div className="min-w-0">
                          <p className="font-extrabold text-sm leading-tight truncate">{item.name}</p>
                          <p className="text-[10.5px] uppercase font-bold text-[#ffd62e]">
                            {item.category}
                          </p>
                          <p className="text-[11px] text-slate-300 mt-0.5">{item.description}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyOrEquipClothing(item)}
                        disabled={!owned && !affordable}
                        className={`w-full min-h-[34px] rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          owned
                            ? 'bg-[#16b84e] hover:bg-[#13a043] text-white'
                            : 'bg-[#ffd62e] hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {owned ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Equipar gratis</span>
                          </>
                        ) : (
                          <>
                            <Coins className="w-3.5 h-3.5" />
                            <span>Comprar · {formatMoney(item.price)}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'palos' && (
            <div className="space-y-3">
              <p className="text-slate-300">
                Equipa o mejora tu <b>Palo / Bate 3D</b> para derrotar más rápido a los bandidos NPC y ganar más recompensas.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STICK_CATALOG.map((stick) => {
                  const owned = stick.price === 0 || wallet.ownedItemIds.includes(`stick:${stick.id}`);
                  const equipped = avatar.equippedStick === stick.id;
                  const affordable = wallet.balance >= stick.price;
                  return (
                    <div
                      key={stick.id}
                      className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                        equipped
                          ? 'bg-emerald-950/60 border-[#ffd62e]'
                          : 'bg-slate-800/80 border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className="w-9 h-9 rounded-xl shrink-0 border-2 border-white/30 flex items-center justify-center"
                          style={{ backgroundColor: stick.color }}
                        >
                          <Swords className="w-4 h-4 text-slate-950" />
                        </span>
                        <div>
                          <p className="font-extrabold text-sm">{stick.name}</p>
                          <p className="text-[11px] font-bold text-[#ffd62e]">
                            Potencia: {stick.damage} {stick.damage === 1 ? 'golpe' : 'puntos de impacto'}
                          </p>
                          <p className="text-[11px] text-slate-300 mt-0.5">{stick.description}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyOrEquipStick(stick)}
                        disabled={equipped || (!owned && !affordable)}
                        className={`w-full min-h-[34px] rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-emerald-700 text-emerald-100 opacity-90'
                            : owned
                              ? 'bg-[#16b84e] hover:bg-[#13a043] text-white'
                              : 'bg-[#ffd62e] hover:bg-amber-400 text-slate-950 disabled:opacity-45'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Equipado en mano</span>
                          </>
                        ) : owned ? (
                          <span>Equipar</span>
                        ) : (
                          <span>Comprar · {formatMoney(stick.price)}</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'dinero' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-emerald-950/70 border border-[#16b84e]/50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-emerald-200">Disponible</p>
                  <p className="font-extrabold text-sm text-white">{formatMoney(wallet.balance)}</p>
                </div>
                <div className="rounded-2xl bg-sky-950/70 border border-sky-400/50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-sky-200">Prestado</p>
                  <p className="font-extrabold text-sm text-white">{formatMoney(lentTotal)}</p>
                </div>
                <div className="rounded-2xl bg-rose-950/70 border border-rose-400/50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-rose-200">Por pagar</p>
                  <p className="font-extrabold text-sm text-white">{formatMoney(debtTotal)}</p>
                </div>
              </div>

              {/* Dar o Prestar Dinero */}
              <div className="rounded-2xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-2.5">
                <p className="font-extrabold text-sm text-[#ffd62e] flex items-center gap-1.5">
                  <HandCoins className="w-4 h-4" />
                  <span>Dar o prestar dinero</span>
                </p>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Destinatario (jugadores en línea o vecinos del pueblo)
                  </label>
                  <select
                    value={activeRecipient?.id || ''}
                    onChange={(e) => setSelectedTarget(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 border border-slate-600 text-xs text-white"
                  >
                    {recipients.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.role}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(amt)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                        amountInput === amt ? 'bg-[#ffd62e] text-slate-950' : 'bg-slate-900 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {formatMoney(amt)}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1000}
                    max={500000}
                    step={1000}
                    value={amountInput}
                    onChange={(e) => setAmountInput(Math.max(1000, Number(e.target.value) || 1000))}
                    className="w-28 min-h-[32px] px-2 rounded-lg bg-slate-900 border border-slate-600 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={wallet.balance < amountInput || !activeRecipient}
                    onClick={() =>
                      activeRecipient &&
                      onGiveMoney(activeRecipient.id, activeRecipient.name, amountInput, activeRecipient.isNpc)
                    }
                    className="min-h-[38px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-45 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Dar / Regalar</span>
                  </button>
                  <button
                    type="button"
                    disabled={wallet.balance < amountInput || !activeRecipient}
                    onClick={() =>
                      activeRecipient &&
                      onLendMoney(activeRecipient.id, activeRecipient.name, amountInput, activeRecipient.isNpc)
                    }
                    className="min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <HandCoins className="w-4 h-4" />
                    <span>Prestar (+10%)</span>
                  </button>
                </div>
              </div>

              {/* Pedir préstamo al Banco Cross */}
              <div className="rounded-2xl bg-slate-800/80 border border-teal-500/50 p-3.5 space-y-2">
                <p className="font-extrabold text-sm text-teal-300">Banco Cross Matrix — Pedir préstamo</p>
                <p className="text-[11px] text-slate-300">
                  Recibe dinero al instante para comprar ropa, palos o actividades. Luego lo pagas con 10% de interés.
                </p>
                <div className="flex flex-wrap gap-2">
                  {[20000, 50000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => onBorrowBank(amt)}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-[11px] cursor-pointer"
                    >
                      Pedir {formatMoney(amt)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Préstamos activos */}
              {activeLoans.length > 0 && (
                <div className="space-y-2">
                  <p className="font-extrabold text-xs uppercase text-slate-400">Préstamos activos</p>
                  {activeLoans.map((loan) => (
                    <div
                      key={loan.id}
                      className="rounded-xl bg-slate-800/90 border border-slate-700 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold">
                          {loan.direction === 'lent' ? 'Le prestaste a ' : 'Deuda con '}
                          <span className="text-[#ffd62e]">{loan.counterpartyName}</span>
                        </p>
                        <p className="text-[11px] text-slate-300">
                          Total a liquidar: <b>{formatMoney(loan.totalDue)}</b>
                        </p>
                      </div>
                      {loan.direction === 'borrowed' ? (
                        <button
                          type="button"
                          disabled={wallet.balance < loan.totalDue}
                          onClick={() => onRepayLoan(loan.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#16b84e] disabled:opacity-45 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Pagar
                        </button>
                      ) : loan.isNpc ? (
                        <button
                          type="button"
                          onClick={() => onCollectNpcLoan(loan.id)}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Cobrar
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-sky-300 px-2">En espera</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Recent Transactions */}
              {wallet.transactions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-extrabold text-xs uppercase text-slate-400">Últimos movimientos</p>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {wallet.transactions.slice(0, 12).map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate text-slate-200">{tx.label}</span>
                        <span className={`font-mono font-bold shrink-0 ${tx.amount >= 0 ? 'text-[#16b84e]' : 'text-rose-400'}`}>
                          {tx.amount >= 0 ? `+${formatMoney(tx.amount)}` : formatMoney(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'actividades' && (
            <div className="space-y-3">
              <p className="text-slate-300">
                Usa tu dinero en <b>actividades dentro de The Cross Matrix</b>: transporte express, turbo aéreo, rifas, alimento para tus cachorros y fuegos artificiales en 3D.
              </p>
              {onBuyDogFood && (
                <div className="rounded-2xl bg-amber-950/60 border border-amber-400/60 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-sm text-amber-200">🦴 Croquetas para Cachorro</p>
                    <p className="text-[11px] text-amber-100/80">
                      Tienes <b>{wallet.foodCount || 0}</b> bolsa(s). Alimenta a tus perros con (E).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={wallet.balance < 6000}
                    onClick={onBuyDogFood}
                    className="shrink-0 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-extrabold text-xs cursor-pointer"
                  >
                    Comprar · {formatMoney(6000)}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ACTIVITY_CATALOG.map((act) => {
                  const affordable = wallet.balance >= act.price;
                  return (
                    <div
                      key={act.id}
                      className="rounded-2xl bg-slate-800/80 border border-slate-700 p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <p className="font-extrabold text-sm flex items-center gap-1.5 text-sky-300">
                          <Sparkles className="w-3.5 h-3.5 text-[#ffd62e]" />
                          <span>{act.name}</span>
                        </p>
                        <p className="text-[11px] text-slate-300 mt-1">{act.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => onRunActivity(act)}
                        className="w-full min-h-[34px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-extrabold text-xs cursor-pointer"
                      >
                        Usar · {formatMoney(act.price)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
