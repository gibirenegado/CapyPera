import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, HandCoins, Receipt, ShoppingBag, Wallet } from 'lucide-react';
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

    // Recurring Bills (reflecting advance payment dates & credit-card method)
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-16">
      {/* Monthly Grid */}
      <section className="lg:col-span-7 rounded-3xl glass-surface p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight break-words">{monthLabel}</h1>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Tap any date for paydays, SOA/due reminders & purchase history
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]"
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
              className="min-h-[40px] px-3 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--capy-text-muted)]">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-600" />Payday</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-600" />Card Due / Bill</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-600" />Card SOA</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" />Pautang / Purchases</span>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--capy-text-muted)]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
            }
            const data = dayDataMap.get(cell.iso);
            const isSelected = selectedDayISO === cell.iso;
            const isToday = cell.iso === getTodayISO();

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
                className={`h-14 sm:h-16 rounded-2xl border p-1.5 flex flex-col items-center justify-between transition-colors ${
                  isSelected
                    ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] font-bold'
                    : isToday
                      ? 'border-[var(--capy-accent)]/50 bg-[var(--capy-bg)]'
                      : 'border-[var(--capy-border)] bg-[var(--capy-bg)] hover:bg-[var(--capy-surface-muted)]'
                }`}
              >
                <span className="text-xs font-mono-num">{cell.day}</span>
                <div className="flex items-center gap-1">
                  {hasPayday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
                  {hasDueOrBill && <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />}
                  {hasSoa && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                  {hasPurchaseOrPautang && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Agenda & Purchase History Timeline */}
      <section className="lg:col-span-5 rounded-3xl glass-surface p-5 sm:p-6 space-y-5">
        <div>
          <p className="text-xs font-medium text-[var(--capy-text-muted)]">Daily Agenda & Timeline</p>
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
              {selectedData.events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-xl bg-[var(--capy-surface-muted)] flex items-center justify-center shrink-0">
                      {ev.kind === 'payday' ? (
                        <Wallet className="w-4 h-4 text-emerald-600" />
                      ) : ev.kind === 'pautang' ? (
                        <HandCoins className="w-4 h-4 text-amber-600" />
                      ) : ev.kind === 'debt' ? (
                        <HandCoins className="w-4 h-4 text-rose-600" />
                      ) : ev.kind === 'bill' ? (
                        <Receipt className="w-4 h-4 text-rose-600" />
                      ) : (
                        <CreditCard className="w-4 h-4 text-blue-600" />
                      )}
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
              ))}
            </div>
          )}
        </div>

        {/* Purchase History Timeline */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--capy-border)]">
          <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
            Purchase & Transaction History ({selectedData.purchases.length})
          </h3>
          {selectedData.purchases.length === 0 ? (
            <p className="text-xs text-[var(--capy-text-muted)] rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-3.5">
              No food, shopping, or cash entries logged on this date.
            </p>
          ) : (
            <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4 bg-[var(--capy-bg)]">
              {selectedData.purchases.map((tx) => {
                const timePart = tx.dateISO.includes('T') ? tx.dateISO.split('T')[1] : '';
                const isDeposit = tx.type === 'income';
                const isTransfer = tx.type === 'transfer';
                const isWithdrawal = tx.category === 'Cash Withdrawal';
                return (
                  <div key={tx.id} className="py-3 flex flex-col min-[420px]:flex-row min-[420px]:items-start justify-between gap-2 min-w-0">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      {isDeposit ? (
                        <ArrowUpRight className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : isTransfer ? (
                        <ArrowLeftRight className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                      ) : isWithdrawal ? (
                        <ArrowDownToLine className="w-4 h-4 text-[var(--capy-accent)] mt-0.5 shrink-0" />
                      ) : (
                        <ShoppingBag className="w-4 h-4 text-[var(--capy-accent)] mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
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
                              ? 'text-[var(--capy-accent)]'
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
  );
};
