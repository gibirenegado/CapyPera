import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard as CardIcon,
  HandCoins,
  History,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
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
  onQuickAdd: () => void;
  onOpenDeposit: (accountId?: string) => void;
  onOpenTransfer?: (fromId?: string) => void;
}

const CHART_COLORS = ['#3F624D', '#D97706', '#2563EB', '#8B5CF6', '#DC2626', '#0D9488'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onQuickAdd,
  onOpenDeposit,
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
    clearSampleData,
    payCreditCardStatement,
  } = useFinance();

  const [selectedCutoffTab, setSelectedCutoffTab] = useState<CutoffCycle>(() => inferUpcomingCutoff());
  const [cutoffMonth, setCutoffMonth] = useState<string>(() => getCurrentMonthKey());
  const [clearingSample, setClearingSample] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);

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

  const recentTransactions = transactions.slice(0, 8);

  return (
    <div className="space-y-6 pb-16">
      {/* Sample Data Banner */}
      {workspace.hasSampleData && (
        <div className="rounded-2xl glass-surface px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[var(--capy-text-muted)]">
            <strong className="text-[var(--capy-text)]">Demo data loaded</strong> · Showing Philippine sample accounts, BPI/UnionBank/RCBC cards, installments, and pautang so you can explore right away.
          </div>
          <button
            type="button"
            disabled={clearingSample}
            onClick={async () => {
              setClearingSample(true);
              try {
                await clearSampleData();
              } finally {
                setClearingSample(false);
              }
            }}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{clearingSample ? 'Clearing...' : 'Clear Sample Data'}</span>
          </button>
        </div>
      )}

      {/* Top KPI Grid: Dominant Net Liquid Cash + Secondary Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-3xl glass-surface p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
          <div className="flex flex-col gap-3 min-w-0">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--capy-text-muted)]">Net Liquid Cash</p>
                <p className="mt-1 text-2xl min-[380px]:text-3xl sm:text-4xl font-bold tracking-tight font-mono-num break-words">
                  {formatPHP(netLiquidCash)}
                </p>
                <p className="mt-1 text-xs text-[var(--capy-text-muted)]">
                  Cash on hand · E-Wallets · Bank savings ({accounts.length} accounts)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                aria-label="Manage wallets and cards"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] hover:opacity-85 shrink-0"
              >
                <Wallet className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenDeposit()}
                className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(true)}
                className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold text-[var(--capy-accent)] hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>Withdraw</span>
              </button>
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={() => onOpenTransfer()}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Transfer</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 min-[440px]:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--capy-border)] text-xs">
            <div className="min-w-0">
              <span className="text-[var(--capy-text-muted)] block">Cash</span>
              <span className="font-semibold font-mono-num break-words">
                {formatPHP(accounts.filter((a) => a.type === 'cash').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[var(--capy-text-muted)] block">E-Wallets</span>
              <span className="font-semibold font-mono-num break-words">
                {formatPHP(accounts.filter((a) => a.type === 'ewallet').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[var(--capy-text-muted)] block">Banks</span>
              <span className="font-semibold font-mono-num break-words">
                {formatPHP(accounts.filter((a) => a.type === 'bank').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
          {/* Credit Card Health Summary */}
          <div className="rounded-3xl glass-surface p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--capy-text-muted)]">Available Credit</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold font-mono-num break-words">
                  {formatPHP(creditTotals.available)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                aria-label="Open credit cards"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--capy-surface-muted)] text-[var(--capy-text)] shrink-0"
              >
                <CardIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap justify-between gap-1.5 text-xs text-[var(--capy-text-muted)]">
                <span className="min-w-0">Used: <strong className="text-[var(--capy-text)] font-mono-num break-words">{formatPHP(creditTotals.used)}</strong></span>
                <span className="font-mono-num shrink-0">Limit: {formatPHP(creditTotals.limit, true)}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--capy-accent)] transition-all"
                  style={{
                    width: `${creditTotals.limit > 0 ? Math.min(100, (creditTotals.used / creditTotals.limit) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Collectibles & Personal Debts */}
          <div className="rounded-3xl glass-surface p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--capy-text-muted)]">Collectibles vs Borrowed</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                  {formatPHP(pautangTotals.outstanding + creditTotals.borrowerDue)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses', 'pautang')}
                aria-label="Open pautang and borrowed tracker"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--capy-surface-muted)] text-[var(--capy-text)] shrink-0"
              >
                <HandCoins className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--capy-text-muted)] pt-2 border-t border-[var(--capy-border)] min-w-0">
              <span>Pautang: <strong className="text-[var(--capy-text)] font-mono-num">{formatPHP(pautangTotals.outstanding)}</strong></span>
              <span>Card Share: <strong className="text-[var(--capy-text)] font-mono-num">{formatPHP(creditTotals.borrowerDue)}</strong></span>
              <span>Utang Owed: <strong className="text-rose-700 dark:text-rose-400 font-mono-num">{formatPHP(borrowedTotals.outstanding)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Cutoff Breakdown (15th vs 30th) */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Upcoming Cutoff Breakdown</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Committed dues for <strong className="text-[var(--capy-text)]">{formatMonthLabel(cutoffMonth)}</strong> · Plan payday{' '}
              <strong className="text-[var(--capy-text)]">{formatShortDate(activeCutoff.plannedPayDateISO)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
              <button
                type="button"
                onClick={() => setCutoffMonth((m) => shiftMonthKey(m, -1))}
                aria-label="Previous payment month"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                aria-label="Cutoff payment month"
                value={cutoffMonth}
                onChange={(e) => {
                  if (e.target.value) setCutoffMonth(e.target.value);
                }}
                className="min-h-[36px] bg-transparent px-2 text-xs font-semibold font-mono-num text-[var(--capy-text)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCutoffMonth((m) => shiftMonthKey(m, 1))}
                aria-label="Next payment month"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start">
              {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setSelectedCutoffTab(cycle)}
                  className={`min-h-[36px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedCutoffTab === cycle
                      ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                      : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                  }`}
                >
                  {cycle} Cutoff
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomPayCardId(null);
                setShowCutoffDuesModal(true);
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              <CardIcon className="w-3.5 h-3.5" />
              <span>
                Due in {selectedCutoffTab} ({activeCutoff.cutoffCardItems.length})
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4 min-w-0">
            <span className="text-xs text-[var(--capy-text-muted)] block">Payday Budget</span>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono-num break-words">{formatPHP(activeCutoff.budgetAllocation)}</p>
            <span className="text-[11px] text-[var(--capy-text-muted)] break-words">
              {selectedCutoffTab} salary · {formatMonthLabel(cutoffMonth)}
            </span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4 min-w-0">
            <span className="text-xs text-[var(--capy-text-muted)] block">To Be Paid by Me</span>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono-num text-rose-700 dark:text-rose-400 break-words">
              {formatPHP(activeCutoff.totalMyCommitted)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)] break-words">
              Cards {formatPHP(activeCutoff.cardMyShare)} · Bills {formatPHP(activeCutoff.recurringBillsTotal)}
            </span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4 min-w-0">
            <span className="text-xs text-[var(--capy-text-muted)] block">To Collect from Borrowers</span>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
              {formatPHP(activeCutoff.cardCollectibles)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)] break-words">Shared installments &amp; card charges</span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-accent-soft)] border border-[var(--capy-border)] p-4 min-w-0">
            <span className="text-xs text-[var(--capy-text-muted)] block">Remaining Disposable</span>
            <p
              className={`mt-1 text-lg sm:text-xl font-bold font-mono-num break-words ${
                activeCutoff.remainingDisposable < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-[var(--capy-accent)]'
              }`}
            >
              {formatPHP(activeCutoff.remainingDisposable)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)] break-words">Free cash after committed dues</span>
          </div>
        </div>

        {(activeCutoff.assignedBills.length > 0 || activeCutoff.cardLinkedBills.length > 0) && (
          <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                Bills in {activeCutoff.cycle} Cutoff · {formatMonthLabel(cutoffMonth)}
                {activeCutoff.paidBillsTotal > 0 && (
                  <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-mono-num">
                    ({formatPHP(activeCutoff.paidBillsTotal)} already paid)
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('expenses', 'bills')}
                className="text-xs font-semibold text-[var(--capy-accent)] hover:underline"
              >
                Pay / Manage Bills
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeCutoff.assignedBills.map((bill) => {
                const isPaid = bill.lastPaidMonth === cutoffMonth;
                const paidEarly =
                  isPaid &&
                  bill.lastPaidDate &&
                  bill.lastPaidDate.startsWith(cutoffMonth) &&
                  Number(bill.lastPaidDate.slice(8, 10)) < bill.dueDay;
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{bill.name}</p>
                      <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num truncate">
                        Due {bill.dueDay}th ({formatMonthLabel(cutoffMonth)})
                        {isPaid && bill.lastPaidDate
                          ? ` · Paid ${bill.lastPaidDate}${paidEarly ? ' (Advance)' : ''}`
                          : ''}
                      </p>
                    </div>
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Paid
                      </span>
                    ) : (
                      <span className="font-bold font-mono-num shrink-0">{formatPHP(bill.amount)}</span>
                    )}
                  </div>
                );
              })}

              {activeCutoff.cardLinkedBills.map(({ bill, cardLabel }) => {
                const isPaid = bill.lastPaidMonth === cutoffMonth;
                const paidEarly =
                  isPaid &&
                  bill.lastPaidDate &&
                  bill.lastPaidDate.startsWith(cutoffMonth) &&
                  Number(bill.lastPaidDate.slice(8, 10)) < bill.dueDay;
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{bill.name}</p>
                      <p className="text-[11px] text-[var(--capy-text-muted)] truncate">
                        Via {cardLabel} · Due {bill.dueDay}th ({formatMonthLabel(cutoffMonth)})
                        {isPaid && bill.lastPaidDate
                          ? ` · Paid ${bill.lastPaidDate}${paidEarly ? ' (Advance)' : ''}`
                          : ' · In card due'}
                      </p>
                    </div>
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Paid
                      </span>
                    ) : (
                      <span className="font-bold font-mono-num text-[var(--capy-text-muted)] shrink-0">
                        {formatPHP(bill.amount)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Credit Card Health Per Card */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Credit Card Health</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">Limit utilization, Madness limits & statement due countdown</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('wallets')}
            className="text-xs font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap"
          >
            Manage Cards
          </button>
        </div>

        {cardSummaries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--capy-border)] p-6 text-center space-y-2">
            <p className="text-sm text-[var(--capy-text-muted)]">No credit cards added yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('wallets')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add Credit Card
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {cardSummaries.map((s) => {
              const cardColor = s.card.accentColor || '#3F624D';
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
                <div
                  key={s.card.id}
                  className="rounded-3xl glass-surface overflow-hidden flex flex-col justify-between min-w-0"
                >
                  {/* Visual Credit Card Face matching Wallets & Cards */}
                  <div
                    className="p-4 sm:p-5 text-white relative overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${cardColor} 0%, ${cardColor}dd 100%)`,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {s.card.bankName}
                        </p>
                        <h3 className="text-base font-bold tracking-tight truncate">{s.card.cardName}</h3>
                      </div>
                      <div className="w-8 h-6 rounded-md border border-white/40 bg-white/20 shrink-0" />
                    </div>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] text-white/80">Amount Due</p>
                        <p className="text-lg sm:text-xl font-bold font-mono-num tracking-tight break-words">
                          {formatPHP(s.monthlyDueRemaining)}
                        </p>
                      </div>
                      <span className="text-xs font-mono-num text-white/90 tracking-wider shrink-0">
                        •••• {s.card.last4 || '0000'}
                      </span>
                    </div>
                  </div>

                  {/* Card Health Details Body */}
                  <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--capy-text-muted)] font-mono-num break-words">
                          SOA {formatOrdinalDay(s.card.soaDay)} → Due{' '}
                          {formatOrdinalDay(s.card.dueDay)}
                          {s.card.dueDay < s.card.soaDay ? ' (next mo)' : ''} · {s.card.cutoffAssignment} cutoff
                        </p>
                        <p
                          className={`text-[11px] font-semibold mt-0.5 break-words ${
                            dueInfo.status === 'overdue'
                              ? 'text-rose-600 dark:text-rose-400'
                              : dueInfo.status === 'due_soon'
                                ? 'text-amber-600 dark:text-amber-400'
                                : dueInfo.status === 'paid'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[var(--capy-text-muted)]'
                          }`}
                        >
                          {dueLabel} · Plan pay {formatShortDate(s.cycleInfo.plannedPayDateISO)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCutoffMonth(s.cycleInfo.cutoffMonthKey);
                          setSelectedCutoffTab(s.card.cutoffAssignment);
                          setCustomPayCardId(s.card.id);
                          setCustomPayAmount(String(Math.round(s.monthlyDueRemaining)));
                          setCustomPayAccountId(accounts[0]?.id || '');
                          setCustomPaySoaMonth(s.cycleInfo.soaMonthKey);
                          setShowCutoffDuesModal(true);
                        }}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold shrink-0 transition-colors ${
                          s.monthlyDueRemaining <= 0.01 && s.card.lastStatementPaidMonth === curMonth
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'border border-[var(--capy-border)] bg-[var(--capy-surface)] hover:bg-[var(--capy-surface-muted)] text-[var(--capy-accent)]'
                        }`}
                      >
                        {s.monthlyDueRemaining <= 0.01 && s.card.lastStatementPaidMonth === curMonth ? 'Paid' : 'Pay'}
                      </button>
                    </div>

                    <div className="space-y-2 min-w-0">
                      <div>
                        <div className="flex flex-wrap justify-between gap-1.5 text-xs mb-1">
                          <span className="text-[var(--capy-text-muted)]">Regular Used {s.utilizationPct.toFixed(0)}%</span>
                          <span className="font-mono-num font-semibold">{formatPHP(s.availableCredit)} avail</span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${s.utilizationPct}%`,
                              backgroundColor: s.utilizationPct > 80 ? '#DC2626' : cardColor,
                            }}
                          />
                        </div>
                      </div>

                      {s.hasMadnessLimit && s.madnessLimit > 0 && (
                        <div>
                          <div className="flex flex-wrap justify-between gap-1.5 text-[11px] mb-1">
                            <span className="text-[var(--capy-text-muted)]">
                              Madness Used {s.madnessUtilizationPct.toFixed(0)}%
                            </span>
                            <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                              {formatPHP(s.madnessAvailable)} avail
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-500 transition-all"
                              style={{ width: `${s.madnessUtilizationPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--capy-border)] flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                      <div className="min-w-0">
                        <span className="text-[var(--capy-text-muted)] block">My Share</span>
                        <span className="font-semibold font-mono-num break-words">{formatPHP(s.myShareDue)}</span>
                      </div>
                      <div className="text-right min-w-0">
                        <span className="text-[var(--capy-text-muted)] block">Collectibles</span>
                        <span className="font-semibold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                          {formatPHP(s.othersShareDue)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Spending Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Category Spend */}
        <div className="lg:col-span-4 rounded-3xl glass-surface p-5 space-y-3">
          <div>
            <h3 className="text-base font-bold">Expenses by Category</h3>
            <p className="text-xs text-[var(--capy-text-muted)]">Current month & active installments</p>
          </div>
          {categoryData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[var(--capy-text-muted)]">
              Log expenses to see category distribution.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-1.5 text-xs">
            {categoryData.map((c, idx) => (
              <div key={c.name} className="flex items-center justify-between gap-2 min-w-0">
                <span className="flex items-center gap-1.5 min-w-0 text-[var(--capy-text-muted)]">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="font-mono-num font-medium shrink-0">{formatPHP(c.value, true)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Online Platforms */}
        <div className="lg:col-span-4 rounded-3xl glass-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Online Shopping Platforms</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">TikTok Shop, Shopee, Lazada & Pinduoduo</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap"
            >
              Expenses
            </button>
          </div>
          <div className="h-60">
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
                <Bar dataKey="amount" fill="#3F624D" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Cash Flow */}
        <div className="lg:col-span-4 rounded-3xl glass-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">Monthly Cash Flow</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">Income inflows vs logged spending</p>
            </div>
            <CalendarClock className="w-4 h-4 text-[var(--capy-text-muted)]" />
          </div>
          {monthlyCashFlow.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-[var(--capy-text-muted)]">
              No monthly history yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyCashFlow} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--capy-border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--capy-text-muted)' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--capy-text-muted)' }} />
                  <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                  <Bar dataKey="income" name="Income" fill="#3F624D" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="spending" name="Spending" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">Recent Activity</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] transition-colors"
            >
              <History className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
              <span>All Transaction History</span>
            </button>
            <button
              type="button"
              onClick={onQuickAdd}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--capy-accent)] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Entry</span>
            </button>
          </div>
        </div>

        {recentTransactions.length === 0 ? (
          <p className="text-sm text-[var(--capy-text-muted)] py-6 text-center">
            No transactions yet. Tap the + button to log an expense, deposit, or withdrawal.
          </p>
        ) : (
          <div className="divide-y divide-[var(--capy-border)]">
            {recentTransactions.map((tx) => {
              const isDeposit = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const isWithdrawal = tx.category === 'Cash Withdrawal';
              return (
                <div key={tx.id} className="py-3 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-1.5 min-[420px]:gap-3 min-w-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold break-words">
                      {isDeposit
                        ? `Deposit · ${tx.merchant}`
                        : isTransfer
                          ? `Transfer · ${tx.merchant}`
                          : isWithdrawal
                            ? `Withdraw · ${tx.merchant}`
                            : tx.merchant}
                    </p>
                    <p className="text-xs text-[var(--capy-text-muted)] break-words">
                      {isDeposit
                        ? `To ${tx.sourceLabel}`
                        : isTransfer
                          ? `${tx.sourceLabel} → ${tx.targetLabel || tx.merchant}${tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`
                          : `${tx.category} · ${tx.platform} · ${tx.sourceLabel}${isWithdrawal && tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`}{' '}
                      · {tx.dateISO.replace('T', ' ')}
                      {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                      {tx.notes ? ` · ${tx.notes}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold font-mono-num shrink-0 ${
                      isDeposit
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isTransfer
                          ? 'text-sky-700 dark:text-sky-400'
                          : isWithdrawal
                            ? 'text-[var(--capy-accent)]'
                            : 'text-[var(--capy-text)]'
                    }`}
                  >
                    {isDeposit ? '+' : isWithdrawal || isTransfer ? '⇄ ' : '-'}
                    {formatPHP(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <TransactionHistoryModal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
      />

      <WithdrawToCashModal
        open={showWithdrawModal}
        onClose={() => setShowWithdrawModal(false)}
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
            <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4 text-[var(--capy-text)]">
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
