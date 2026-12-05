import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  computeCardSummaries,
  computeNotificationSummary,
  computeShopBillingSummaries,
  formatPHP,
  formatShortDate,
  getCurrentMonthKey,
  getNowDateTimeLocal,
  type IncomingSalaryAlert,
} from '../lib/financeMath';
import { FIELD_LIMITS, type ActiveTab, type ExpensesSubTab } from '../types/finance';

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: ActiveTab, subTab?: ExpensesSubTab) => void;
}

interface SwipeableNotificationItemProps {
  id: string;
  onSnooze: (id: string) => void;
  children: (suppressClickRef: React.MutableRefObject<boolean>) => React.ReactNode;
}

const SwipeableNotificationItem: React.FC<SwipeableNotificationItemProps> = ({
  id,
  onSnooze,
  children,
}) => {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState(false);
  const startRef = useRef<{ x: number; y: number; lockedHorizontal: boolean; ignore: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, select, textarea')) {
      startRef.current = { x: e.clientX, y: e.clientY, lockedHorizontal: false, ignore: true };
      return;
    }
    suppressClickRef.current = false;
    startRef.current = { x: e.clientX, y: e.clientY, lockedHorizontal: false, ignore: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || start.ignore || exiting) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.lockedHorizontal) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        startRef.current = { ...start, ignore: true };
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        start.lockedHorizontal = true;
        suppressClickRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      } else {
        return;
      }
    }

    setDragX(dx);
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    startRef.current = null;
    setDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (!start || start.ignore || exiting) {
      setDragX(0);
      return;
    }

    const dx = e.clientX - start.x;
    if (start.lockedHorizontal && Math.abs(dx) >= 84) {
      setExiting(true);
      setDragX(dx > 0 ? 360 : -360);
      window.setTimeout(() => {
        onSnooze(id);
      }, 170);
    } else {
      setDragX(0);
      if (start.lockedHorizontal) {
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
    }
  };

  const progress = Math.min(1, Math.abs(dragX) / 96);

  return (
    <div className="relative rounded-2xl overflow-hidden select-none">
      {/* Revealed Swipe Backdrop */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 rounded-2xl flex items-center justify-between px-4 bg-[var(--capy-surface-muted)] border border-[var(--capy-border)] text-xs font-semibold text-[var(--capy-accent)] transition-opacity ${
          Math.abs(dragX) > 4 ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          <span>Hide until tomorrow</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span>Hide until tomorrow</span>
          <Clock className="w-3.5 h-3.5" />
        </span>
      </div>

      {/* Foreground Draggable Card */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        style={{
          touchAction: 'pan-y',
          transform: `translate3d(${dragX}px, 0, 0)`,
          opacity: exiting ? 0 : Math.max(0.55, 1 - progress * 0.35),
          transition: dragging
            ? 'none'
            : 'transform 190ms cubic-bezier(0.16, 1, 0.3, 1), opacity 170ms ease',
        }}
        className="relative"
      >
        {children(suppressClickRef)}
      </div>
    </div>
  );
};

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ open, onClose, onNavigate }) => {
  const {
    workspace,
    accounts,
    pautang,
    borrowedDebts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
    dismissedSalaryCycles,
    snoozedNotifications,
    snoozeNotification,
    confirmIncomingSalary,
    dismissSalaryCycle,
  } = useFinance();

  const summary = useMemo(() => {
    const monthKey = getCurrentMonthKey();
    const cardSummaries = computeCardSummaries(creditCards, installments, transactions, monthKey, recurringBills);
    const shopSummaries = computeShopBillingSummaries(shopAccounts, installments, transactions, monthKey);
    return computeNotificationSummary(
      pautang,
      borrowedDebts,
      cardSummaries,
      shopSummaries,
      undefined,
      { workspace, transactions, dismissedSalaryCycles, snoozedNotifications }
    );
  }, [
    pautang,
    borrowedDebts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
    workspace,
    dismissedSalaryCycles,
    snoozedNotifications,
  ]);

  const [activeCycleKey, setActiveCycleKey] = useState<string | null>(null);
  const [finalAmountInput, setFinalAmountInput] = useState('');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [salaryNotes, setSalaryNotes] = useState('');
  const [savingSalary, setSavingSalary] = useState(false);
  const [confirmedToast, setConfirmedToast] = useState<string | null>(null);
  const [snoozeToast, setSnoozeToast] = useState<string | null>(null);

  const defaultBankOrWalletId = useMemo(() => {
    const bank = accounts.find((a) => a.type === 'bank');
    if (bank) return bank.id;
    return accounts[0]?.id || '';
  }, [accounts]);

  const openConfirmSalary = (alert: IncomingSalaryAlert) => {
    setActiveCycleKey(alert.cycleKey);
    setFinalAmountInput(String(alert.expectedAmount));
    setTargetAccountId(defaultBankOrWalletId);
    setSalaryNotes('');
  };

  useEffect(() => {
    if (!open) {
      setConfirmedToast(null);
      setSnoozeToast(null);
      return;
    }
    if (summary.salaryAlerts.length > 0 && !activeCycleKey) {
      const first = summary.salaryAlerts[0];
      setActiveCycleKey(first.cycleKey);
      setFinalAmountInput(String(first.expectedAmount));
      setTargetAccountId(defaultBankOrWalletId);
      setSalaryNotes('');
    } else if (summary.salaryAlerts.length === 0) {
      setActiveCycleKey(null);
    }
  }, [open, summary.salaryAlerts, activeCycleKey, defaultBankOrWalletId]);

  if (!open) return null;

  const go = (tab: ActiveTab, subTab?: ExpensesSubTab) => {
    onClose();
    onNavigate(tab, subTab);
  };

  const handleSnooze = (notifId: string) => {
    snoozeNotification(notifId);
    setSnoozeToast('Notification hidden for today. Ongoing alerts reappear tomorrow.');
  };

  const handleConfirmSalary = async (e: React.FormEvent, alert: IncomingSalaryAlert) => {
    e.preventDefault();
    const parsed = parseFloat(finalAmountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setSavingSalary(true);
    try {
      await confirmIncomingSalary({
        cycleKey: alert.cycleKey,
        cutoffCycle: alert.cutoffCycle,
        finalAmount: parsed,
        toAccountId: targetAccountId,
        label: alert.label,
        notes: salaryNotes,
        dateISO: getNowDateTimeLocal(),
      });
      setConfirmedToast(`Confirmed ${formatPHP(parsed)} for ${alert.label}`);
      setActiveCycleKey(null);
      setSalaryNotes('');
    } finally {
      setSavingSalary(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight">Notifications &amp; Due Alerts</h2>
              <p className="text-xs text-[var(--capy-text-muted)] truncate">
                {summary.totalCount > 0
                  ? `${summary.totalCount} active · Swipe any card left or right to hide until tomorrow`
                  : 'All caught up — no overdue items or upcoming dues'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--capy-surface-muted)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedToast && (
          <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/85 dark:bg-emerald-950/35 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{confirmedToast}</span>
          </div>
        )}

        {snoozeToast && (
          <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface-muted)]/90 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--capy-text-muted)]">
            <span className="inline-flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 shrink-0 text-[var(--capy-accent)]" />
              <span className="truncate">{snoozeToast}</span>
            </span>
            <button
              type="button"
              onClick={() => setSnoozeToast(null)}
              aria-label="Dismiss status notice"
              className="p-1 rounded-lg hover:bg-[var(--capy-surface)] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {summary.totalCount === 0 ? (
          <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <p className="text-sm font-semibold">Zero overdue alerts or due statements</p>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Incoming salary reminders, upcoming card due dates, pautang, and borrowed payables will appear here. Swiped ongoing reminders return tomorrow.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Incoming Salary Confirmation Alerts */}
            {summary.salaryAlerts.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--capy-text-muted)] flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Incoming Salary &amp; Payday Confirmation ({summary.salaryAlerts.length})
                </p>
                <div className="space-y-2.5">
                  {summary.salaryAlerts.map((alert) => {
                    const notifId = `salary-${alert.cycleKey}`;
                    const isExpanded = activeCycleKey === alert.cycleKey;
                    const statusText =
                      alert.daysUntil > 0
                        ? `Arriving in ${alert.daysUntil} day${alert.daysUntil === 1 ? '' : 's'} (${formatShortDate(alert.payDateISO)})`
                        : alert.daysUntil === 0
                          ? `Payday Today (${formatShortDate(alert.payDateISO)})`
                          : `Payday passed ${Math.abs(alert.daysUntil)}d ago (${formatShortDate(alert.payDateISO)})`;

                    return (
                      <SwipeableNotificationItem key={notifId} id={notifId} onSnooze={handleSnooze}>
                        {() => (
                          <div className="rounded-2xl border border-emerald-300/85 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/60 p-3.5 space-y-3">
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                  <Banknote className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold truncate">{alert.label}</p>
                                  <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 truncate">
                                    {statusText}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-start gap-1.5 shrink-0">
                                <div className="text-right">
                                  <span className="text-[10px] text-[var(--capy-text-muted)] block">Expected</span>
                                  <span className="text-sm font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
                                    {formatPHP(alert.expectedAmount)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSnooze(notifId)}
                                  aria-label="Hide until tomorrow"
                                  title="Hide until tomorrow"
                                  className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[var(--capy-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {!isExpanded ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openConfirmSalary(alert)}
                                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                                >
                                  Confirm Final Amount
                                </button>
                                <button
                                  type="button"
                                  onClick={() => dismissSalaryCycle(alert.cycleKey)}
                                  className="min-h-[38px] px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-medium text-[var(--capy-text-muted)] hover:text-[var(--capy-text)] whitespace-nowrap"
                                >
                                  Skip Cycle
                                </button>
                              </div>
                            ) : (
                              <form
                                onSubmit={(e) => handleConfirmSalary(e, alert)}
                                className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/60 space-y-2.5"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div className="min-w-0">
                                    <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                                      Final Amount Received (₱)
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0.01"
                                      required
                                      value={finalAmountInput}
                                      onChange={(e) => setFinalAmountInput(e.target.value)}
                                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-bold font-mono-num"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                                      Deposit To Account
                                    </label>
                                    <select
                                      value={targetAccountId}
                                      onChange={(e) => setTargetAccountId(e.target.value)}
                                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-medium"
                                    >
                                      {accounts.length === 0 ? (
                                        <option value="">Cash on Hand (Auto-create)</option>
                                      ) : (
                                        accounts.map((acc) => (
                                          <option key={acc.id} value={acc.id}>
                                            {acc.name} ({acc.type.toUpperCase()})
                                          </option>
                                        ))
                                      )}
                                    </select>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                                    Adjustment Note (Optional — e.g. OT, 13th month, tax)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={FIELD_LIMITS.notes - 40}
                                    value={salaryNotes}
                                    onChange={(e) => setSalaryNotes(e.target.value)}
                                    placeholder="e.g. Net pay after tax & SSS"
                                    className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                  <button
                                    type="submit"
                                    disabled={savingSalary || !(parseFloat(finalAmountInput) > 0)}
                                    className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                                  >
                                    {savingSalary ? 'Depositing...' : 'Confirm & Deposit Salary'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => dismissSalaryCycle(alert.cycleKey)}
                                    className="min-h-[40px] px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-medium text-[var(--capy-text-muted)] whitespace-nowrap"
                                  >
                                    Skip Cycle
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      </SwipeableNotificationItem>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Statement Due Date Reminders */}
            {summary.dueStatements.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--capy-text-muted)] flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
                  Statement Due Date Reminders ({summary.dueStatements.length})
                </p>
                <div className="space-y-2">
                  {summary.dueStatements.map((item) => {
                    const isOverdue = item.daysUntilDue < 0;
                    const dueText = isOverdue
                      ? `Overdue by ${Math.abs(item.daysUntilDue)}d (${formatShortDate(item.dueDateISO)})`
                      : item.daysUntilDue === 0
                        ? `Due Today (${formatShortDate(item.dueDateISO)})`
                        : `Due in ${item.daysUntilDue}d (${formatShortDate(item.dueDateISO)})`;
                    return (
                      <SwipeableNotificationItem key={item.id} id={item.id} onSnooze={handleSnooze}>
                        {(suppressClickRef) => (
                          <div
                            className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2.5 transition-colors ${
                              isOverdue
                                ? 'border-rose-300/80 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/60'
                                : 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/55'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (suppressClickRef.current) return;
                                go('wallets');
                              }}
                              className="flex-1 min-w-0 text-left flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="h-9 w-9 rounded-xl flex items-center justify-center text-white shrink-0"
                                  style={{ backgroundColor: item.accentColor }}
                                >
                                  {item.kind === 'credit_card' ? (
                                    <CreditCard className="w-4 h-4" />
                                  ) : (
                                    <ShoppingBag className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">{item.label}</p>
                                  <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 truncate">
                                    {dueText} · {item.subLabel}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-sm font-bold font-mono-num">
                                  {formatPHP(item.remainingDue)}
                                </span>
                                <ArrowUpRight className="w-4 h-4 opacity-70" />
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSnooze(item.id)}
                              aria-label="Hide until tomorrow"
                              title="Hide until tomorrow"
                              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[var(--capy-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </SwipeableNotificationItem>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pautang Alerts */}
            {(summary.overduePautang.length > 0 || summary.upcomingPautang.length > 0) && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--capy-text-muted)] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Pautang Receivables ({summary.overduePautang.length + summary.upcomingPautang.length})
                </p>
                <div className="space-y-2">
                  {[...summary.overduePautang, ...summary.upcomingPautang].map((p) => {
                    const notifId = `pautang-${p.id}`;
                    const rem = Math.max(0, p.amountLent - p.amountPaid);
                    const isOverdue = summary.overduePautang.some((o) => o.id === p.id);
                    return (
                      <SwipeableNotificationItem key={notifId} id={notifId} onSnooze={handleSnooze}>
                        {(suppressClickRef) => (
                          <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/55 p-3.5 flex items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (suppressClickRef.current) return;
                                go('expenses', 'pautang');
                              }}
                              className="flex-1 min-w-0 text-left flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold truncate">{p.borrowerName}</p>
                                <p className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                                  {isOverdue ? 'Overdue' : 'Due soon'} · Planned {formatShortDate(p.plannedPaymentDate)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-sm font-bold font-mono-num">{formatPHP(rem)}</span>
                                <ArrowUpRight className="w-4 h-4 opacity-70" />
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSnooze(notifId)}
                              aria-label="Hide until tomorrow"
                              title="Hide until tomorrow"
                              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[var(--capy-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </SwipeableNotificationItem>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Borrowed Money Alerts */}
            {(summary.overdueBorrowed.length > 0 || summary.upcomingBorrowed.length > 0) && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--capy-text-muted)] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  Money I Borrowed ({summary.overdueBorrowed.length + summary.upcomingBorrowed.length})
                </p>
                <div className="space-y-2">
                  {[...summary.overdueBorrowed, ...summary.upcomingBorrowed].map((d) => {
                    const notifId = `debt-${d.id}`;
                    const rem = Math.max(0, d.amountBorrowed - d.amountRepaid);
                    const isOverdue = summary.overdueBorrowed.some((o) => o.id === d.id);
                    return (
                      <SwipeableNotificationItem key={notifId} id={notifId} onSnooze={handleSnooze}>
                        {(suppressClickRef) => (
                          <div className="rounded-2xl border border-rose-300/80 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/60 p-3.5 flex items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (suppressClickRef.current) return;
                                go('expenses', 'borrowed');
                              }}
                              className="flex-1 min-w-0 text-left flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold truncate">Repay {d.lenderName}</p>
                                <p className="text-[11px] text-rose-700 dark:text-rose-300 truncate">
                                  {isOverdue ? 'Overdue' : 'Due soon'} · Target {formatShortDate(d.dueDate)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-sm font-bold font-mono-num">{formatPHP(rem)}</span>
                                <ArrowUpRight className="w-4 h-4 opacity-70" />
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSnooze(notifId)}
                              aria-label="Hide until tomorrow"
                              title="Hide until tomorrow"
                              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[var(--capy-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </SwipeableNotificationItem>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
