import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  CreditCard as CardIcon,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  computeCardSummaries,
  formatPHP,
  getCurrentMonthKey,
  getTodayISO,
} from '../lib/financeMath';
import {
  DEFAULT_SHOPPING_PLATFORMS,
  FIELD_LIMITS,
  type CreditCard,
  type CutoffCycle,
  type Installment,
} from '../types/finance';

interface CardsAndShoppingViewProps {
  onOpenOnlineOrderModal: () => void;
}

export const CardsAndShoppingView: React.FC<CardsAndShoppingViewProps> = ({ onOpenOnlineOrderModal }) => {
  const {
    workspace,
    accounts,
    creditCards,
    installments,
    transactions,
    saveCreditCard,
    updateCardCutoff,
    payCreditCardStatement,
    deleteCreditCard,
    saveInstallment,
    advanceInstallmentTerm,
    toggleInstallmentBorrowerPaid,
    deleteInstallment,
    toggleTransactionBorrowerSettled,
    addCustomPlatform,
    removeCustomPlatform,
  } = useFinance();

  const [subTab, setSubTab] = useState<'cards' | 'shopping'>('cards');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [newPlatformName, setNewPlatformName] = useState('');

  // Card Modal State
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [bankName, setBankName] = useState('BPI');
  const [cardName, setCardName] = useState('');
  const [last4, setLast4] = useState('');
  const [totalLimit, setTotalLimit] = useState('');
  const [soaDay, setSoaDay] = useState('12');
  const [dueDay, setDueDay] = useState('2');
  const [cutoffAssignment, setCutoffAssignment] = useState<CutoffCycle>('30th');
  const [accentColor, setAccentColor] = useState('#3F624D');

  // Installment Modal State
  const [showInstModal, setShowInstModal] = useState(false);
  const [instCardId, setInstCardId] = useState('');
  const [itemName, setItemName] = useState('');
  const [merchant, setMerchant] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [totalTerms, setTotalTerms] = useState('12');
  const [paidTerms, setPaidTerms] = useState('0');
  const [monthlyAmort, setMonthlyAmort] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayISO());
  const [isBorrowed, setIsBorrowed] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [cutoffOverride, setCutoffOverride] = useState<'card_default' | CutoffCycle>('card_default');

  // Selected Card Floating Detail Window
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Statement Pay Modal
  const [payModalCardId, setPayModalCardId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState(() => accounts[0]?.id || '');

  const curMonth = getCurrentMonthKey();
  const cardSummaries = useMemo(
    () => computeCardSummaries(creditCards, installments, transactions, curMonth),
    [creditCards, installments, transactions, curMonth]
  );

  const allPlatforms = useMemo(
    () => [...DEFAULT_SHOPPING_PLATFORMS, ...(workspace.customPlatforms || [])],
    [workspace.customPlatforms]
  );

  const onlineOrders = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.type === 'income' || tx.type === 'payment') return false;
      const isOnline = tx.platform && tx.platform !== 'In-Store';
      if (!isOnline && tx.category !== 'Online Shopping') return false;
      if (platformFilter !== 'ALL' && tx.platform !== platformFilter) return false;
      return true;
    });
  }, [transactions, platformFilter]);

  const platformStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const tx of transactions) {
      if (tx.type === 'income' || tx.type === 'payment') continue;
      if (!tx.platform || tx.platform === 'In-Store') continue;
      const prev = map.get(tx.platform) || { count: 0, total: 0 };
      map.set(tx.platform, { count: prev.count + 1, total: prev.total + tx.amount });
    }
    return map;
  }, [transactions]);

  const openCardModal = (card?: CreditCard) => {
    if (card) {
      setEditingCard(card);
      setBankName(card.bankName);
      setCardName(card.cardName);
      setLast4(card.last4);
      setTotalLimit(String(card.totalLimit));
      setSoaDay(String(card.soaDay));
      setDueDay(String(card.dueDay));
      setCutoffAssignment(card.cutoffAssignment);
      setAccentColor(card.accentColor);
    } else {
      setEditingCard(null);
      setBankName('BPI');
      setCardName('');
      setLast4('');
      setTotalLimit('50000');
      setSoaDay('12');
      setDueDay('2');
      setCutoffAssignment('30th');
      setAccentColor('#3F624D');
    }
    setShowCardModal(true);
  };

  const openInstModal = (cardId: string) => {
    setInstCardId(cardId);
    setItemName('');
    setMerchant('');
    setTotalAmount('');
    setTotalTerms('12');
    setPaidTerms('0');
    setMonthlyAmort('');
    setStartDate(getTodayISO());
    setIsBorrowed(false);
    setBorrowerName('');
    setCutoffOverride('card_default');
    setShowInstModal(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveCreditCard(
      {
        bankName,
        cardName,
        last4,
        totalLimit: parseFloat(totalLimit) || 0,
        soaDay: parseInt(soaDay, 10) || 1,
        dueDay: parseInt(dueDay, 10) || 15,
        cutoffAssignment,
        accentColor,
        isSample: false,
      },
      editingCard?.id
    );
    setShowCardModal(false);
  };

  const handleSaveInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    const tAmount = parseFloat(totalAmount) || 0;
    const terms = Math.max(1, parseInt(totalTerms, 10) || 1);
    const mAmort = parseFloat(monthlyAmort) || tAmount / terms;
    await saveInstallment({
      cardId: instCardId,
      itemName,
      merchant,
      totalAmount: tAmount,
      monthlyAmortization: mAmort,
      startDate,
      totalTerms: terms,
      paidTerms: parseInt(paidTerms, 10) || 0,
      isBorrowed,
      borrowerName,
      borrowerPaidCurrentMonth: false,
      cutoffOverride,
      isSample: false,
    });
    setShowInstModal(false);
  };

  const handlePayStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalCardId) return;
    const amt = parseFloat(payAmount) || 0;
    if (amt <= 0) return;
    await payCreditCardStatement(payModalCardId, amt, payAccountId || accounts[0]?.id || '');
    setPayModalCardId(null);
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start">
          <button
            type="button"
            onClick={() => setSubTab('cards')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'cards'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Credit Cards & Installments
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shopping')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'shopping'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Online Shopping & BNPL
          </button>
        </div>

        {subTab === 'cards' ? (
          <button
            type="button"
            onClick={() => openCardModal()}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Credit Card
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenOnlineOrderModal}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Online Order
          </button>
        )}
      </div>

      {subTab === 'cards' ? (
        cardSummaries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-surface)] p-10 text-center space-y-3">
            <CardIcon className="w-8 h-8 mx-auto text-[var(--capy-text-muted)]" />
            <h2 className="text-base font-bold">No credit cards added yet</h2>
            <p className="text-xs text-[var(--capy-text-muted)] max-w-md mx-auto">
              Add your BPI, UnionBank, BDO, or RCBC credit cards to track available limits, SOA/Due dates, 15th/30th cutoff assignments, and shared installments.
            </p>
            <button
              type="button"
              onClick={() => openCardModal()}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add First Credit Card
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {cardSummaries.map((summary) => {
              const { card } = summary;
              const cardColor = card.accentColor || '#3F624D';
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCardId(card.id)}
                  className="group text-left rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] overflow-hidden hover:border-[var(--capy-accent)] hover:shadow-md transition-all flex flex-col justify-between"
                >
                  {/* Visual Credit Card Face */}
                  <div
                    className="p-5 text-white relative overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${cardColor} 0%, ${cardColor}dd 100%)`,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {card.bankName}
                        </p>
                        <h2 className="text-base font-bold tracking-tight truncate">{card.cardName}</h2>
                      </div>
                      {/* Card Chip Graphic */}
                      <div className="w-8 h-6 rounded-md border border-white/40 bg-white/20 shrink-0" />
                    </div>

                    <div className="mt-5 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-white/80">Amount Due</p>
                        <p className="text-xl font-bold font-mono-num tracking-tight">
                          {formatPHP(summary.monthlyDueRemaining)}
                        </p>
                      </div>
                      <span className="text-xs font-mono-num text-white/90 tracking-wider">
                        •••• {card.last4 || '0000'}
                      </span>
                    </div>
                  </div>

                  {/* Compact Card Footer */}
                  <div className="p-4 space-y-2.5 bg-[var(--capy-surface)]">
                    <div className="flex items-center justify-between text-xs text-[var(--capy-text-muted)]">
                      <span className="font-mono-num">
                        Due {card.dueDay}th · {card.cutoffAssignment} Cutoff
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--capy-accent)] group-hover:translate-x-0.5 transition-transform">
                        Details <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${summary.utilizationPct}%`,
                          backgroundColor: summary.utilizationPct > 80 ? '#DC2626' : cardColor,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--capy-text-muted)]">
                      <span>Avail: <strong className="font-mono-num text-[var(--capy-text)]">{formatPHP(summary.availableCredit, true)}</strong></span>
                      <span className="font-mono-num">
                        {summary.activeInstallments.length} installment{summary.activeInstallments.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : (
        /* Online Shopping & BNPL Platform Tracker */
        <div className="space-y-5">
          {/* Platform Breakdown Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {['TikTok Shop', 'Shopee', 'Lazada', 'Pinduoduo'].map((plat) => {
              const st = platformStats.get(plat) || { count: 0, total: 0 };
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter((prev) => (prev === plat ? 'ALL' : plat))}
                  className={`text-left rounded-2xl border p-4 transition-colors ${
                    platformFilter === plat
                      ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)]'
                      : 'border-[var(--capy-border)] bg-[var(--capy-surface)] hover:bg-[var(--capy-surface-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{plat}</span>
                    <ShoppingBag className="w-3.5 h-3.5 text-[var(--capy-text-muted)]" />
                  </div>
                  <p className="mt-1.5 text-lg font-bold font-mono-num">{formatPHP(st.total)}</p>
                  <p className="text-[11px] text-[var(--capy-text-muted)]">{st.count} orders logged</p>
                </button>
              );
            })}
          </div>

          {/* Custom Platform Manager & Filter Bar */}
          <div className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlatformFilter('ALL')}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                    platformFilter === 'ALL'
                      ? 'bg-[var(--capy-accent)] text-white'
                      : 'bg-[var(--capy-surface-muted)] text-[var(--capy-text)]'
                  }`}
                >
                  All Platforms
                </button>
                {allPlatforms
                  .filter((p) => p !== 'In-Store')
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatformFilter(p)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                        platformFilter === p
                          ? 'bg-[var(--capy-accent)] text-white'
                          : 'bg-[var(--capy-surface-muted)] text-[var(--capy-text)]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newPlatformName.trim()) return;
                  await addCustomPlatform(newPlatformName);
                  setNewPlatformName('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.platform}
                  value={newPlatformName}
                  onChange={(e) => setNewPlatformName(e.target.value)}
                  placeholder="Add custom shop (e.g. Shein)"
                  className="min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                >
                  Add Shop
                </button>
              </form>
            </div>

            {(workspace.customPlatforms || []).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--capy-text-muted)]">
                <span>Custom platforms:</span>
                {(workspace.customPlatforms || []).map((cp) => (
                  <button
                    key={cp}
                    type="button"
                    onClick={() => removeCustomPlatform(cp)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--capy-border)] hover:text-rose-600"
                  >
                    <span>{cp}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}

            {/* Orders Table / List */}
            {onlineOrders.length === 0 ? (
              <p className="text-sm text-[var(--capy-text-muted)] py-8 text-center">
                No online orders logged for this filter yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)]">
                {onlineOrders.map((order) => (
                  <div key={order.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{order.merchant}</p>
                      <p className="text-xs text-[var(--capy-text-muted)] truncate">
                        {order.platform} · Method: {order.paymentMethod.toUpperCase()} ({order.sourceLabel}) · {order.dateISO.replace('T', ' ')}
                        {order.isForSomeoneElse ? ` · For ${order.borrowerName}` : ''}
                      </p>
                    </div>
                    <span className="text-sm font-bold font-mono-num shrink-0">{formatPHP(order.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Credit Card Detail Modal */}
      {selectedCardId && (() => {
        const summary = cardSummaries.find((s) => s.card.id === selectedCardId);
        if (!summary) return null;
        const { card } = summary;
        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedCardId(null);
            }}
          >
            <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-5 shadow-2xl">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className="w-12 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold font-mono-num shrink-0"
                    style={{ backgroundColor: card.accentColor || '#3F624D' }}
                  >
                    {card.last4 || 'CARD'}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold tracking-tight truncate">
                      {card.bankName} {card.cardName}
                    </h2>
                    <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                      SOA: Every {card.soaDay}th · Due: Every {card.dueDay}th · Limit {formatPHP(card.totalLimit)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCardId(null)}
                  aria-label="Close card details"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)] shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Actions & Cutoff Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                  {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => updateCardCutoff(card.id, cycle)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        card.cutoffAssignment === cycle
                          ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                          : 'text-[var(--capy-text-muted)]'
                      }`}
                    >
                      {cycle} Cutoff
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPayModalCardId(card.id);
                    setPayAmount(String(Math.round(summary.monthlyDueRemaining)));
                    setPayAccountId(accounts[0]?.id || '');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  Pay Statement
                </button>

                <button
                  type="button"
                  onClick={() => openInstModal(card.id)}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                >
                  + Installment
                </button>

                <button
                  type="button"
                  onClick={() => openCardModal(card)}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCreditCard(card.id);
                    setSelectedCardId(null);
                  }}
                  aria-label={`Delete ${card.cardName}`}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Statement & Limit Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
                <div>
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Available Credit</span>
                  <span className="text-base font-bold font-mono-num">{formatPHP(summary.availableCredit)}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Total Statement Due</span>
                  <span className="text-base font-bold font-mono-num">{formatPHP(summary.monthlyDueRemaining)}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">My Share</span>
                  <span className="text-base font-bold font-mono-num text-rose-700 dark:text-rose-400">
                    {formatPHP(summary.myShareDue)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Others’ Share</span>
                  <span className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
                    {formatPHP(summary.othersShareDue)}
                  </span>
                </div>
              </div>

              {/* Utilization Progress */}
              <div className="space-y-1">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--capy-text-muted)]">
                  <span>
                    Installments Principal: <strong className="font-mono-num text-[var(--capy-text)]">{formatPHP(summary.remainingInstallmentPrincipal)}</strong> · Unbilled Charges: <strong className="font-mono-num text-[var(--capy-text)]">{formatPHP(summary.unbilledChargesTotal)}</strong>
                  </span>
                  <span className="font-mono-num">{summary.utilizationPct.toFixed(1)}% used</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${summary.utilizationPct}%`,
                      backgroundColor: summary.utilizationPct > 80 ? '#DC2626' : card.accentColor || '#3F624D',
                    }}
                  />
                </div>
              </div>

              {/* Ongoing Installments */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                  Ongoing Installments ({summary.activeInstallments.length})
                </h3>
                {summary.activeInstallments.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-2">
                    No active installment plans on this card.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.activeInstallments.map((inst: Installment) => {
                      const effectiveCutoff =
                        inst.cutoffOverride === 'card_default' ? card.cutoffAssignment : inst.cutoffOverride;
                      return (
                        <div
                          key={inst.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold">{inst.itemName}</span>
                              <span className="text-xs text-[var(--capy-text-muted)]">
                                · {inst.isBorrowed ? `Borrowed by ${inst.borrowerName || 'Someone'}` : 'Mine'}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                              {inst.merchant} · Term {inst.paidTerms}/{inst.totalTerms} · {effectiveCutoff} Cutoff · Total {formatPHP(inst.totalAmount)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-sm font-bold font-mono-num mr-1">
                              {formatPHP(inst.monthlyAmortization)}/mo
                            </span>

                            {inst.isBorrowed && (
                              <button
                                type="button"
                                onClick={() => toggleInstallmentBorrowerPaid(inst.id)}
                                className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-medium border transition-colors ${
                                  inst.borrowerPaidCurrentMonth
                                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--capy-border)] text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{inst.borrowerPaidCurrentMonth ? 'Borrower Paid' : 'Mark Paid'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => advanceInstallmentTerm(inst.id)}
                              className="min-h-[34px] px-2.5 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                            >
                              +1 Term
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteInstallment(inst.id)}
                              aria-label={`Delete ${inst.itemName}`}
                              className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Shared Card Swipes */}
              {summary.cardTransactions.some((t) => t.isForSomeoneElse) && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Shared Card Swipes
                  </h3>
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.cardTransactions
                      .filter((t) => t.isForSomeoneElse)
                      .map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold">{tx.merchant}</span>
                            <span className="text-[var(--capy-text-muted)]">
                              {' '}
                              · For {tx.borrowerName} · {tx.dateISO.slice(0, 10)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num font-bold">{formatPHP(tx.amount)}</span>
                            <button
                              type="button"
                              onClick={() => toggleTransactionBorrowerSettled(tx.id)}
                              className={`px-2.5 py-1 rounded-lg border font-medium ${
                                tx.borrowerSettled
                                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                  : 'border-[var(--capy-border)] text-[var(--capy-text-muted)]'
                              }`}
                            >
                              {tx.borrowerSettled ? 'Settled' : 'Collect'}
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Card Transactions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                  Card Transactions ({summary.cardTransactions.length})
                </h3>
                {summary.cardTransactions.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-2">
                    No card charges or payments logged for this card yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.cardTransactions.map((tx) => (
                      <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{tx.merchant}</p>
                          <p className="text-[var(--capy-text-muted)] truncate">
                            {tx.dateISO.replace('T', ' ')} · {tx.category} · {tx.platform}
                            {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num font-bold shrink-0 ${
                            tx.type === 'payment' ? 'text-emerald-700 dark:text-emerald-400' : ''
                          }`}
                        >
                          {tx.type === 'payment' ? 'Paid ' : ''}
                          {formatPHP(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Credit Card Modal */}
      {showCardModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{editingCard ? 'Edit Credit Card' : 'Add Credit Card'}</h3>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Bank</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.bankName}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="BPI, UnionBank, RCBC"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Card Name</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.cardName}
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Rewards Mastercard"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Total Limit (₱)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={totalLimit}
                    onChange={(e) => setTotalLimit(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Last 4 Digits</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value)}
                    placeholder="4821"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">SOA Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={soaDay}
                    onChange={(e) => setSoaDay(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Due Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Salary Cutoff</label>
                  <select
                    value={cutoffAssignment}
                    onChange={(e) => setCutoffAssignment(e.target.value as CutoffCycle)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="15th">15th Cutoff</option>
                    <option value="30th">30th Cutoff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Card Color</label>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-full h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-1 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCardModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Installment Modal */}
      {showInstModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Add Installment Plan</h3>
              <button
                type="button"
                onClick={() => setShowInstModal(false)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInstallment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.itemName}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. iPhone 16 Pro"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Merchant</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="Power Mac Center / Abenson"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Total Amount (₱)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={totalAmount}
                    onChange={(e) => {
                      setTotalAmount(e.target.value);
                      const t = parseInt(totalTerms, 10) || 1;
                      setMonthlyAmort(((parseFloat(e.target.value) || 0) / t).toFixed(2));
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Monthly Amort (₱)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={monthlyAmort}
                    onChange={(e) => setMonthlyAmort(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Total Terms</label>
                  <select
                    value={totalTerms}
                    onChange={(e) => {
                      setTotalTerms(e.target.value);
                      const t = parseInt(e.target.value, 10) || 1;
                      if (totalAmount) {
                        setMonthlyAmort(((parseFloat(totalAmount) || 0) / t).toFixed(2));
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-2 text-sm font-mono-num"
                  >
                    {[3, 6, 9, 12, 18, 24, 36].map((n) => (
                      <option key={n} value={n}>
                        {n} mos
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Paid Terms</label>
                  <input
                    type="number"
                    min="0"
                    max={totalTerms}
                    value={paidTerms}
                    onChange={(e) => setPaidTerms(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Cutoff</label>
                  <select
                    value={cutoffOverride}
                    onChange={(e) => setCutoffOverride(e.target.value as 'card_default' | CutoffCycle)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-2 text-xs"
                  >
                    <option value="card_default">Card Default</option>
                    <option value="15th">15th</option>
                    <option value="30th">30th</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>

              <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Users className="w-4 h-4 text-[var(--capy-accent)]" />
                    <span>Borrowed by Someone Else?</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isBorrowed}
                    onChange={(e) => setIsBorrowed(e.target.checked)}
                    className="w-5 h-5 accent-[var(--capy-accent)]"
                  />
                </label>
                {isBorrowed && (
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.borrowerName}
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    placeholder="Borrower name (e.g. Ate Marga)"
                    className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm"
                  />
                )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInstModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Add Installment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Statement Modal */}
      {payModalCardId && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Pay Credit Card Statement</h3>
              <button
                type="button"
                onClick={() => setPayModalCardId(null)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePayStatement} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Amount to Pay (₱)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Deduct From Wallet / Bank
                </label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatPHP(acc.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPayModalCardId(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
