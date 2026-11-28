import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  CreditCard as CardIcon,
  HandCoins,
  History,
  Plus,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { TransactionHistoryModal } from './TransactionHistoryModal';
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
  formatPHP,
  getCurrentMonthKey,
  inferUpcomingCutoff,
} from '../lib/financeMath';
import type { ActiveTab, CutoffCycle } from '../types/finance';

interface DashboardViewProps {
  onNavigate: (tab: ActiveTab) => void;
  onQuickAdd: () => void;
}

const CHART_COLORS = ['#3F624D', '#D97706', '#2563EB', '#8B5CF6', '#DC2626', '#0D9488'];

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, onQuickAdd }) => {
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
  } = useFinance();

  const [selectedCutoffTab, setSelectedCutoffTab] = useState<CutoffCycle>(() => inferUpcomingCutoff());
  const [clearingSample, setClearingSample] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const curMonth = getCurrentMonthKey();

  const netLiquidCash = useMemo(() => computeNetLiquidCash(accounts), [accounts]);
  const cardSummaries = useMemo(
    () => computeCardSummaries(creditCards, installments, transactions, curMonth),
    [creditCards, installments, transactions, curMonth]
  );

  const cutoff15 = useMemo(
    () => computeCutoffBreakdown('15th', workspace, cardSummaries, recurringBills, curMonth),
    [workspace, cardSummaries, recurringBills, curMonth]
  );
  const cutoff30 = useMemo(
    () => computeCutoffBreakdown('30th', workspace, cardSummaries, recurringBills, curMonth),
    [workspace, cardSummaries, recurringBills, curMonth]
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
      if (tx.type === 'income' || tx.type === 'payment') continue;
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
      if (tx.type === 'income' || tx.type === 'payment') continue;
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

  const recentTransactions = transactions.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Sample Data Banner */}
      {workspace.hasSampleData && (
        <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

      {/* Overdue Pautang Alert */}
      {pautangTotals.overdueCount > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('bills')}
          className="w-full text-left rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-center justify-between gap-3 hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 truncate">
                {pautangTotals.overdueCount} overdue pautang receivable ({formatPHP(pautangTotals.overdue)})
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                Tap to follow up or record partial/full payment.
              </p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
        </button>
      )}

      {/* Overdue Borrowed Money Alert */}
      {borrowedTotals.overdueCount > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('bills')}
          className="w-full text-left rounded-2xl border border-rose-300 dark:border-rose-700/70 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-3 hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-rose-900 dark:text-rose-200 truncate">
                {borrowedTotals.overdueCount} overdue borrowed repayment ({formatPHP(borrowedTotals.overdue)})
              </p>
              <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
                Tap to open Bills & Borrowed ledger and record repayment.
              </p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-rose-700 dark:text-rose-300 shrink-0" />
        </button>
      )}

      {/* Top KPI Grid: Dominant Net Liquid Cash + Secondary Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--capy-text-muted)]">Net Liquid Cash</p>
              <p className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight font-mono-num">
                {formatPHP(netLiquidCash)}
              </p>
              <p className="mt-1 text-xs text-[var(--capy-text-muted)]">
                Cash on hand · E-Wallets · Bank savings ({accounts.length} accounts)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              aria-label="Manage accounts"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] hover:opacity-85"
            >
              <Wallet className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--capy-border)] text-xs">
            <div>
              <span className="text-[var(--capy-text-muted)] block">Cash</span>
              <span className="font-semibold font-mono-num">
                {formatPHP(accounts.filter((a) => a.type === 'cash').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
            <div>
              <span className="text-[var(--capy-text-muted)] block">E-Wallets</span>
              <span className="font-semibold font-mono-num">
                {formatPHP(accounts.filter((a) => a.type === 'ewallet').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
            <div>
              <span className="text-[var(--capy-text-muted)] block">Banks</span>
              <span className="font-semibold font-mono-num">
                {formatPHP(accounts.filter((a) => a.type === 'bank').reduce((s, a) => s + a.balance, 0))}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Credit Card Health Summary */}
          <div className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[var(--capy-text-muted)]">Available Credit</p>
                <p className="mt-1 text-2xl font-bold font-mono-num">
                  {formatPHP(creditTotals.available)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cards')}
                aria-label="Open credit cards"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--capy-surface-muted)] text-[var(--capy-text)]"
              >
                <CardIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[var(--capy-text-muted)]">
                <span>Used: <strong className="text-[var(--capy-text)] font-mono-num">{formatPHP(creditTotals.used)}</strong></span>
                <span className="font-mono-num">Limit: {formatPHP(creditTotals.limit, true)}</span>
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
          <div className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[var(--capy-text-muted)]">Collectibles vs Borrowed</p>
                <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
                  {formatPHP(pautangTotals.outstanding + creditTotals.borrowerDue)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bills')}
                aria-label="Open pautang and borrowed tracker"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--capy-surface-muted)] text-[var(--capy-text)]"
              >
                <HandCoins className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--capy-text-muted)] pt-2 border-t border-[var(--capy-border)]">
              <span>Pautang: <strong className="text-[var(--capy-text)] font-mono-num">{formatPHP(pautangTotals.outstanding)}</strong></span>
              <span>Card Share: <strong className="text-[var(--capy-text)] font-mono-num">{formatPHP(creditTotals.borrowerDue)}</strong></span>
              <span>Utang Owed: <strong className="text-rose-700 dark:text-rose-400 font-mono-num">{formatPHP(borrowedTotals.outstanding)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Cutoff Breakdown (15th vs 30th) */}
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Upcoming Cutoff Breakdown</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Committed bills per payday cycle · Split between your share and borrower collectibles
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start">
            {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setSelectedCutoffTab(cycle)}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedCutoffTab === cycle
                    ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                    : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                }`}
              >
                {cycle} Cutoff
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
            <span className="text-xs text-[var(--capy-text-muted)]">Payday Budget</span>
            <p className="mt-1 text-xl font-bold font-mono-num">{formatPHP(activeCutoff.budgetAllocation)}</p>
            <span className="text-[11px] text-[var(--capy-text-muted)]">{selectedCutoffTab} salary allocation</span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
            <span className="text-xs text-[var(--capy-text-muted)]">To Be Paid by Me</span>
            <p className="mt-1 text-xl font-bold font-mono-num text-rose-700 dark:text-rose-400">
              {formatPHP(activeCutoff.totalMyCommitted)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)]">
              Cards {formatPHP(activeCutoff.cardMyShare)} · Bills {formatPHP(activeCutoff.recurringBillsTotal)}
            </span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
            <span className="text-xs text-[var(--capy-text-muted)]">To Collect from Borrowers</span>
            <p className="mt-1 text-xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
              {formatPHP(activeCutoff.cardCollectibles)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)]">Shared installments & card charges</span>
          </div>

          <div className="rounded-2xl bg-[var(--capy-accent-soft)] border border-[var(--capy-border)] p-4">
            <span className="text-xs text-[var(--capy-text-muted)]">Remaining Disposable</span>
            <p
              className={`mt-1 text-xl font-bold font-mono-num ${
                activeCutoff.remainingDisposable < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-[var(--capy-accent)]'
              }`}
            >
              {formatPHP(activeCutoff.remainingDisposable)}
            </p>
            <span className="text-[11px] text-[var(--capy-text-muted)]">Free cash after committed dues</span>
          </div>
        </div>
      </section>

      {/* Credit Card Health Per Card */}
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Credit Card Health</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">Limit utilization & statement due breakdown</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cards')}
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
              onClick={() => onNavigate('cards')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add Credit Card
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {cardSummaries.map((s) => (
              <div
                key={s.card.id}
                className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {s.card.bankName} {s.card.cardName}
                    </p>
                    <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                      •• {s.card.last4 || '0000'} · SOA {s.card.soaDay}th · Due {s.card.dueDay}th · {s.card.cutoffAssignment} Cutoff
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--capy-text-muted)]">Used {s.utilizationPct.toFixed(0)}%</span>
                    <span className="font-mono-num font-semibold">{formatPHP(s.availableCredit)} avail</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${s.utilizationPct}%`,
                        backgroundColor: s.utilizationPct > 80 ? '#DC2626' : s.card.accentColor || 'var(--capy-accent)',
                      }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--capy-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[var(--capy-text-muted)] block">My Share</span>
                    <span className="font-semibold font-mono-num">{formatPHP(s.myShareDue)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[var(--capy-text-muted)] block">Collectibles</span>
                    <span className="font-semibold font-mono-num text-emerald-700 dark:text-emerald-400">
                      {formatPHP(s.othersShareDue)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Spending Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Category Spend */}
        <div className="lg:col-span-4 rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 space-y-3">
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
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {categoryData.map((c, idx) => (
              <div key={c.name} className="flex items-center justify-between gap-2 truncate">
                <span className="flex items-center gap-1.5 truncate text-[var(--capy-text-muted)]">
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
        <div className="lg:col-span-4 rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">Online Shopping Platforms</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">TikTok Shop, Shopee, Lazada & Pinduoduo</p>
            </div>
            <ShoppingBag className="w-4 h-4 text-[var(--capy-text-muted)]" />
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
        <div className="lg:col-span-4 rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 space-y-3">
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
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-3">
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
            No transactions yet. Tap the + button to log your first expense or salary inflow.
          </p>
        ) : (
          <div className="divide-y divide-[var(--capy-border)]">
            {recentTransactions.map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{tx.merchant}</p>
                  <p className="text-xs text-[var(--capy-text-muted)] truncate">
                    {tx.category} · {tx.platform} · {tx.sourceLabel} · {tx.dateISO.replace('T', ' ')}
                    {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                  </p>
                </div>
                <span
                  className={`text-sm font-bold font-mono-num shrink-0 ${
                    tx.type === 'income'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[var(--capy-text)]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatPHP(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <TransactionHistoryModal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
      />
    </div>
  );
};
