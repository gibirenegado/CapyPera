import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard as CardIcon,
  HandCoins,
  Layers,
  MoonStar,
  Plus,
  Receipt,
  ShoppingBag,
  Smartphone,
  SunMedium,
  Sunrise,
  Wallet,
  X,
} from 'lucide-react';
import { CardNetworkMark, getCardNetworkLabel, inferCardNetwork } from './CardNetworkMark';
import { CategoryIconTile, getGreetingInfo, VIVID_CHART_COLORS } from './CategoryIconTile';
import { matchPhAccountDesign, matchPhCreditCardDesign } from '../lib/phCardCatalog';
import type { QuickAddEntryMode } from './QuickAddModal';
import { TransactionHistoryModal } from './TransactionHistoryModal';
import { WithdrawToCashModal } from './WithdrawToCashModal';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../context/FinanceContext';
import {
  computeBorrowedDebtTotals,
  computeCardSummaries,
  computeCutoffBreakdown,
  computeNetLiquidCash,
  computePautangTotals,
  formatMonthLabel,
  formatOrdinalDay,
  formatPHP,
  formatShortDate,
  getCardDueCountdown,
  getCurrentMonthKey,
  inferUpcomingCutoff,
  shiftMonthKey,
} from '../lib/financeMath';
import type { ActiveTab, CutoffCycle, ExpensesSubTab } from '../types/finance';

interface DashboardViewProps {
  onNavigate: (tab: ActiveTab, subTab?: ExpensesSubTab) => void;
  onQuickAdd: (mode?: QuickAddEntryMode) => void;
  onOpenDeposit: (accountId?: string) => void;
  onOpenCardExpense?: (cardId?: string) => void;
  onOpenTransfer?: (fromId?: string) => void;
}

const CHART_COLORS = VIVID_CHART_COLORS;

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onQuickAdd,
  onOpenDeposit,
  onOpenCardExpense,
  onOpenTransfer,
}) => {
  const {
    workspace,
    accounts,
    creditCards,
    installments,
    transactions,
    recurringBills,
    pautang,
    borrowedDebts,
    payCreditCardStatement,
    toggleTransactionBorrowerSettled,
    toggleInstallmentBorrowerPaid,
  } = useFinance();

  const [selectedCutoffTab, setSelectedCutoffTab] = useState<CutoffCycle>(() => inferUpcomingCutoff());
  const [cutoffMonth, setCutoffMonth] = useState<string>(() => getCurrentMonthKey());
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawInitialAccountId, setWithdrawInitialAccountId] = useState<string | undefined>(undefined);

  // Unified Swipeable Hero & In-Place Vertical Decks State
  // Horizontal: 0 = balance, 1 = credit, 2 = collectibles (utang)
  // Vertical per view: 0 = Overview card, 1..N = individual account/card/utang cards
  const [heroSlideIndex, setHeroSlideIndex] = useState<number>(0);
  const [balanceDeckIdx, setBalanceDeckIdx] = useState<number>(0);
  const [creditDeckIdx, setCreditDeckIdx] = useState<number>(0);
  const [utangDeckIdx, setUtangDeckIdx] = useState<number>(0);

  const heroSwipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  // Cutoff Card Dues Pop-out Window State
  const [showCutoffDuesModal, setShowCutoffDuesModal] = useState(false);
  const [quickPayAccountId, setQuickPayAccountId] = useState<string>('');
  const [customPayCardId, setCustomPayCardId] = useState<string | null>(null);
  const [customPayAmount, setCustomPayAmount] = useState('');
  const [customPayAccountId, setCustomPayAccountId] = useState('');
  const [customPaySoaMonth, setCustomPaySoaMonth] = useState('');
  const [payingCardBusyId, setPayingCardBusyId] = useState<string | null>(null);

  const curMonth = getCurrentMonthKey();

  const netLiquidCash = useMemo(() => computeNetLiquidCash(accounts), [accounts]);
  const cardSummaries = useMemo(
    () => computeCardSummaries(creditCards, installments, transactions, curMonth, recurringBills),
    [creditCards, installments, transactions, curMonth, recurringBills]
  );

  const cutoffCardSummaries = useMemo(
    () =>
      cutoffMonth === curMonth
        ? cardSummaries
        : computeCardSummaries(creditCards, installments, transactions, cutoffMonth, recurringBills),
    [cutoffMonth, curMonth, cardSummaries, creditCards, installments, transactions, recurringBills]
  );

  const cutoff15 = useMemo(
    () => computeCutoffBreakdown('15th', workspace, cutoffCardSummaries, recurringBills, cutoffMonth),
    [workspace, cutoffCardSummaries, recurringBills, cutoffMonth]
  );
  const cutoff30 = useMemo(
    () => computeCutoffBreakdown('30th', workspace, cutoffCardSummaries, recurringBills, cutoffMonth),
    [workspace, cutoffCardSummaries, recurringBills, cutoffMonth]
  );
  const activeCutoff = selectedCutoffTab === '15th' ? cutoff15 : cutoff30;

  const pautangTotals = useMemo(() => computePautangTotals(pautang), [pautang]);
  const borrowedTotals = useMemo(() => computeBorrowedDebtTotals(borrowedDebts), [borrowedDebts]);

  const creditTotals = useMemo(() => {
    const limit = cardSummaries.reduce((s, c) => s + c.card.totalLimit, 0);
    const used = cardSummaries.reduce((s, c) => s + c.totalUsed, 0);
    const available = cardSummaries.reduce((s, c) => s + c.availableCredit, 0);
    const myDue = cardSummaries.reduce((s, c) => s + c.myShareDue, 0);
    const borrowerDue = cardSummaries.reduce((s, c) => s + c.othersShareDue, 0);
    return { limit, used, available, myDue, borrowerDue };
  }, [cardSummaries]);

  // Analytics 1: Expenses by Category (Current Month)
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'income' || tx.type === 'payment' || tx.type === 'transfer') continue;
      if (tx.dateISO.slice(0, 7) !== curMonth) continue;
      map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
    }
    for (const inst of installments) {
      if (inst.paidTerms < inst.totalTerms) {
        map.set('Installments', (map.get('Installments') || 0) + inst.monthlyAmortization);
      }
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [transactions, installments, curMonth]);

  // Analytics 2: Online Shopping Platforms
  const platformData = useMemo(() => {
    const platforms = ['TikTok Shop', 'Shopee', 'Lazada', 'Pinduoduo', ...(workspace.customPlatforms || [])];
    const map = new Map<string, number>();
    platforms.forEach((p) => map.set(p, 0));

    for (const tx of transactions) {
      if (tx.type === 'income' || tx.type === 'payment' || tx.type === 'transfer') continue;
      if (tx.platform && tx.platform !== 'In-Store') {
        map.set(tx.platform, (map.get(tx.platform) || 0) + tx.amount);
      }
    }
    return Array.from(map.entries())
      .map(([name, amount]) => ({ name, amount: Math.round(amount) }))
      .filter((d) => d.amount > 0 || ['TikTok Shop', 'Shopee', 'Lazada', 'Pinduoduo'].includes(d.name));
  }, [transactions, workspace.customPlatforms]);

  // Analytics 3: Monthly Cash Flow (last 3 months)
  const monthlyCashFlow = useMemo(() => {
    const months = new Map<string, { month: string; income: number; spending: number }>();
    for (const tx of transactions) {
      const mKey = tx.dateISO.slice(0, 7);
      if (!mKey || mKey.length !== 7) continue;
      const entry = months.get(mKey) || { month: mKey, income: 0, spending: 0 };
      if (tx.type === 'income') {
        entry.income += tx.amount;
      } else if (tx.type === 'expense' || tx.type === 'card_charge') {
        entry.spending += tx.amount;
      }
      months.set(mKey, entry);
    }
    return Array.from(months.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-4);
  }, [transactions]);

  const [clockTick, setClockTick] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const { greeting, dateLabel, period } = useMemo(
    () => getGreetingInfo(new Date(clockTick)),
    [clockTick]
  );
  const categoryTotal = useMemo(
    () => categoryData.reduce((s, c) => s + c.value, 0),
    [categoryData]
  );

  // Accounts Deck Dataset (0 = Overview, 1..N = E-Wallet -> Bank -> Cash)
  const sortedDeckAccounts = useMemo(() => {
    const orderRank: Record<string, number> = { ewallet: 0, bank: 1, cash: 2 };
    return [...accounts].sort((a, b) => (orderRank[a.type] ?? 3) - (orderRank[b.type] ?? 3));
  }, [accounts]);

  const safeBalanceDeckIdx = Math.min(balanceDeckIdx, sortedDeckAccounts.length);
  const activeDeckAccount =
    safeBalanceDeckIdx > 0 ? sortedDeckAccounts[safeBalanceDeckIdx - 1] ?? null : null;

  // Credit Cards Deck Dataset (0 = Overview, 1..M = Credit Cards)
  const safeCreditDeckIdx = Math.min(creditDeckIdx, cardSummaries.length);
  const activeDeckCardSummary =
    safeCreditDeckIdx > 0 ? cardSummaries[safeCreditDeckIdx - 1] ?? null : null;

  // Collectibles & Utang Deck Dataset
  type CollectibleDeckCard =
    | {
        id: string;
        kind: 'pautang';
        title: string;
        subtitle: string;
        amount: number;
        total: number;
        paid: number;
        dueLabel: string;
        statusLabel: string;
        isSettled: boolean;
        notes: string;
      }
    | {
        id: string;
        kind: 'card_share';
        sourceKind: 'tx' | 'inst';
        sourceId: string;
        title: string;
        subtitle: string;
        amount: number;
        total: number;
        paid: number;
        dueLabel: string;
        statusLabel: string;
        isSettled: boolean;
        notes: string;
      }
    | {
        id: string;
        kind: 'utang';
        title: string;
        subtitle: string;
        amount: number;
        total: number;
        paid: number;
        dueLabel: string;
        statusLabel: string;
        isSettled: boolean;
        notes: string;
      };

  const collectibleDeckItems = useMemo<CollectibleDeckCard[]>(() => {
    const items: CollectibleDeckCard[] = [];

    for (const p of pautang) {
      const rem = Math.max(0, p.amountLent - p.amountPaid);
      items.push({
        id: `p-${p.id}`,
        kind: 'pautang',
        title: p.borrowerName,
        subtitle: `Pautang · From ${p.sourceLabel || 'Wallet'}`,
        amount: rem,
        total: p.amountLent,
        paid: p.amountPaid,
        dueLabel: `Planned pay ${p.plannedPaymentDate || 'TBD'}`,
        statusLabel: p.status === 'paid' ? 'Paid' : p.status === 'partial' ? 'Partial' : 'Unpaid',
        isSettled: p.status === 'paid',
        notes: p.notes || '',
      });
    }

    for (const tx of transactions) {
      if (!tx.isForSomeoneElse) continue;
      items.push({
        id: `tx-${tx.id}`,
        kind: 'card_share',
        sourceKind: 'tx',
        sourceId: tx.id,
        title: tx.borrowerName || 'Shared Swipe',
        subtitle: `Card Share · ${tx.merchant} (${tx.sourceLabel})`,
        amount: tx.borrowerSettled ? 0 : tx.amount,
        total: tx.amount,
        paid: tx.borrowerSettled ? tx.amount : 0,
        dueLabel: `Swiped ${tx.dateISO.slice(0, 10)}`,
        statusLabel: tx.borrowerSettled ? 'Collected' : 'To Collect',
        isSettled: Boolean(tx.borrowerSettled),
        notes: tx.notes || '',
      });
    }

    for (const inst of installments) {
      if (!inst.isBorrowed || inst.paidTerms >= inst.totalTerms) continue;
      items.push({
        id: `inst-${inst.id}`,
        kind: 'card_share',
        sourceKind: 'inst',
        sourceId: inst.id,
        title: inst.borrowerName || 'Shared Installment',
        subtitle: `${inst.itemName} · ${inst.paidTerms}/${inst.totalTerms} mos`,
        amount: inst.borrowerPaidCurrentMonth ? 0 : inst.monthlyAmortization,
        total: inst.monthlyAmortization,
        paid: inst.borrowerPaidCurrentMonth ? inst.monthlyAmortization : 0,
        dueLabel: `This month's share`,
        statusLabel: inst.borrowerPaidCurrentMonth ? 'Collected' : 'Due this cycle',
        isSettled: Boolean(inst.borrowerPaidCurrentMonth),
        notes: `${inst.merchant} installment`,
      });
    }

    for (const d of borrowedDebts) {
      const rem = Math.max(0, d.amountBorrowed - d.amountRepaid);
      items.push({
        id: `utang-${d.id}`,
        kind: 'utang',
        title: d.lenderName,
        subtitle: `Utang Owed · ${d.depositLabel || 'Direct'}`,
        amount: rem,
        total: d.amountBorrowed,
        paid: d.amountRepaid,
        dueLabel: `Due ${d.dueDate || 'TBD'}`,
        statusLabel: d.status === 'paid' ? 'Paid' : d.status === 'partial' ? 'Partial' : 'Unpaid',
        isSettled: d.status === 'paid',
        notes: d.notes || '',
      });
    }

    return items;
  }, [pautang, transactions, installments, borrowedDebts]);

  const safeUtangDeckIdx = Math.min(utangDeckIdx, collectibleDeckItems.length);
  const activeUtangItem =
    safeUtangDeckIdx > 0 ? collectibleDeckItems[safeUtangDeckIdx - 1] ?? null : null;

  const heroSlides = [
    { id: 'balance', label: 'Balance' },
    { id: 'credit', label: 'Credit Cards' },
    { id: 'collectibles', label: 'Utang & Collectibles' },
  ] as const;

  const currentHeroType = heroSlides[heroSlideIndex]?.id ?? 'balance';

  const activeDeckCount =
    currentHeroType === 'balance'
      ? sortedDeckAccounts.length
      : currentHeroType === 'credit'
        ? cardSummaries.length
        : collectibleDeckItems.length;

  const activeVerticalIdx =
    currentHeroType === 'balance'
      ? safeBalanceDeckIdx
      : currentHeroType === 'credit'
        ? safeCreditDeckIdx
        : safeUtangDeckIdx;

  const switchHeroSlide = (updater: number | ((prev: number) => number)) => {
    setHeroSlideIndex((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    setBalanceDeckIdx(0);
    setCreditDeckIdx(0);
    setUtangDeckIdx(0);
  };

  const stepActiveDeck = (delta: number) => {
    const totalPositions = activeDeckCount + 1; // 0 = overview, 1..N = cards
    if (totalPositions <= 1) return;
    if (currentHeroType === 'balance') {
      setBalanceDeckIdx((prev) => (prev + delta + totalPositions) % totalPositions);
    } else if (currentHeroType === 'credit') {
      setCreditDeckIdx((prev) => (prev + delta + totalPositions) % totalPositions);
    } else {
      setUtangDeckIdx((prev) => (prev + delta + totalPositions) % totalPositions);
    }
  };

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const isInnerControl = Boolean(target.closest('[data-deck-control="true"], button, a, input, select'));
    heroSwipeStartRef.current = { x: e.clientX, y: e.clientY, ignore: isInnerControl };
  };

  const handleHeroPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = heroSwipeStartRef.current;
    heroSwipeStartRef.current = null;
    if (!start || start.ignore) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    // Horizontal swipe: left (dx < 0) -> Credit Cards, right (dx > 0) -> Utang & Collectibles
    if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        switchHeroSlide((prev) => (prev + 1) % 3);
      } else {
        switchHeroSlide((prev) => (prev + 2) % 3);
      }
      return;
    }

    // Vertical swipe on the same view flips through that view's card deck (up = next, down = prev)
    if (Math.abs(dy) >= 26 && Math.abs(dy) > Math.abs(dx)) {
      stepActiveDeck(dy < 0 ? 1 : -1);
    }
  };

  type ContextualRecentItem = {
    id: string;
    title: string;
    subtitle: string;
    amount: number;
    prefix: '+' | '-' | '⇄ ' | '';
    tone: 'positive' | 'negative' | 'transfer' | 'neutral';
    tx?: (typeof transactions)[number];
    fallbackIcon: 'hand' | 'debt' | 'card' | 'wallet';
  };

  const contextualRecent = useMemo<{
    heading: string;
    ctaLabel: string;
    onCta: () => void;
    items: ContextualRecentItem[];
  }>(() => {
    const toTxItem = (tx: (typeof transactions)[number]): ContextualRecentItem => {
      const isDeposit = tx.type === 'income';
      const isTransfer = tx.type === 'transfer';
      const isWithdrawal = tx.category === 'Cash Withdrawal';
      return {
        id: tx.id,
        title: isDeposit
          ? `Deposit · ${tx.merchant}`
          : isTransfer
            ? `Transfer · ${tx.merchant}`
            : isWithdrawal
              ? `Withdraw · ${tx.merchant}`
              : tx.merchant,
        subtitle: `${tx.dateISO.replace('T', ' ')} · ${tx.sourceLabel}${
          tx.isForSomeoneElse && tx.borrowerName ? ` · For ${tx.borrowerName}` : ''
        }`,
        amount: tx.amount,
        prefix: isDeposit ? '+' : isWithdrawal || isTransfer ? '⇄ ' : '-',
        tone: isDeposit
          ? 'positive'
          : isTransfer
            ? 'transfer'
            : isWithdrawal
              ? 'negative'
              : 'neutral',
        tx,
        fallbackIcon: 'wallet',
      };
    };

    if (currentHeroType === 'balance') {
      const filtered = activeDeckAccount
        ? transactions.filter(
            (tx) =>
              tx.sourceId === activeDeckAccount.id ||
              (tx.type === 'transfer' && tx.targetLabel === activeDeckAccount.name)
          )
        : transactions.filter(
            (tx) =>
              tx.paymentMethod === 'ewallet' ||
              tx.paymentMethod === 'bank' ||
              tx.paymentMethod === 'cash' ||
              tx.paymentMethod === 'cod' ||
              tx.type === 'income' ||
              tx.type === 'transfer' ||
              tx.category === 'Cash Withdrawal' ||
              tx.category === 'Credit Card Payment'
          );
      return {
        heading: activeDeckAccount
          ? `${activeDeckAccount.name} · Recent`
          : 'Recent Wallet & Bank Activity',
        ctaLabel: 'View All ›',
        onCta: () => setShowHistoryModal(true),
        items: filtered.slice(0, 5).map(toTxItem),
      };
    }

    if (currentHeroType === 'credit') {
      const filtered = activeDeckCardSummary
        ? transactions.filter((tx) => tx.sourceId === activeDeckCardSummary.card.id)
        : transactions.filter(
            (tx) =>
              tx.paymentMethod === 'credit_card' ||
              tx.type === 'card_charge' ||
              tx.category === 'Credit Card Payment'
          );
      return {
        heading: activeDeckCardSummary
          ? `${activeDeckCardSummary.card.bankName} ${activeDeckCardSummary.card.cardName} · Recent`
          : 'Recent Credit Card Activity',
        ctaLabel: 'View All ›',
        onCta: () => setShowHistoryModal(true),
        items: filtered.slice(0, 5).map(toTxItem),
      };
    }

    // Collectibles & Utang view
    const utangItems: Array<ContextualRecentItem & { sortKey: string }> = [];

    for (const tx of transactions) {
      const isUtangTx =
        tx.isForSomeoneElse ||
        tx.category === 'Pautang' ||
        tx.category === 'Pautang Repayment' ||
        tx.category === 'Utang Repayment' ||
        (tx.type === 'income' && tx.category === 'Borrowed');
      if (!isUtangTx) continue;
      utangItems.push({
        ...toTxItem(tx),
        sortKey: tx.dateISO,
      });
    }

    for (const p of pautang) {
      const remaining = Math.max(0, p.amountLent - p.amountPaid);
      utangItems.push({
        id: `pau-rec-${p.id}`,
        title: `Pautang · ${p.borrowerName}`,
        subtitle: `${p.dateLent} · ${
          p.status === 'paid' ? 'Fully Paid' : `To collect · Due ${p.plannedPaymentDate || 'TBD'}`
        }`,
        amount: p.status === 'paid' ? p.amountLent : remaining,
        prefix: p.status === 'paid' ? '+' : '',
        tone: p.status === 'paid' ? 'positive' : 'neutral',
        fallbackIcon: 'hand',
        sortKey: p.dateLent || '0000-00-00',
      });
    }

    for (const d of borrowedDebts) {
      const remaining = Math.max(0, d.amountBorrowed - d.amountRepaid);
      utangItems.push({
        id: `debt-rec-${d.id}`,
        title: `Utang · ${d.lenderName}`,
        subtitle: `${d.dateBorrowed} · ${
          d.status === 'paid' ? 'Repaid' : `Owed · Due ${d.dueDate || 'TBD'}`
        }`,
        amount: d.status === 'paid' ? d.amountBorrowed : remaining,
        prefix: d.status === 'paid' ? '' : '-',
        tone: d.status === 'paid' ? 'positive' : 'negative',
        fallbackIcon: 'debt',
        sortKey: d.dateBorrowed || '0000-00-00',
      });
    }

    utangItems.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

    const focusedUtangItems = activeUtangItem
      ? utangItems.filter((item) =>
          item.title.toLowerCase().includes(activeUtangItem.title.toLowerCase()) ||
          item.subtitle.toLowerCase().includes(activeUtangItem.title.toLowerCase())
        )
      : utangItems;

    return {
      heading: activeUtangItem
        ? `${activeUtangItem.title} · Utang Activity`
        : 'Recent Utang & Collectibles',
      ctaLabel: 'Manage Utang ›',
      onCta: () => onNavigate('expenses', 'pautang'),
      items: (focusedUtangItems.length > 0 ? focusedUtangItems : utangItems).slice(0, 5),
    };
  }, [
    currentHeroType,
    activeDeckAccount,
    activeDeckCardSummary,
    activeUtangItem,
    transactions,
    pautang,
    borrowedDebts,
    onNavigate,
  ]);

  const getHeroCardBackground = (): string | undefined => {
    if (currentHeroType === 'balance' && activeDeckAccount) {
      return matchPhAccountDesign(activeDeckAccount).gradient;
    }
    if (currentHeroType === 'credit' && activeDeckCardSummary) {
      return matchPhCreditCardDesign(
        activeDeckCardSummary.card.bankName,
        activeDeckCardSummary.card.cardName,
        activeDeckCardSummary.card.accentColor,
        activeDeckCardSummary.card.cardNetwork
      ).gradient;
    }
    if (currentHeroType === 'collectibles' && activeUtangItem) {
      if (activeUtangItem.kind === 'utang') {
        return 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)';
      }
      if (activeUtangItem.kind === 'card_share') {
        return 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)';
      }
      return 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)';
    }
    return undefined;
  };

  const heroCardBackgroundStyle = getHeroCardBackground();

  return (
    <div className="space-y-6 pb-8">
      {/* Minimal Greeting Header without Profile Pill */}
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
            {greeting}
          </h1>
          {period === 'morning' ? (
            <Sunrise className="w-5 h-5 text-amber-500 shrink-0" aria-label="Morning sun" />
          ) : period === 'afternoon' ? (
            <SunMedium className="w-5 h-5 text-orange-500 shrink-0" aria-label="Afternoon sun" />
          ) : (
            <MoonStar className="w-5 h-5 text-indigo-500 dark:text-amber-300 shrink-0" aria-label="Evening moon" />
          )}
        </div>
        <p className="text-xs text-[var(--capy-text-muted)] mt-0.5 truncate">
          {dateLabel}
        </p>
      </div>

      {/* Unified In-Place Swipeable Hero Deck + Context-Aware Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Column: Hero Deck Surface & Context Buttons Directly Below */}
        <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
          {/* Stacked In-Place Hero Deck Surface (Swipe Left = Credit, Swipe Right = Utang, Swipe Up/Down = Cards) */}
          <div className={`relative ${activeDeckCount > 0 ? 'pb-3.5' : ''}`}>
            {activeDeckCount > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-5 top-4 bottom-0 rounded-3xl bg-black/15 dark:bg-white/10"
              />
            )}
            {activeDeckCount > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2.5 top-2 bottom-1.5 rounded-3xl bg-black/20 dark:bg-white/15"
              />
            )}

            <div
              role="region"
              tabIndex={0}
              onPointerDown={handleHeroPointerDown}
              onPointerUp={handleHeroPointerUp}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  switchHeroSlide((prev) => (prev + 2) % 3);
                } else if (e.key === 'ArrowLeft') {
                  switchHeroSlide((prev) => (prev + 1) % 3);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  stepActiveDeck(-1);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  stepActiveDeck(1);
                }
              }}
              style={{
                touchAction: 'none',
                ...(heroCardBackgroundStyle ? { background: heroCardBackgroundStyle } : {}),
              }}
              aria-label={`${heroSlides[heroSlideIndex]?.label} deck. Swipe left for Credit Cards, swipe right for Utang, swipe up or down to flip cards.`}
              className={`relative select-none cursor-grab active:cursor-grabbing rounded-3xl p-4 sm:p-6 text-white overflow-hidden min-h-[clamp(14.75rem,38vw,17.25rem)] flex flex-col justify-between min-w-0 shadow-lg transition-all duration-300 ${
                heroCardBackgroundStyle
                  ? ''
                  : currentHeroType === 'balance'
                    ? 'fintech-hero-blue'
                    : currentHeroType === 'credit'
                      ? 'fintech-stat-green'
                      : 'fintech-stat-coral'
              }`}
            >
              <div className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -left-8 -bottom-12 w-32 h-32 rounded-full bg-white/10" />

              {/* VIEW 1: BALANCE & E-WALLET/BANK/CASH DECK */}
              {currentHeroType === 'balance' && !activeDeckAccount && (
                <>
                  <div className="relative flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white/80">
                        Available Balance · Overview
                      </p>
                      <p className="mt-1 fintech-hero-amount font-bold tracking-tight font-mono-num break-words">
                        {formatPHP(netLiquidCash)}
                      </p>
                    </div>
                    <div
                      aria-hidden="true"
                      className="w-10 h-7 rounded-md bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500 border border-amber-100/70 shadow-xs flex items-center justify-center shrink-0"
                    >
                      <div className="w-6 h-4 border border-amber-700/35 rounded-[3px] grid grid-cols-2" />
                    </div>
                  </div>

                  <div className="relative mt-4 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90 font-mono-num">
                      <span className="tracking-widest truncate">
                        •••• •••• •••• {String(sortedDeckAccounts.length).padStart(2, '0')}AC
                      </span>
                      <span className="text-[11px] font-sans font-semibold text-white/90 shrink-0">
                        {sortedDeckAccounts.length > 0
                          ? `Swipe ↑↓ · ${sortedDeckAccounts.length} accounts`
                          : 'Add an account in Wallets'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/20 text-[11px]">
                      <div className="min-w-0">
                        <span className="text-white/75 block">Cash</span>
                        <span className="font-semibold font-mono-num break-words">
                          {formatPHP(accounts.filter((a) => a.type === 'cash').reduce((s, a) => s + a.balance, 0), true)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">E-Wallets</span>
                        <span className="font-semibold font-mono-num break-words">
                          {formatPHP(accounts.filter((a) => a.type === 'ewallet').reduce((s, a) => s + a.balance, 0), true)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">Banks</span>
                        <span className="font-semibold font-mono-num break-words">
                          {formatPHP(accounts.filter((a) => a.type === 'bank').reduce((s, a) => s + a.balance, 0), true)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {currentHeroType === 'balance' && activeDeckAccount && (() => {
                const acc = activeDeckAccount;
                const TypeIcon = acc.type === 'ewallet' ? Smartphone : acc.type === 'bank' ? Building2 : Banknote;
                const accTxs = transactions.filter(
                  (tx) => tx.sourceId === acc.id || (tx.type === 'transfer' && tx.targetLabel === acc.name)
                );
                const totalIn = accTxs
                  .filter((tx) => tx.type === 'income' || (tx.type === 'transfer' && tx.sourceId !== acc.id))
                  .reduce((s, tx) => s + tx.amount, 0);
                const totalOut = accTxs
                  .filter((tx) => tx.category === 'Cash Withdrawal')
                  .reduce((s, tx) => s + tx.amount, 0);
                return (
                  <>
                    <div className="relative flex items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {acc.institution || (acc.type === 'ewallet' ? 'E-Wallet' : acc.type === 'bank' ? 'Bank' : 'Cash')}
                          {' · '}
                          {acc.type === 'ewallet' ? 'E-Wallet' : acc.type === 'bank' ? 'Bank Account' : 'Cash'}
                        </p>
                        <h3 className="text-lg sm:text-xl font-bold tracking-tight truncate mt-0.5">{acc.name}</h3>
                        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num tracking-tight break-words">
                          {formatPHP(acc.balance)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <span className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
                          <TypeIcon className="w-5 h-5 text-white" />
                        </span>
                        <span className="text-[11px] font-mono-num text-white/90">
                          {safeBalanceDeckIdx} / {sortedDeckAccounts.length}
                        </span>
                      </div>
                    </div>

                    <div className="relative mt-4 pt-3 border-t border-white/20 grid grid-cols-3 gap-2 text-[11px] min-w-0">
                      <div className="min-w-0">
                        <span className="text-white/75 block">Deposited</span>
                        <span className="font-semibold font-mono-num break-words">+{formatPHP(totalIn, true)}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">Withdrawn</span>
                        <span className="font-semibold font-mono-num break-words">-{formatPHP(totalOut, true)}</span>
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-white/75 block">Account</span>
                        <span className="font-semibold font-mono-num truncate block">
                          {acc.accountNumberLast4 ? `•••• ${acc.accountNumberLast4}` : 'Active'}
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* VIEW 2: CREDIT CARDS & HEALTH DECK */}
              {currentHeroType === 'credit' && !activeDeckCardSummary && (
                <>
                  <div className="relative flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white/85">
                        Total Available Credit · Overview
                      </p>
                      <p className="mt-1 fintech-hero-amount font-bold tracking-tight font-mono-num break-words">
                        {formatPHP(creditTotals.available)}
                      </p>
                    </div>
                    <span className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                      <CardIcon className="w-5 h-5 text-white" />
                    </span>
                  </div>

                  <div className="relative mt-4 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                      <span className="font-mono-num truncate">
                        {creditCards.length} Active {creditCards.length === 1 ? 'Card' : 'Cards'}
                      </span>
                      <span className="text-[11px] font-semibold text-white/90 shrink-0">
                        {cardSummaries.length > 0
                          ? `Swipe ↑↓ · ${cardSummaries.length} cards`
                          : 'Add a card in Wallets'}
                      </span>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-white/20">
                      <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-white transition-all"
                          style={{
                            width: `${creditTotals.limit > 0 ? Math.min(100, (creditTotals.used / creditTotals.limit) * 100) : 0}%`,
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-white/90">
                        <span className="min-w-0">
                          Used: <strong className="text-white font-mono-num">{formatPHP(creditTotals.used, true)}</strong>
                          {' · '}My Due: <strong className="text-white font-mono-num">{formatPHP(creditTotals.myDue, true)}</strong>
                        </span>
                        <span className="font-mono-num shrink-0">Limit {formatPHP(creditTotals.limit, true)}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {currentHeroType === 'credit' && activeDeckCardSummary && (() => {
                const s = activeDeckCardSummary;
                const netLabel = getCardNetworkLabel(inferCardNetwork(s.card.cardName, s.card.cardNetwork));
                const dueInfo = getCardDueCountdown(s.cycleInfo, s.monthlyDueRemaining);
                const dueLabel =
                  dueInfo.status === 'paid'
                    ? 'Settled for cycle'
                    : dueInfo.status === 'overdue'
                      ? `Overdue by ${Math.abs(dueInfo.daysUntilDue)}d`
                      : dueInfo.daysUntilDue === 0
                        ? 'Due today'
                        : `Due in ${dueInfo.daysUntilDue}d`;
                return (
                  <>
                    <div className="relative flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {s.card.bankName} · {netLabel} · {safeCreditDeckIdx}/{cardSummaries.length}
                        </p>
                        <h3 className="text-lg font-bold tracking-tight truncate">{s.card.cardName}</h3>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono-num text-white/90">
                          •••• {s.card.last4 || '0000'}
                        </span>
                        <CardNetworkMark
                          network={s.card.cardNetwork}
                          cardName={s.card.cardName}
                          size="sm"
                        />
                      </div>
                    </div>

                    <div className="relative mt-3 flex flex-wrap items-end justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] text-white/80">Statement Due Remaining</p>
                        <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight break-words">
                          {formatPHP(s.monthlyDueRemaining)}
                        </p>
                      </div>
                      <div className="text-right min-w-0">
                        <p className="text-[11px] font-semibold text-white">{dueLabel}</p>
                        <p className="text-[10px] font-mono-num text-white/80">
                          SOA {formatOrdinalDay(s.card.soaDay)} → Due {formatOrdinalDay(s.card.dueDay)} · {s.card.cutoffAssignment}
                        </p>
                      </div>
                    </div>

                    <div className="relative mt-3 space-y-2 pt-2.5 border-t border-white/20 min-w-0">
                      <div>
                        <div className="flex flex-wrap justify-between gap-1.5 text-[11px] text-white/90 mb-1">
                          <span>Regular Used {s.utilizationPct.toFixed(0)}%</span>
                          <span className="font-mono-num font-semibold text-white">
                            {formatPHP(s.availableCredit, true)} avail / {formatPHP(s.card.totalLimit, true)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${s.utilizationPct}%`,
                              backgroundColor: s.utilizationPct > 80 ? '#FCA5A5' : '#FFFFFF',
                            }}
                          />
                        </div>
                      </div>

                      {s.hasMadnessLimit && s.madnessLimit > 0 && (
                        <div>
                          <div className="flex flex-wrap justify-between gap-1.5 text-[11px] text-white/90 mb-1">
                            <span>Madness Used {s.madnessUtilizationPct.toFixed(0)}%</span>
                            <span className="font-mono-num font-semibold text-amber-200">
                              {formatPHP(s.madnessAvailable, true)} avail
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-300 transition-all"
                              style={{ width: `${s.madnessUtilizationPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/85 pt-0.5">
                        <span className="font-mono-num">My Share {formatPHP(s.myShareDue, true)}</span>
                        <span className="font-mono-num">Collectibles {formatPHP(s.othersShareDue, true)}</span>
                        <span className="font-mono-num">Plan {formatShortDate(s.cycleInfo.plannedPayDateISO)}</span>
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* VIEW 3: UTANG & COLLECTIBLES DECK */}
              {currentHeroType === 'collectibles' && !activeUtangItem && (
                <>
                  <div className="relative flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white/85">
                        Collectibles vs Utang · Overview
                      </p>
                      <p className="mt-1 fintech-hero-amount font-bold tracking-tight font-mono-num break-words">
                        {formatPHP(pautangTotals.outstanding + creditTotals.borrowerDue)}
                      </p>
                    </div>
                    <span className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                      <HandCoins className="w-5 h-5 text-white" />
                    </span>
                  </div>

                  <div className="relative mt-4 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                      <span className="font-mono-num truncate">
                        {collectibleDeckItems.filter((i) => !i.isSettled).length} open items
                      </span>
                      <span className="text-[11px] font-semibold text-white/90 shrink-0">
                        {collectibleDeckItems.length > 0
                          ? `Swipe ↑↓ · ${collectibleDeckItems.length} items`
                          : 'No collectibles or utang yet'}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-white/20 grid grid-cols-3 gap-2 text-[11px] text-white/95 min-w-0">
                      <div className="min-w-0">
                        <span className="text-white/75 block">Pautang</span>
                        <strong className="font-mono-num break-words">{formatPHP(pautangTotals.outstanding, true)}</strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">Card Share</span>
                        <strong className="font-mono-num break-words">{formatPHP(creditTotals.borrowerDue, true)}</strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">Utang Owed</span>
                        <strong className="font-mono-num break-words">{formatPHP(borrowedTotals.outstanding, true)}</strong>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {currentHeroType === 'collectibles' && activeUtangItem && (() => {
                const item = activeUtangItem;
                return (
                  <>
                    <div className="relative flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {item.subtitle}
                        </p>
                        <h3 className="text-lg sm:text-xl font-bold tracking-tight truncate mt-0.5">{item.title}</h3>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-2.5 py-0.5 rounded-xl bg-white/20 text-[11px] font-semibold">
                          {item.statusLabel}
                        </span>
                        <span className="text-[11px] font-mono-num text-white/90">
                          {safeUtangDeckIdx} / {collectibleDeckItems.length}
                        </span>
                      </div>
                    </div>

                    <div className="relative mt-3 min-w-0">
                      <p className="text-[11px] text-white/80">
                        {item.kind === 'utang' ? 'Remaining Owed' : 'Remaining to Collect'}
                      </p>
                      <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight break-words">
                        {formatPHP(item.amount)}
                      </p>
                    </div>

                    <div className="relative mt-4 pt-3 border-t border-white/20 grid grid-cols-3 gap-2 text-[11px] text-white/95 min-w-0">
                      <div className="min-w-0">
                        <span className="text-white/75 block">Total</span>
                        <strong className="font-mono-num break-words">{formatPHP(item.total, true)}</strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-white/75 block">Paid</span>
                        <strong className="font-mono-num break-words">{formatPHP(item.paid, true)}</strong>
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-white/75 block">Schedule</span>
                        <strong className="font-mono-num truncate block">{item.dueLabel}</strong>
                      </div>
                    </div>
                  </>
                );
              })()}
              {/* Subtle Footer Swipe Indicators & In-Card Deck Controls */}
              <div
                data-deck-control="true"
                className="relative mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-[10px] text-white/80"
              >
                <span className="truncate">
                  {heroSlideIndex === 0
                    ? '← Credit · Utang →'
                    : heroSlideIndex === 1
                      ? '← Utang · Balance →'
                      : '← Balance · Credit →'}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      data-deck-control="true"
                      aria-label={`Switch to ${slide.label}`}
                      onClick={() => switchHeroSlide(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        heroSlideIndex === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>

                {activeDeckCount > 0 ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-deck-control="true"
                      aria-label="Previous card in vertical deck"
                      onClick={() => stepActiveDeck(-1)}
                      className="w-6 h-6 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-deck-control="true"
                      aria-label="Next card in vertical deck"
                      onClick={() => stepActiveDeck(1)}
                      className="w-6 h-6 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="w-6 shrink-0" />
                )}
              </div>
            </div>
          </div>

          {/* Context-Aware Action Buttons Directly Below the Active Hero View */}
          {currentHeroType === 'balance' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => onQuickAdd('expense')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-600 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span>Add Expense</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDeposit(activeDeckAccount?.id)}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWithdrawInitialAccountId(
                    activeDeckAccount && activeDeckAccount.type !== 'cash'
                      ? activeDeckAccount.id
                      : undefined
                  );
                  setShowWithdrawModal(true);
                }}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface border-rose-200 dark:border-rose-900/60 hover:border-rose-500 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </span>
                <span>Withdraw</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenTransfer
                    ? onOpenTransfer(activeDeckAccount?.id)
                    : onNavigate('wallets')
                }
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-sky-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </span>
                <span>Transfer</span>
              </button>
            </div>
          )}

          {currentHeroType === 'credit' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onOpenCardExpense
                    ? onOpenCardExpense(activeDeckCardSummary?.card.id)
                    : onQuickAdd('expense')
                }
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-600 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span>Card Expense</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeDeckCardSummary) {
                    const s = activeDeckCardSummary;
                    setCutoffMonth(s.cycleInfo.cutoffMonthKey);
                    setSelectedCutoffTab(s.card.cutoffAssignment);
                    setCustomPayCardId(s.card.id);
                    setCustomPayAmount(String(Math.round(s.monthlyDueRemaining)));
                    setCustomPayAccountId(accounts[0]?.id || '');
                    setCustomPaySoaMonth(s.cycleInfo.soaMonthKey);
                  } else {
                    setCustomPayCardId(null);
                  }
                  setShowCutoffDuesModal(true);
                }}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CardIcon className="w-3.5 h-3.5" />
                </span>
                <span>Pay Card</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAdd('online')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-orange-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#F97316] text-white flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-3.5 h-3.5" />
                </span>
                <span>Online Order</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-[var(--capy-accent)] whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
                <span>Manage Cards</span>
              </button>
            </div>
          )}

          {currentHeroType === 'collectibles' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {activeUtangItem?.kind === 'card_share' ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeUtangItem.sourceKind === 'tx') {
                      toggleTransactionBorrowerSettled(activeUtangItem.sourceId);
                    } else {
                      toggleInstallmentBorrowerPaid(activeUtangItem.sourceId);
                    }
                  }}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-600 whitespace-nowrap"
                >
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </span>
                  <span>{activeUtangItem.isSettled ? 'Uncollect' : 'Collected'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('expenses', 'pautang')}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-600 whitespace-nowrap"
                >
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <HandCoins className="w-3.5 h-3.5" />
                  </span>
                  <span>Pautang</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('expenses', 'borrowed')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-rose-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#F97316] text-white flex items-center justify-center shrink-0">
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </span>
                <span>Utang Owed</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAdd('chooser')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-emerald-600 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span>Add Entry</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('expenses', 'bills')}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-3 rounded-2xl glass-surface text-xs sm:text-sm font-semibold hover:border-teal-500 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <Receipt className="w-3.5 h-3.5" />
                </span>
                <span>View Bills</span>
              </button>
            </div>
          )}
        </div>

        {/* Desktop Companion Panel: Quick Deck Jump & Active Card Details */}
        <div className="hidden lg:flex lg:col-span-5 flex-col gap-3 min-w-0">
          <div className="rounded-3xl glass-surface p-5 flex-1 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold tracking-tight truncate">
                      {currentHeroType === 'balance'
                        ? `Accounts Deck (${sortedDeckAccounts.length})`
                        : currentHeroType === 'credit'
                          ? `Credit Cards Deck (${cardSummaries.length})`
                          : `Utang & Collectibles (${collectibleDeckItems.length})`}
                    </h3>
                    <p className="text-[11px] text-[var(--capy-text-muted)] truncate">
                      Click any item or swipe ↑↓ on the card
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono-num text-[var(--capy-text-muted)] shrink-0">
                  {activeVerticalIdx === 0 ? 'Overview' : `${activeVerticalIdx}/${activeDeckCount}`}
                </span>
              </div>

              {/* Clickable Vertical Deck Jump List */}
              <div className="space-y-1.5 max-h-[208px] overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => {
                    if (currentHeroType === 'balance') setBalanceDeckIdx(0);
                    else if (currentHeroType === 'credit') setCreditDeckIdx(0);
                    else setUtangDeckIdx(0);
                  }}
                  className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs border transition-colors ${
                    activeVerticalIdx === 0
                      ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] font-semibold'
                      : 'border-[var(--capy-border)] bg-[var(--capy-bg)]/60 text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                  }`}
                >
                  <span className="truncate">
                    {currentHeroType === 'balance'
                      ? 'Total Available Balance'
                      : currentHeroType === 'credit'
                        ? 'Total Available Credit'
                        : 'Collectibles & Utang Summary'}
                  </span>
                  <span className="font-mono-num shrink-0">
                    {currentHeroType === 'balance'
                      ? formatPHP(netLiquidCash, true)
                      : currentHeroType === 'credit'
                        ? formatPHP(creditTotals.available, true)
                        : formatPHP(pautangTotals.outstanding + creditTotals.borrowerDue, true)}
                  </span>
                </button>

                {currentHeroType === 'balance' &&
                  sortedDeckAccounts.map((acc, i) => {
                    const idx = i + 1;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setBalanceDeckIdx(idx)}
                        className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs border transition-colors ${
                          safeBalanceDeckIdx === idx
                            ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-text)] font-semibold'
                            : 'border-[var(--capy-border)] bg-[var(--capy-bg)]/60 text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: matchPhAccountDesign(acc).primaryColor }}
                          />
                          <span className="truncate">{acc.name}</span>
                        </span>
                        <span className="font-mono-num shrink-0">{formatPHP(acc.balance, true)}</span>
                      </button>
                    );
                  })}

                {currentHeroType === 'credit' &&
                  cardSummaries.map((s, i) => {
                    const idx = i + 1;
                    return (
                      <button
                        key={s.card.id}
                        type="button"
                        onClick={() => setCreditDeckIdx(idx)}
                        className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs border transition-colors ${
                          safeCreditDeckIdx === idx
                            ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-text)] font-semibold'
                            : 'border-[var(--capy-border)] bg-[var(--capy-bg)]/60 text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: s.card.accentColor || '#3F624D' }}
                          />
                          <span className="truncate">
                            {s.card.bankName} {s.card.cardName}
                          </span>
                        </span>
                        <span className="font-mono-num shrink-0">{formatPHP(s.monthlyDueRemaining, true)}</span>
                      </button>
                    );
                  })}

                {currentHeroType === 'collectibles' &&
                  collectibleDeckItems.map((item, i) => {
                    const idx = i + 1;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setUtangDeckIdx(idx)}
                        className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs border transition-colors ${
                          safeUtangDeckIdx === idx
                            ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-text)] font-semibold'
                            : 'border-[var(--capy-border)] bg-[var(--capy-bg)]/60 text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        <span className="font-mono-num shrink-0">{formatPHP(item.amount, true)}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Active Card Contextual Snapshot */}
            <div className="pt-3 border-t border-[var(--capy-border)] text-xs min-w-0">
              {currentHeroType === 'balance' && activeDeckAccount ? (
                <div className="flex items-center justify-between gap-2 text-[var(--capy-text-muted)]">
                  <span className="truncate">
                    Focused: <strong className="text-[var(--capy-text)]">{activeDeckAccount.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('wallets')}
                    className="font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Wallets &rsaquo;
                  </button>
                </div>
              ) : currentHeroType === 'credit' && activeDeckCardSummary ? (
                <div className="flex items-center justify-between gap-2 text-[var(--capy-text-muted)]">
                  <span className="truncate">
                    Active Plans: <strong className="text-[var(--capy-text)]">{activeDeckCardSummary.activeInstallments.length}</strong>
                    {' · '}Plan Pay <strong className="text-[var(--capy-text)]">{formatShortDate(activeDeckCardSummary.cycleInfo.plannedPayDateISO)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('wallets')}
                    className="font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Cards &rsaquo;
                  </button>
                </div>
              ) : currentHeroType === 'collectibles' && activeUtangItem ? (
                <div className="flex items-center justify-between gap-2 text-[var(--capy-text-muted)]">
                  <span className="truncate">{activeUtangItem.notes || activeUtangItem.dueLabel}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('expenses', activeUtangItem.kind === 'utang' ? 'borrowed' : 'pautang')
                    }
                    className="font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Open &rsaquo;
                  </button>
                </div>
              ) : (
                <p className="text-[var(--capy-text-muted)]">
                  Swipe left for Credit Cards, right for Utang, or up and down directly on the card to flip through your deck.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Recent Transactions Directly Below Hero & Action Buttons */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-3.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {contextualRecent.heading}
            </h2>
            <p className="text-xs text-[var(--capy-text-muted)] truncate">
              {currentHeroType === 'balance'
                ? 'Showing e-wallet, bank & cash transactions'
                : currentHeroType === 'credit'
                  ? 'Showing credit card charges & payments'
                  : 'Showing pautang collectibles, card shares & utang'}
            </p>
          </div>
          <button
            type="button"
            onClick={contextualRecent.onCta}
            className="text-xs font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0"
          >
            {contextualRecent.ctaLabel}
          </button>
        </div>

        {contextualRecent.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-7 border border-dashed border-[var(--capy-border)] rounded-2xl text-center">
            <p className="text-xs text-[var(--capy-text-muted)]">
              No recent activity for this view yet.
            </p>
            <button
              type="button"
              onClick={() => onQuickAdd(currentHeroType === 'credit' ? 'expense' : 'chooser')}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Log First Entry
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {contextualRecent.items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--capy-border)]/80 bg-[var(--capy-bg)]/55 px-3.5 py-2.5 flex items-center justify-between gap-3 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {item.tx ? (
                    <CategoryIconTile tx={item.tx} size="sm" />
                  ) : (
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                        item.fallbackIcon === 'debt' ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    >
                      <HandCoins className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{item.title}</p>
                    <p className="text-[11px] text-[var(--capy-text-muted)] truncate">{item.subtitle}</p>
                  </div>
                </div>
                <span
                  className={`text-sm font-bold font-mono-num shrink-0 ${
                    item.tone === 'positive'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : item.tone === 'transfer'
                        ? 'text-sky-600 dark:text-sky-400'
                        : item.tone === 'negative'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[var(--capy-text)]'
                  }`}
                >
                  {item.prefix}
                  {formatPHP(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Compact Cutoff Breakdown (15th vs 30th) */}
      <section className="rounded-3xl glass-surface p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight">Cutoff Breakdown</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">
              {formatMonthLabel(cutoffMonth)} · Plan pay{' '}
              <strong className="text-[var(--capy-text)]">{formatShortDate(activeCutoff.plannedPayDateISO)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--capy-surface-muted)]">
              <button
                type="button"
                onClick={() => setCutoffMonth((m) => shiftMonthKey(m, -1))}
                aria-label="Previous payment month"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="month"
                aria-label="Cutoff payment month"
                value={cutoffMonth}
                onChange={(e) => {
                  if (e.target.value) setCutoffMonth(e.target.value);
                }}
                className="min-h-[32px] bg-transparent px-1.5 text-xs font-semibold font-mono-num text-[var(--capy-text)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCutoffMonth((m) => shiftMonthKey(m, 1))}
                aria-label="Next payment month"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--capy-surface-muted)]">
              {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setSelectedCutoffTab(cycle)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedCutoffTab === cycle
                      ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                      : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                  }`}
                >
                  {cycle}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomPayCardId(null);
                setShowCutoffDuesModal(true);
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              <CardIcon className="w-3.5 h-3.5" />
              <span>Dues ({activeCutoff.cutoffCardItems.length})</span>
            </button>
          </div>
        </div>

        {/* Budget Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--capy-text-muted)]">
            <span>
              Committed <strong className="font-mono-num text-[var(--capy-text)]">{formatPHP(activeCutoff.totalMyCommitted, true)}</strong> of{' '}
              <strong className="font-mono-num text-[var(--capy-text)]">{formatPHP(activeCutoff.budgetAllocation, true)}</strong>
            </span>
            <span className="font-mono-num font-semibold text-[var(--capy-text)]">
              {activeCutoff.budgetAllocation > 0
                ? `${Math.min(999, Math.round((activeCutoff.totalMyCommitted / activeCutoff.budgetAllocation) * 100))}% used`
                : '0%'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                activeCutoff.remainingDisposable < 0 ? 'bg-rose-500' : 'bg-[var(--capy-accent)]'
              }`}
              style={{
                width: `${
                  activeCutoff.budgetAllocation > 0
                    ? Math.min(100, (activeCutoff.totalMyCommitted / activeCutoff.budgetAllocation) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        {/* Tight 4-Stat Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-[var(--capy-bg)] border border-[var(--capy-border)] px-3 py-2.5 min-w-0">
            <span className="text-[11px] text-[var(--capy-text-muted)] block">Budget</span>
            <p className="text-sm sm:text-base font-bold font-mono-num truncate">
              {formatPHP(activeCutoff.budgetAllocation, true)}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--capy-bg)] border border-[var(--capy-border)] px-3 py-2.5 min-w-0">
            <span className="text-[11px] text-[var(--capy-text-muted)] block">My Dues</span>
            <p className="text-sm sm:text-base font-bold font-mono-num text-rose-700 dark:text-rose-400 truncate">
              {formatPHP(activeCutoff.totalMyCommitted, true)}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--capy-bg)] border border-[var(--capy-border)] px-3 py-2.5 min-w-0">
            <span className="text-[11px] text-[var(--capy-text-muted)] block">Collectibles</span>
            <p className="text-sm sm:text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 truncate">
              {formatPHP(activeCutoff.cardCollectibles, true)}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--capy-accent-soft)] border border-[var(--capy-border)] px-3 py-2.5 min-w-0">
            <span className="text-[11px] text-[var(--capy-text-muted)] block">Disposable</span>
            <p
              className={`text-sm sm:text-base font-bold font-mono-num truncate ${
                activeCutoff.remainingDisposable < 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[var(--capy-accent)]'
              }`}
            >
              {formatPHP(activeCutoff.remainingDisposable, true)}
            </p>
          </div>
        </div>

        {/* Condensed Bills Row */}
        {(activeCutoff.assignedBills.length > 0 || activeCutoff.cardLinkedBills.length > 0) && (
          <div className="pt-2 border-t border-[var(--capy-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {activeCutoff.assignedBills.map((bill) => {
                const isPaid = bill.lastPaidMonth === cutoffMonth;
                return (
                  <span
                    key={bill.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] ${
                      isPaid
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--capy-border)] bg-[var(--capy-bg)] text-[var(--capy-text)]'
                    }`}
                  >
                    {isPaid && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                    <span className="font-medium truncate max-w-[120px]">{bill.name}</span>
                    <span className="font-mono-num font-semibold">{formatPHP(bill.amount, true)}</span>
                  </span>
                );
              })}
              {activeCutoff.cardLinkedBills.map(({ bill }) => {
                const isPaid = bill.lastPaidMonth === cutoffMonth;
                return (
                  <span
                    key={bill.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-[11px] text-[var(--capy-text-muted)]"
                  >
                    {isPaid && <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />}
                    <span className="truncate max-w-[120px]">{bill.name}</span>
                    <span className="font-mono-num">{formatPHP(bill.amount, true)}</span>
                  </span>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses', 'bills')}
              className="text-xs font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              Manage Bills &rsaquo;
            </button>
          </div>
        )}
      </section>

      {/* Lower Analytics Slot: Spending Breakdown, Online Shopping Platforms & Monthly Cash Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Spending Breakdown (Lower Slot) */}
        <section className="lg:col-span-6 rounded-3xl glass-surface p-5 flex flex-col justify-between gap-3.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold tracking-tight">Spending Breakdown</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Current month categories &amp; installments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0"
            >
              Analytics &rsaquo;
            </button>
          </div>

          {categoryData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[var(--capy-text-muted)] border border-dashed border-[var(--capy-border)] rounded-2xl">
              Log expenses to see your category breakdown.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-6 space-y-2 min-w-0">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--capy-text-muted)] pb-1 border-b border-[var(--capy-border)]">
                  <span>Label</span>
                  <span>Amount</span>
                </div>
                {categoryData.map((c, idx) => (
                  <div key={c.name} className="flex items-center justify-between gap-2 text-xs min-w-0 py-0.5">
                    <span className="flex items-center gap-2 min-w-0 text-[var(--capy-text)] font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="font-mono-num font-semibold shrink-0">{formatPHP(c.value, true)}</span>
                  </div>
                ))}
              </div>

              <div className="sm:col-span-6 relative h-52 flex items-center justify-center min-w-0">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-44 h-44 rounded-full border border-[var(--capy-border)]/70"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-32 h-32 rounded-full border border-[var(--capy-border)]/50"
                />
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] text-[var(--capy-text-muted)] font-medium">Total</span>
                  <span className="text-xs font-bold font-mono-num">{formatPHP(categoryTotal, true)}</span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Online Platforms */}
        <div className="lg:col-span-6 rounded-3xl glass-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Online Shopping Platforms</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">TikTok Shop, Shopee, Lazada &amp; Pinduoduo</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses', 'spend')}
              className="text-xs font-semibold text-[#F97316] hover:underline whitespace-nowrap"
            >
              Expenses &rsaquo;
            </button>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={platformData} layout="vertical" margin={{ left: 10, right: 16, top: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--capy-border)" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fontSize: 11, fill: 'var(--capy-text-muted)' }}
                />
                <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                <Bar dataKey="amount" fill="#16A34A" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Cash Flow */}
        <div className="lg:col-span-12 rounded-3xl glass-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">Monthly Cash Flow</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">Income inflows vs logged spending</p>
            </div>
            <CalendarClock className="w-4 h-4 text-[var(--capy-text-muted)]" />
          </div>
          {monthlyCashFlow.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[var(--capy-text-muted)]">
              No monthly history yet.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyCashFlow} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--capy-border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--capy-text-muted)' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--capy-text-muted)' }} />
                  <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                  <Bar dataKey="income" name="Income" fill="#16A34A" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="spending" name="Spending" fill="#F97316" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <TransactionHistoryModal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
      />

      <WithdrawToCashModal
        open={showWithdrawModal}
        initialFromAccountId={withdrawInitialAccountId}
        onClose={() => {
          setShowWithdrawModal(false);
          setWithdrawInitialAccountId(undefined);
        }}
      />

      {/* Cutoff Dues Pop-out Window */}
      {showCutoffDuesModal && (() => {
        const resolvedQuickAccId =
          quickPayAccountId === '__none__'
            ? ''
            : accounts.some((a) => a.id === quickPayAccountId)
              ? quickPayAccountId
              : accounts[0]?.id || '';

        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowCutoffDuesModal(false);
            }}
          >
            <div className="w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-4 sm:p-6 space-y-4 text-[var(--capy-text)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold tracking-tight">
                    {selectedCutoffTab} Cutoff Dues · {formatMonthLabel(cutoffMonth)}
                  </h3>
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Planned Payday: <strong className="text-[var(--capy-text)]">{formatShortDate(activeCutoff.plannedPayDateISO)}</strong>{' '}
                    (paid before next SOA)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCutoffDuesModal(false)}
                  aria-label="Close cutoff dues window"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Switch Cutoff Inside Pop-out & Select Payment Wallet */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                    Salary Cutoff
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                    {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
                      <button
                        key={cycle}
                        type="button"
                        onClick={() => {
                          setSelectedCutoffTab(cycle);
                          setCustomPayCardId(null);
                        }}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                          selectedCutoffTab === cycle
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        {cycle} Cutoff
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                    Wallet / Bank for 1-Tap Mark Paid
                  </label>
                  <select
                    value={quickPayAccountId || accounts[0]?.id || '__none__'}
                    onChange={(e) => setQuickPayAccountId(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatPHP(acc.balance)})
                      </option>
                    ))}
                    <option value="__none__">Mark Paid Only (No wallet deduction)</option>
                  </select>
                </div>
              </div>

              {/* Credit Cards Due in This Cutoff */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--capy-text-muted)]">
                    Credit Cards Due ({activeCutoff.cutoffCardItems.length})
                  </span>
                  <span className="font-mono-num font-bold text-[var(--capy-text)]">
                    My Share: {formatPHP(activeCutoff.cardMyShare)}
                  </span>
                </div>

                {activeCutoff.cutoffCardItems.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] rounded-2xl border border-dashed border-[var(--capy-border)] p-4 text-center">
                    No credit cards assigned to the {selectedCutoffTab} cutoff.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeCutoff.cutoffCardItems.map((item) => {
                      const { card } = item.summary;
                      const isCustomOpen = customPayCardId === card.id;
                      const isBusy = payingCardBusyId === card.id;

                      return (
                        <div
                          key={card.id}
                          className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: card.accentColor || 'var(--capy-accent)' }}
                                />
                                <p className="text-sm font-bold truncate">
                                  {card.bankName} {card.cardName}
                                </p>
                                <span className="text-[11px] font-mono-num text-[var(--capy-text-muted)]">
                                  •• {card.last4 || '0000'}
                                </span>
                                {item.isPaid && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Paid
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num">
                                SOA {formatShortDate(item.cycleInfo.soaDateISO)} → Due{' '}
                                {formatShortDate(item.cycleInfo.dueDateISO)}
                                {item.cycleInfo.dueIsNextMonth ? ' (next month)' : ''} · Plan pay{' '}
                                {formatShortDate(item.cycleInfo.plannedPayDateISO)}
                              </p>
                              <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num">
                                My share: <strong className="text-[var(--capy-text)]">{formatPHP(item.myShareRemaining)}</strong>
                                {item.othersShareDue > 0 && (
                                  <span> · Collectibles: {formatPHP(item.othersShareDue)}</span>
                                )}
                                {item.paidAmount > 0 && (
                                  <span className="text-emerald-700 dark:text-emerald-400">
                                    {' '}
                                    · Paid {formatPHP(item.paidAmount)}
                                  </span>
                                )}
                                {item.postSoaUnbilled > 0 && (
                                  <span> · Next SOA unbilled {formatPHP(item.postSoaUnbilled)}</span>
                                )}
                              </p>
                            </div>

                            <div className="text-left sm:text-right shrink-0">
                              <span className="text-[11px] text-[var(--capy-text-muted)] block">Remaining Due</span>
                              <span className="text-base font-bold font-mono-num">
                                {formatPHP(item.remainingDue)}
                              </span>
                            </div>
                          </div>

                          {/* Per-Card Action Buttons */}
                          <div className="flex flex-wrap items-center gap-2">
                            {!item.isPaid && item.remainingDue > 0.01 && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setPayingCardBusyId(card.id);
                                  try {
                                    await payCreditCardStatement(
                                      card.id,
                                      item.remainingDue,
                                      resolvedQuickAccId,
                                      item.soaMonthKey
                                    );
                                  } finally {
                                    setPayingCardBusyId(null);
                                  }
                                }}
                                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isBusy ? 'Saving...' : 'Mark Paid'}</span>
                              </button>
                            )}
                            {!item.isPaid && item.grossTotal <= 0.01 && (
                              <span className="min-h-[38px] inline-flex items-center px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface-muted)] text-xs font-medium text-[var(--capy-text-muted)]">
                                No balance due
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (isCustomOpen) {
                                  setCustomPayCardId(null);
                                } else {
                                  setCustomPayCardId(card.id);
                                  setCustomPayAmount(
                                    String(Math.round(item.remainingDue > 0 ? item.remainingDue : item.myShareGross))
                                  );
                                  setCustomPayAccountId(resolvedQuickAccId);
                                  setCustomPaySoaMonth(item.soaMonthKey);
                                }
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
                            >
                              <CardIcon className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
                              <span>{isCustomOpen ? 'Hide Payment' : 'Make Payment'}</span>
                            </button>
                          </div>

                          {/* Inline Make Payment Form */}
                          {isCustomOpen && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const amt = parseFloat(customPayAmount) || 0;
                                if (amt < 0) return;
                                setPayingCardBusyId(card.id);
                                try {
                                  await payCreditCardStatement(
                                    card.id,
                                    amt,
                                    customPayAccountId,
                                    customPaySoaMonth || item.soaMonthKey
                                  );
                                  setCustomPayCardId(null);
                                } finally {
                                  setPayingCardBusyId(null);
                                }
                              }}
                              className="pt-3 border-t border-[var(--capy-border)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                            >
                              <div className="sm:col-span-4">
                                <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                                  Amount (₱)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  required
                                  value={customPayAmount}
                                  onChange={(e) => setCustomPayAmount(e.target.value)}
                                  className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-bold font-mono-num"
                                />
                              </div>
                              <div className="sm:col-span-5">
                                <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                                  Deduct From
                                </label>
                                <select
                                  value={customPayAccountId}
                                  onChange={(e) => setCustomPayAccountId(e.target.value)}
                                  className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
                                >
                                  {accounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.name} ({formatPHP(acc.balance)})
                                    </option>
                                  ))}
                                  <option value="">Mark Paid Only (No deduction)</option>
                                </select>
                              </div>
                              <div className="sm:col-span-3">
                                <button
                                  type="submit"
                                  disabled={isBusy}
                                  className="w-full min-h-[40px] rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                                >
                                  {isBusy ? 'Paying...' : 'Confirm'}
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recurring Bills Summary inside Pop-out */}
              {activeCutoff.assignedBills.length > 0 && (
                <div className="pt-2 border-t border-[var(--capy-border)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--capy-text-muted)]">
                      Direct Bills in {selectedCutoffTab} Cutoff ({activeCutoff.assignedBills.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCutoffDuesModal(false);
                        onNavigate('expenses', 'bills');
                      }}
                      className="font-semibold text-[var(--capy-accent)] hover:underline"
                    >
                      Open Bills
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {activeCutoff.assignedBills.map((bill) => {
                      const billPaid = bill.lastPaidMonth === cutoffMonth;
                      return (
                        <div
                          key={bill.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium">
                            {bill.name} · Due {formatOrdinalDay(bill.dueDay)}
                          </span>
                          {billPaid ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                              Paid{bill.lastPaidDate ? ` (${bill.lastPaidDate})` : ''}
                            </span>
                          ) : (
                            <span className="font-mono-num font-bold shrink-0">{formatPHP(bill.amount)}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
