import React, { useMemo } from 'react';
import { AlertCircle, ArrowUpRight, Bell, CalendarClock, CheckCircle2, CreditCard, ShoppingBag, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  computeCardSummaries,
  computeNotificationSummary,
  computeShopBillingSummaries,
  formatPHP,
  formatShortDate,
  getCurrentMonthKey,
} from '../lib/financeMath';
import type { ActiveTab, ExpensesSubTab } from '../types/finance';

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: ActiveTab, subTab?: ExpensesSubTab) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ open, onClose, onNavigate }) => {
  const { pautang, borrowedDebts, creditCards, shopAccounts, installments, transactions, recurringBills } =
    useFinance();

  const summary = useMemo(() => {
    const monthKey = getCurrentMonthKey();
    const cardSummaries = computeCardSummaries(creditCards, installments, transactions, monthKey, recurringBills);
    const shopSummaries = computeShopBillingSummaries(shopAccounts, installments, transactions, monthKey);
    return computeNotificationSummary(pautang, borrowedDebts, cardSummaries, shopSummaries);
  }, [pautang, borrowedDebts, creditCards, shopAccounts, installments, transactions, recurringBills]);

  if (!open) return null;

  const go = (tab: ActiveTab, subTab?: ExpensesSubTab) => {
    onClose();
    onNavigate(tab, subTab);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-tight">Notifications &amp; Due Alerts</h2>
              <p className="text-xs text-[var(--capy-text-muted)] truncate">
                {summary.totalCount > 0
                  ? `${summary.totalCount} active reminder${summary.totalCount > 1 ? 's' : ''} requiring attention`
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

        {summary.totalCount === 0 ? (
          <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <p className="text-sm font-semibold">Zero overdue alerts or due statements</p>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Upcoming card due dates (within 7 days), pautang, and borrowed payables will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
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
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go('wallets')}
                        className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isOverdue
                            ? 'border-rose-300/80 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/30 hover:bg-rose-100/70'
                            : 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/25 hover:bg-amber-100/70'
                        }`}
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
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono-num">
                            {formatPHP(item.remainingDue)}
                          </span>
                          <ArrowUpRight className="w-4 h-4 opacity-70" />
                        </div>
                      </button>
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
                    const rem = Math.max(0, p.amountLent - p.amountPaid);
                    const isOverdue = summary.overduePautang.some((o) => o.id === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => go('expenses', 'pautang')}
                        className="w-full text-left rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/25 hover:bg-amber-100/70 p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">{p.borrowerName}</p>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                            {isOverdue ? 'Overdue' : 'Due soon'} · Planned {formatShortDate(p.plannedPaymentDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono-num">{formatPHP(rem)}</span>
                          <ArrowUpRight className="w-4 h-4 opacity-70" />
                        </div>
                      </button>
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
                    const rem = Math.max(0, d.amountBorrowed - d.amountRepaid);
                    const isOverdue = summary.overdueBorrowed.some((o) => o.id === d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => go('expenses', 'borrowed')}
                        className="w-full text-left rounded-2xl border border-rose-300/80 dark:border-rose-800/70 bg-rose-50/75 dark:bg-rose-950/30 hover:bg-rose-100/70 p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate">Repay {d.lenderName}</p>
                          <p className="text-[11px] text-rose-700 dark:text-rose-300 truncate">
                            {isOverdue ? 'Overdue' : 'Due soon'} · Target {formatShortDate(d.dueDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono-num">{formatPHP(rem)}</span>
                          <ArrowUpRight className="w-4 h-4 opacity-70" />
                        </div>
                      </button>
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
