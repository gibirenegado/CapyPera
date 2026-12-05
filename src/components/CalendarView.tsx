import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  HandCoins,
  Receipt,
  Wallet,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CategoryIconTile, VIVID_CHART_COLORS } from './CategoryIconTile';
import { useFinance } from '../context/FinanceContext';
import {
  formatMonthLabel,
  formatPHP,
  formatShortDate,
  getCardBillingCycleForSoaMonth,
  getSoaMonthForCutoffPayday,
  getTodayISO,
  shiftMonthKey as shiftMonthStr,
} from '../lib/financeMath';

interface CalendarEventItem {
  id: string;
  kind: 'payday' | 'soa' | 'due' | 'bill' | 'pautang' | 'debt';
  title: string;
  subtitle: string;
  amount?: number;
}

export const CalendarView: React.FC = () => {
  const { workspace, creditCards, recurringBills, pautang, borrowedDebts, transactions } = useFinance();

  const [cursorDate, setCursorDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayISO, setSelectedDayISO] = useState(() => getTodayISO());

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  const monthLabel = cursorDate.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
  const todayISO = getTodayISO();

  const monthAnalytics = useMemo(() => {
    let loggedInflow = 0;
    let totalExpense = 0;
    const byCat = new Map<string, number>();

    for (const tx of transactions) {
      if (!tx.dateISO.startsWith(monthPrefix)) continue;
      if (tx.type === 'income') {
        loggedInflow += tx.amount;
      } else if (tx.type === 'expense' || tx.type === 'card_charge') {
        totalExpense += tx.amount;
        const cat = tx.category || 'Other';
        byCat.set(cat, (byCat.get(cat) || 0) + tx.amount);
      }
    }

    const categories = Array.from(byCat.entries())
      .map(([name, value], idx) => ({
        name,
        value,
        pct: totalExpense > 0 ? Math.round((value / totalExpense) * 100) : 0,
        color: VIVID_CHART_COLORS[idx % VIVID_CHART_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const displayInflow = loggedInflow > 0 ? loggedInflow : workspace.monthlySalary;
    return {
      loggedInflow,
      displayInflow,
      isSalaryFallback: loggedInflow <= 0,
      totalExpense,
      categories,
    };
  }, [transactions, monthPrefix, workspace.monthlySalary]);

  // Build map of dayISO -> events & transactions
  const dayDataMap = useMemo(() => {
    const map = new Map<
      string,
      {
        events: CalendarEventItem[];
        purchases: typeof transactions;
      }
    >();

    const ensureDay = (iso: string) => {
      if (!map.has(iso)) map.set(iso, { events: [], purchases: [] });
      return map.get(iso)!;
    };

    // Paydays (15th & 30th or last day of Feb)
    const payDay15 = `${monthPrefix}-15`;
    ensureDay(payDay15).events.push({
      id: 'pay-15',
      kind: 'payday',
      title: '15th Salary Payday',
      subtitle: workspace.salarySchedule === 'monthly' ? 'Monthly payroll cycle' : '15th cutoff allocation',
      amount: workspace.salarySchedule === 'monthly' ? workspace.monthlySalary : workspace.cutoff15Allocation,
    });

    if (workspace.salarySchedule === 'bimonthly') {
      const day30 = Math.min(30, daysInMonth);
      const payDay30 = `${monthPrefix}-${String(day30).padStart(2, '0')}`;
      ensureDay(payDay30).events.push({
        id: 'pay-30',
        kind: 'payday',
        title: `${day30}th Salary Payday`,
        subtitle: '30th cutoff allocation',
        amount: workspace.cutoff30Allocation,
      });
    }

    // Credit Card SOA, Cross-Month Due Dates & Planned Cutoff Paydays
    for (const card of creditCards) {
      const curCycle = getCardBillingCycleForSoaMonth(card, monthPrefix);
      ensureDay(curCycle.soaDateISO).events.push({
        id: `soa-${card.id}`,
        kind: 'soa',
        title: `${card.bankName} ${card.cardName} SOA`,
        subtitle: `Statement out · Due ${formatShortDate(curCycle.dueDateISO)}${
          curCycle.dueIsNextMonth ? ' (next mo)' : ''
        } · Plan pay ${formatShortDate(curCycle.plannedPayDateISO)}`,
      });

      const dueOwnerSoaMonth =
        card.dueDay < card.soaDay ? shiftMonthStr(monthPrefix, -1) : monthPrefix;
      const dueCycle = getCardBillingCycleForSoaMonth(card, dueOwnerSoaMonth);
      const isDuePaid = card.lastStatementPaidMonth === dueOwnerSoaMonth && card.statementPaidAmount > 0;
      ensureDay(dueCycle.dueDateISO).events.push({
        id: `due-${card.id}`,
        kind: 'due',
        title: `${card.bankName} ${card.cardName} Due Date${isDuePaid ? ' (Paid)' : ''}`,
        subtitle: `For ${formatShortDate(dueCycle.soaDateISO)} SOA · ${
          isDuePaid
            ? `Paid ${formatPHP(card.statementPaidAmount)}`
            : `Plan pay ${formatShortDate(dueCycle.plannedPayDateISO)} (${card.cutoffAssignment} cutoff)`
        }`,
      });

      const cutoffSoaMonth = getSoaMonthForCutoffPayday(
        monthPrefix,
        card.cutoffAssignment,
        card.soaDay
      );
      const payCycle = getCardBillingCycleForSoaMonth(card, cutoffSoaMonth, card.cutoffAssignment);
      const isCutoffPaid = card.lastStatementPaidMonth === cutoffSoaMonth && card.statementPaidAmount > 0;
      ensureDay(payCycle.plannedPayDateISO).events.push({
        id: `cc-pay-${card.id}`,
        kind: 'due',
        title: `Plan Pay: ${card.bankName} ${card.cardName}${isCutoffPaid ? ' (Paid)' : ''}`,
        subtitle: `${card.cutoffAssignment} cutoff for ${formatShortDate(payCycle.soaDateISO)} SOA · Due ${formatShortDate(payCycle.dueDateISO)}`,
      });
    }

    // Recurring Bills
    for (const bill of recurringBills) {
      if (!bill.isActive) continue;
      const bDay = Math.min(bill.dueDay, daysInMonth);
      const dueDateISO = `${monthPrefix}-${String(bDay).padStart(2, '0')}`;
      const paidForThisMonth = bill.lastPaidMonth === monthPrefix;
      const viaCard = bill.paymentMethodType === 'credit_card';
      const paidDateInMonth = Boolean(bill.lastPaidDate && bill.lastPaidDate.startsWith(monthPrefix));

      if (paidDateInMonth && bill.lastPaidDate) {
        const paidDayNum = Number(bill.lastPaidDate.slice(8, 10));
        const isAdvance = paidForThisMonth && paidDayNum < bill.dueDay;
        ensureDay(bill.lastPaidDate).events.push({
          id: `bill-paid-${bill.id}`,
          kind: 'bill',
          title: `${bill.name} (Paid)`,
          subtitle: `Paid for ${formatMonthLabel(bill.lastPaidMonth || monthPrefix)}${
            isAdvance ? ` · Advance (due ${bill.dueDay}th)` : ''
          }${viaCard ? ' · Via Credit Card' : ''}`,
          amount: bill.amount,
        });
      }

      if (bill.lastPaidDate !== dueDateISO) {
        ensureDay(dueDateISO).events.push({
          id: `bill-${bill.id}`,
          kind: 'bill',
          title: paidForThisMonth ? `${bill.name} (Already Paid)` : bill.name,
          subtitle: paidForThisMonth
            ? `${bill.cutoffCycle} cutoff · Paid${bill.lastPaidDate ? ` on ${bill.lastPaidDate}` : ''}${viaCard ? ' · Via Card' : ''}`
            : `${bill.cutoffCycle} cutoff · Unpaid${viaCard ? ' · Via Credit Card' : ''}`,
          amount: paidForThisMonth ? undefined : bill.amount,
        });
      }
    }

    // Pautang Expected Return Dates
    for (const p of pautang) {
      if (p.status === 'paid') continue;
      if (p.plannedPaymentDate.startsWith(monthPrefix)) {
        ensureDay(p.plannedPaymentDate).events.push({
          id: `pau-${p.id}`,
          kind: 'pautang',
          title: `Collect from ${p.borrowerName}`,
          subtitle: p.notes || 'Expected pautang return',
          amount: Math.max(0, p.amountLent - p.amountPaid),
        });
      }
    }

    // Borrowed Money Repayment Due Dates
    for (const d of borrowedDebts) {
      if (d.status === 'paid') continue;
      if (d.dueDate.startsWith(monthPrefix)) {
        ensureDay(d.dueDate).events.push({
          id: `debt-${d.id}`,
          kind: 'debt',
          title: `Repay ${d.lenderName}`,
          subtitle: d.notes || 'Borrowed money due date',
          amount: Math.max(0, d.amountBorrowed - d.amountRepaid),
        });
      }
    }

    // Transactions & Purchase History
    for (const tx of transactions) {
      const txDay = tx.dateISO.slice(0, 10);
      if (txDay.startsWith(monthPrefix)) {
        ensureDay(txDay).purchases.push(tx);
      }
    }

    return map;
  }, [monthPrefix, daysInMonth, workspace, creditCards, recurringBills, pautang, borrowedDebts, transactions]);

  const selectedData = dayDataMap.get(selectedDayISO) || { events: [], purchases: [] };

  const calendarCells = useMemo(() => {
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: `${monthPrefix}-${String(d).padStart(2, '0')}`,
      });
    }
    return cells;
  }, [firstWeekday, daysInMonth, monthPrefix]);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setCursorDate(next);
    const nextPrefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    setSelectedDayISO(`${nextPrefix}-01`);
  };

  return (
    <div className="space-y-5 pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Monthly Calendar + Twin Vibrant Stat Cards + Donut Breakdown */}
        <div className="lg:col-span-7 space-y-5">
          {/* Monthly Grid Card */}
          <section className="rounded-3xl glass-surface p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h1 className="text-xl font-bold tracking-tight break-words">{monthLabel}</h1>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Tap any date for paydays, SOA/due reminders &amp; purchase history
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:bg-[var(--capy-surface-muted)]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCursorDate(new Date(now.getFullYear(), now.getMonth(), 1));
                    setSelectedDayISO(getTodayISO(now));
                  }}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:bg-[var(--capy-surface-muted)]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--capy-text-muted)]">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" />Payday</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500" />Card Due / Bill</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" />Card SOA</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#F97316]" />Pautang / Spend</span>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--capy-text-muted)]">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <div key={`${d}-${i}`} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
                }
                const data = dayDataMap.get(cell.iso);
                const isSelected = selectedDayISO === cell.iso;
                const isToday = cell.iso === todayISO;

                const hasPayday = data?.events.some((e) => e.kind === 'payday');
                const hasDueOrBill = data?.events.some((e) => e.kind === 'due' || e.kind === 'bill' || e.kind === 'debt');
                const hasSoa = data?.events.some((e) => e.kind === 'soa');
                const hasPurchaseOrPautang =
                  (data?.purchases.length ?? 0) > 0 || data?.events.some((e) => e.kind === 'pautang');

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDayISO(cell.iso!)}
                    className={`h-12 sm:h-14 rounded-2xl p-1 flex flex-col items-center justify-center gap-1 transition-all ${
                      isSelected
                        ? 'bg-[var(--capy-accent-soft)]'
                        : isToday
                          ? 'ring-1 ring-[#F97316]/60 bg-[var(--capy-bg)]'
                          : 'hover:bg-[var(--capy-surface-muted)]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono-num transition-colors ${
                        isSelected
                          ? 'bg-[var(--capy-accent)] text-white font-bold shadow-sm'
                          : isToday
                            ? 'text-[#F97316] font-bold'
                            : 'text-[var(--capy-text)] font-medium'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <div className="flex items-center gap-1 h-1.5">
                      {hasPayday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                      {hasDueOrBill && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                      {hasSoa && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                      {hasPurchaseOrPautang && <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Daily Agenda & Purchase History Timeline */}
        <section className="lg:col-span-5 rounded-3xl glass-surface p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-[var(--capy-text-muted)]">Daily Agenda &amp; Timeline</p>
            <h2 className="text-lg font-bold font-mono-num mt-0.5">{selectedDayISO}</h2>
          </div>

          {/* Scheduled Events */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
              Scheduled Milestones ({selectedData.events.length})
            </h3>
            {selectedData.events.length === 0 ? (
              <p className="text-xs text-[var(--capy-text-muted)] rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-3.5">
                No paydays, card due dates, or bills on this date.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedData.events.map((ev) => {
                  const evTile =
                    ev.kind === 'payday'
                      ? { bg: 'bg-emerald-500 text-white', Icon: Wallet }
                      : ev.kind === 'pautang'
                        ? { bg: 'bg-amber-500 text-white', Icon: HandCoins }
                        : ev.kind === 'debt'
                          ? { bg: 'bg-rose-500 text-white', Icon: HandCoins }
                          : ev.kind === 'bill'
                            ? { bg: 'bg-orange-500 text-white', Icon: Receipt }
                            : { bg: 'bg-blue-600 text-white', Icon: CreditCard };
                  const EvIcon = evTile.Icon;
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className={`w-9 h-9 rounded-xl ${evTile.bg} flex items-center justify-center shrink-0 shadow-xs`}>
                          <EvIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold break-words">{ev.title}</p>
                          <p className="text-xs text-[var(--capy-text-muted)] break-words">{ev.subtitle}</p>
                        </div>
                      </div>
                      {typeof ev.amount === 'number' && (
                        <span className="text-sm font-bold font-mono-num shrink-0">{formatPHP(ev.amount)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Purchase History Timeline */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--capy-border)]">
            <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
              Purchase &amp; Transaction History ({selectedData.purchases.length})
            </h3>
            {selectedData.purchases.length === 0 ? (
              <p className="text-xs text-[var(--capy-text-muted)] rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-3.5">
                No food, shopping, or cash entries logged on this date.
              </p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4 bg-[var(--capy-bg)]">
                {selectedData.purchases.map((tx) => {
                  const timePart = tx.dateISO.includes('T') ? tx.dateISO.split('T')[1]?.slice(0, 5) : '';
                  const isDeposit = tx.type === 'income';
                  const isTransfer = tx.type === 'transfer';
                  const isWithdrawal = tx.category === 'Cash Withdrawal';
                  return (
                    <div key={tx.id} className="py-3 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <CategoryIconTile tx={tx} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">
                            {isDeposit
                              ? `Deposit · ${tx.merchant}`
                              : isTransfer
                                ? `Transfer · ${tx.merchant}`
                                : isWithdrawal
                                  ? `Withdraw · ${tx.merchant}`
                                  : tx.merchant}
                          </p>
                          <p className="text-xs text-[var(--capy-text-muted)] truncate">
                            {timePart ? `${timePart} · ` : ''}
                            {isTransfer
                              ? `${tx.sourceLabel} → ${tx.targetLabel || tx.merchant}${tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`
                              : `${tx.platform} · ${tx.category} · ${tx.sourceLabel}${isWithdrawal && tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`}
                          </p>
                          {tx.notes && (
                            <p className="text-[11px] text-[var(--capy-text-muted)] mt-0.5 break-words">{tx.notes}</p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-sm font-bold font-mono-num shrink-0 self-end min-[420px]:self-auto ${
                          isDeposit
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isTransfer
                              ? 'text-sky-700 dark:text-sky-400'
                              : isWithdrawal
                                ? 'text-rose-600 dark:text-rose-400'
                                : ''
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
          </div>
        </section>
      </div>

      {/* Bottom Monthly Summary & Expense Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <div className="rounded-3xl fintech-stat-green p-5 text-white relative overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="pointer-events-none absolute -right-5 -bottom-5 w-20 h-20 rounded-full bg-white/10" />
            <div className="relative space-y-1.5">
              <p className="text-xs text-white/80 font-medium">
                {monthAnalytics.isSalaryFallback ? 'Configured Salary' : 'Monthly Inflow'}
              </p>
              <p className="text-2xl font-bold font-mono-num tracking-tight break-words">
                {formatPHP(monthAnalytics.displayInflow)}
              </p>
              <div className="pt-1 flex items-center gap-2 text-xs text-white/85">
                <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">{formatMonthLabel(monthPrefix)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-3xl fintech-stat-coral p-5 text-white relative overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="pointer-events-none absolute -right-5 -bottom-5 w-20 h-20 rounded-full bg-white/10" />
            <div className="relative space-y-1.5">
              <p className="text-xs text-white/80 font-medium">Total Expense</p>
              <p className="text-2xl font-bold font-mono-num tracking-tight break-words">
                {formatPHP(monthAnalytics.totalExpense)}
              </p>
              <div className="pt-1 flex items-center gap-2 text-xs text-white/85">
                <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                  <Receipt className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">{formatMonthLabel(monthPrefix)} Spend</span>
              </div>
            </div>
          </div>
        </div>

        <section className="lg:col-span-7 rounded-3xl glass-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-tight">Expense Breakdown</h2>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Category share for {formatMonthLabel(monthPrefix)}
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-[#F97316]">
              {formatPHP(monthAnalytics.totalExpense)}
            </span>
          </div>

          {monthAnalytics.categories.length === 0 ? (
            <p className="text-xs text-[var(--capy-text-muted)] py-6 text-center rounded-2xl border border-dashed border-[var(--capy-border)]">
              No expenses recorded for {formatMonthLabel(monthPrefix)} yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-6 space-y-2.5 min-w-0">
                {monthAnalytics.categories.map((cat) => (
                  <div key={cat.name} className="flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-medium truncate">{cat.name}</span>
                    </span>
                    <span className="font-mono-num font-bold shrink-0">
                      {cat.pct}% <span className="text-[var(--capy-text-muted)] font-normal">({formatPHP(cat.value, true)})</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="sm:col-span-6 h-44 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={monthAnalytics.categories}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {monthAnalytics.categories.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatPHP(Number(val ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] text-[var(--capy-text-muted)]">Month</span>
                  <span className="text-xs font-bold font-mono-num">
                    {formatPHP(monthAnalytics.totalExpense, true)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
