import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Filter,
  Pencil,
  Plus,
  Receipt,
  ShoppingBag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  formatMonthLabel,
  formatOrdinalDay,
  formatPHP,
  formatShortDate,
  getCardBillingCycleForSoaMonth,
  getCurrentMonthKey,
  getDefaultShopBillingPreset,
  inferUpcomingCutoff,
  type ShopBillingSummary,
} from '../lib/financeMath';
import {
  BNPL_TERM_PRESETS,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type CutoffCycle,
  type PaymentMethod,
  type Transaction,
  type TransactionType,
} from '../types/finance';

interface ShopBillingModalProps {
  open: boolean;
  platformName: string;
  summary?: ShopBillingSummary;
  orderStats: { count: number; total: number };
  isCustomPlatform: boolean;
  onClose: () => void;
  onPrefillOrder: (platformName: string, asInstallment: boolean) => void;
  onFilterHistory: (platformName: string) => void;
}

const SHOP_COLORS = [
  '#EE4D2D',
  '#0F146D',
  '#1F2937',
  '#E02E24',
  '#3F624D',
  '#B45309',
  '#16A34A',
];

function toDateTimeLocalValue(dateISO: string): string {
  if (!dateISO) return '';
  if (dateISO.length >= 16 && dateISO[10] === 'T') return dateISO.slice(0, 16);
  if (dateISO.length === 10) return `${dateISO}T12:00`;
  return dateISO;
}

export const ShopBillingModal: React.FC<ShopBillingModalProps> = ({
  open,
  platformName,
  summary,
  orderStats,
  isCustomPlatform,
  onClose,
  onPrefillOrder,
  onFilterHistory,
}) => {
  const {
    accounts,
    creditCards,
    transactions,
    saveShopBillingAccount,
    ensureShopBillingAccount,
    payShopStatement,
    deleteShopBillingAccount,
    advanceInstallmentTerm,
    toggleInstallmentBorrowerPaid,
    deleteInstallment,
    updateTransaction,
    deleteTransaction,
    removeCustomPlatform,
  } = useFinance();

  const preset = useMemo(() => getDefaultShopBillingPreset(platformName), [platformName]);
  const existingShop = summary?.shop;

  const [hasSoaDue, setHasSoaDue] = useState<boolean>(() => existingShop?.hasSoaDue ?? false);
  const [installmentEnabled, setInstallmentEnabled] = useState<boolean>(
    () => existingShop?.installmentEnabled ?? false
  );
  const [allowedInstallmentTerms, setAllowedInstallmentTerms] = useState<number[]>(() =>
    existingShop?.allowedInstallmentTerms?.length
      ? existingShop.allowedInstallmentTerms
      : [...BNPL_TERM_PRESETS]
  );
  const [billingLabel, setBillingLabel] = useState<string>(
    () => existingShop?.billingLabel || preset.billingLabel
  );
  const [totalLimit, setTotalLimit] = useState<string>(
    () => String(existingShop?.totalLimit ?? preset.totalLimit)
  );
  const [soaDay, setSoaDay] = useState<string>(() => String(existingShop?.soaDay ?? preset.soaDay));
  const [dueDay, setDueDay] = useState<string>(() => String(existingShop?.dueDay ?? preset.dueDay));
  const [cutoffAssignment, setCutoffAssignment] = useState<CutoffCycle>(
    () => existingShop?.cutoffAssignment ?? preset.cutoffAssignment
  );
  const [accentColor, setAccentColor] = useState<string>(
    () => existingShop?.accentColor || preset.accentColor
  );

  // Statement payment inline panel
  const [showPayPanel, setShowPayPanel] = useState(false);
  const [payAmount, setPayAmount] = useState<string>(() =>
    summary && summary.monthlyDueRemaining > 0 ? String(summary.monthlyDueRemaining) : ''
  );
  const [payAccountId, setPayAccountId] = useState<string>(() => accounts[0]?.id || '');

  // Inline transaction editor state
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editMerchant, setEditMerchant] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('Online Shopping');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('ewallet');
  const [editSourceId, setEditSourceId] = useState('');
  const [editDateISO, setEditDateISO] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editForSomeoneElse, setEditForSomeoneElse] = useState(false);
  const [editBorrowerName, setEditBorrowerName] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const curMonth = getCurrentMonthKey();

  const previewSoa = Math.min(31, Math.max(1, parseInt(soaDay, 10) || preset.soaDay));
  const previewDue = Math.min(31, Math.max(1, parseInt(dueDay, 10) || preset.dueDay));
  const previewCycle = useMemo(
    () =>
      getCardBillingCycleForSoaMonth(
        { soaDay: previewSoa, dueDay: previewDue, cutoffAssignment },
        curMonth
      ),
    [previewSoa, previewDue, cutoffAssignment, curMonth]
  );

  const shopTransactions = useMemo(() => {
    const platLower = platformName.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (tx.type === 'transfer' || tx.type === 'income') return false;
        const matchesPlatform = tx.platform.trim().toLowerCase() === platLower;
        const matchesShopId = Boolean(existingShop?.id && tx.sourceId === existingShop.id);
        return matchesPlatform || matchesShopId;
      })
      .sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  }, [transactions, platformName, existingShop]);

  if (!open) return null;

  const activeInsts = summary?.activeInstallments || [];

  const editIsCardMethod =
    editPaymentMethod === 'credit_card' ||
    editPaymentMethod === 'spaylater' ||
    editPaymentMethod === 'lazpaylater' ||
    editPaymentMethod === 'shop_paylater';
  const editIsBnplDirect =
    editPaymentMethod === 'spaylater' ||
    editPaymentMethod === 'lazpaylater' ||
    editPaymentMethod === 'shop_paylater';

  const startEditingTx = (tx: Transaction) => {
    setError(null);
    setEditingTxId(tx.id);
    setEditMerchant(tx.merchant);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category || 'Online Shopping');
    setEditPaymentMethod(tx.paymentMethod);
    const isBnpl =
      tx.paymentMethod === 'spaylater' ||
      tx.paymentMethod === 'lazpaylater' ||
      tx.paymentMethod === 'shop_paylater';
    if (isBnpl && (!tx.sourceId || (existingShop && tx.sourceId === existingShop.id))) {
      setEditSourceId('bnpl-direct');
    } else {
      setEditSourceId(tx.sourceId || accounts[0]?.id || creditCards[0]?.id || '');
    }
    setEditDateISO(toDateTimeLocalValue(tx.dateISO));
    setEditNotes(tx.notes || '');
    setEditForSomeoneElse(Boolean(tx.isForSomeoneElse));
    setEditBorrowerName(tx.borrowerName || '');
  };

  const handleEditPaymentMethodChange = (pm: PaymentMethod) => {
    setEditPaymentMethod(pm);
    if (pm === 'cash' || pm === 'cod') {
      const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
      setEditSourceId(cashAcc?.id || '');
    } else if (pm === 'ewallet') {
      const ew = accounts.find((a) => a.type === 'ewallet') || accounts[0];
      setEditSourceId(ew?.id || '');
    } else if (pm === 'bank') {
      const bk = accounts.find((a) => a.type === 'bank') || accounts[0];
      setEditSourceId(bk?.id || '');
    } else if (pm === 'credit_card') {
      const card = creditCards.find((c) => c.id === editSourceId) || creditCards[0];
      setEditSourceId(card?.id || '');
    } else {
      setEditSourceId('bnpl-direct');
    }
  };

  const handleSaveEditedTx = async (tx: Transaction) => {
    const parsedAmt = parseFloat(editAmount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setError('Enter a valid amount greater than ₱0.');
      return;
    }
    if (editForSomeoneElse && !editBorrowerName.trim()) {
      setError('Enter the borrower name when tagged for someone else.');
      return;
    }

    setError(null);
    setEditBusy(true);
    try {
      let resolvedSourceId = editSourceId;
      let resolvedSourceLabel = tx.sourceLabel;
      let nextCutoff: CutoffCycle | 'none' = tx.cutoffCycle;

      if (editIsBnplDirect && (editSourceId === 'bnpl-direct' || !editSourceId)) {
        const shopAcc =
          existingShop ||
          (await ensureShopBillingAccount(
            platformName,
            editPaymentMethod === 'spaylater'
              ? 'SPayLater'
              : editPaymentMethod === 'lazpaylater'
                ? 'LazPayLater'
                : undefined
          ));
        resolvedSourceId = shopAcc.id;
        resolvedSourceLabel = `${shopAcc.platformName} (${shopAcc.billingLabel})`;
        nextCutoff = shopAcc.hasSoaDue ? shopAcc.cutoffAssignment : inferUpcomingCutoff();
      } else if (editIsCardMethod) {
        const card = creditCards.find((c) => c.id === editSourceId) || creditCards[0];
        if (card) {
          resolvedSourceId = card.id;
          resolvedSourceLabel = `${card.bankName} ${card.cardName}`;
          nextCutoff = card.cutoffAssignment;
        }
      } else {
        const acc = accounts.find((a) => a.id === editSourceId) || accounts[0];
        if (acc) {
          resolvedSourceId = acc.id;
          resolvedSourceLabel = acc.name;
        }
      }

      const nextType: TransactionType =
        tx.type === 'payment' ? 'payment' : editIsCardMethod ? 'card_charge' : 'expense';

      await updateTransaction(tx.id, {
        type: nextType,
        amount: parsedAmt,
        merchant: editMerchant.trim() || `${platformName} Order`,
        category: editCategory,
        paymentMethod: editPaymentMethod,
        sourceId: resolvedSourceId,
        sourceLabel: resolvedSourceLabel,
        dateISO: editDateISO || tx.dateISO,
        notes: editNotes,
        isForSomeoneElse: editForSomeoneElse,
        borrowerName: editForSomeoneElse ? editBorrowerName.trim() : '',
        cutoffCycle: nextCutoff,
      });

      setEditingTxId(null);
      setSavedMsg(`Updated "${editMerchant.trim() || tx.merchant}"`);
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update transaction.');
    } finally {
      setEditBusy(false);
    }
  };

  const toggleTermOption = (term: number) => {
    setAllowedInstallmentTerms((prev) => {
      if (prev.includes(term)) {
        if (prev.length <= 1) return prev;
        return prev.filter((t) => t !== term);
      }
      return [...prev, term].sort((a, b) => a - b);
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasSoaDue && !installmentEnabled && activeInsts.length > 0) {
      setError(
        `This shop has ${activeInsts.length} active installment plan(s). Keep SOA & Due or Installments enabled, or settle/delete the plans first.`
      );
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveShopBillingAccount(
        {
          platformName,
          hasSoaDue,
          installmentEnabled,
          allowedInstallmentTerms: installmentEnabled ? allowedInstallmentTerms : [],
          billingLabel: billingLabel.trim() || preset.billingLabel,
          totalLimit: parseFloat(totalLimit) || 0,
          soaDay: previewSoa,
          dueDay: previewDue,
          cutoffAssignment,
          accentColor,
          isSample: existingShop?.isSample ?? false,
        },
        existingShop?.id
      );
      setSavedMsg(
        hasSoaDue || installmentEnabled
          ? `${billingLabel.trim() || preset.billingLabel} settings saved`
          : `${platformName} SOA & installment billing disabled`
      );
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save shop billing settings.');
    } finally {
      setSaving(false);
    }
  };

  const handlePayStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingShop) return;
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid payment amount.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await payShopStatement(existingShop.id, amt, payAccountId, curMonth);
      setShowPayPanel(false);
      setSavedMsg(`Recorded ${formatPHP(amt)} payment for ${existingShop.billingLabel}`);
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pay shop statement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)]">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-[var(--capy-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold tracking-tight truncate">{platformName}</h2>
                {hasSoaDue && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]">
                    {billingLabel || preset.billingLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--capy-text-muted)] font-mono-num break-words">
                {orderStats.count} orders/plans · Total {formatPHP(orderStats.total)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Quick Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onPrefillOrder(platformName, false);
                onClose();
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Order</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPrefillOrder(platformName, true);
                onClose();
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
            >
              <CalendarRange className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
              <span>Add Installment</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onFilterHistory(platformName);
                onClose();
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
            >
              <Filter className="w-3.5 h-3.5 text-[var(--capy-text-muted)]" />
              <span>Filter Main History</span>
            </button>
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {savedMsg && (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          {/* Statement Summary when configured */}
          {summary && existingShop?.hasSoaDue && (
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-3">
              <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 text-xs">
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Statement Due</p>
                  <p className="text-sm sm:text-base font-bold font-mono-num break-words">
                    {formatPHP(summary.monthlyDueRemaining)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Total Used</p>
                  <p className="text-sm sm:text-base font-bold font-mono-num break-words">
                    {formatPHP(summary.totalUsed)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Available Limit</p>
                  <p className="text-sm sm:text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                    {formatPHP(summary.availableCredit)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--capy-border)]">
                <span className="text-xs text-[var(--capy-text-muted)]">
                  {summary.cycleInfo.soaMonthKey} cycle · Pay on{' '}
                  <strong className="text-[var(--capy-text)]">
                    {formatShortDate(summary.cycleInfo.plannedPayDateISO)}
                  </strong>
                </span>
                {summary.monthlyDueRemaining > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmount(String(summary.monthlyDueRemaining));
                      setShowPayPanel((prev) => !prev);
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Pay Statement</span>
                  </button>
                )}
              </div>

              {showPayPanel && (
                <form
                  onSubmit={handlePayStatement}
                  className="pt-3 border-t border-[var(--capy-border)] space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                        Payment Amount (PHP)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                        Pay From Account
                      </label>
                      <select
                        value={payAccountId}
                        onChange={(e) => setPayAccountId(e.target.value)}
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
                      >
                        <option value="">Mark Paid Only (External)</option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({formatPHP(acc.balance)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPayPanel(false)}
                      className="min-h-[34px] px-3 rounded-lg border border-[var(--capy-border)] text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[34px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Confirm Payment
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Shop Transaction History (Editable & Deletable) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--capy-text-muted)] flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
                <span>{platformName} Transactions ({shopTransactions.length})</span>
              </h3>
            </div>

            {shopTransactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 text-center text-xs text-[var(--capy-text-muted)]">
                No {platformName} orders or charges logged yet. Tap “Log Order” above to record one.
              </div>
            ) : (
              <div className="space-y-2">
                {shopTransactions.map((tx) => {
                  const isEditing = editingTxId === tx.id;
                  const isPayment = tx.type === 'payment';
                  return (
                    <div
                      key={tx.id}
                      className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold break-words">{tx.merchant}</p>
                            {isPayment && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                                Statement Payment
                              </span>
                            )}
                            {tx.isForSomeoneElse && tx.borrowerName && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]">
                                For {tx.borrowerName}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num break-words mt-0.5">
                            {tx.dateISO.replace('T', ' ')} · {tx.category} · {tx.paymentMethod.toUpperCase()} ({tx.sourceLabel})
                          </p>
                          {tx.notes && (
                            <p className="text-[11px] text-[var(--capy-text-muted)] break-words mt-0.5">
                              {tx.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-sm font-bold font-mono-num ${
                              isPayment ? 'text-emerald-700 dark:text-emerald-400' : ''
                            }`}
                          >
                            {isPayment ? 'Paid ' : ''}
                            {formatPHP(tx.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingTxId(null) : startEditingTx(tx))}
                            aria-label={`Edit ${tx.merchant}`}
                            className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border transition-colors ${
                              isEditing
                                ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]'
                                : 'border-[var(--capy-border)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (isEditing) setEditingTxId(null);
                              await deleteTransaction(tx.id);
                              setSavedMsg(`Deleted "${tx.merchant}"`);
                              setTimeout(() => setSavedMsg(null), 2500);
                            }}
                            aria-label={`Delete ${tx.merchant}`}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-[var(--capy-border)] text-[var(--capy-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-3 border-t border-[var(--capy-border)] space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Item / Merchant
                              </label>
                              <input
                                type="text"
                                maxLength={FIELD_LIMITS.merchant}
                                value={editMerchant}
                                onChange={(e) => setEditMerchant(e.target.value)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Amount (₱)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-bold font-mono-num"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Category
                              </label>
                              <select
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
                              >
                                {EXPENSE_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Payment Method
                              </label>
                              <select
                                value={editPaymentMethod}
                                onChange={(e) => handleEditPaymentMethodChange(e.target.value as PaymentMethod)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
                              >
                                <option value="ewallet">E-Wallet</option>
                                <option value="bank">Bank Account</option>
                                <option value="cash">Cash on Hand</option>
                                <option value="credit_card">Credit Card</option>
                                <option value="spaylater">SPayLater</option>
                                <option value="lazpaylater">LazPayLater</option>
                                <option value="shop_paylater">Shop PayLater</option>
                                <option value="cod">COD</option>
                              </select>
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Source
                              </label>
                              <select
                                value={editSourceId}
                                onChange={(e) => setEditSourceId(e.target.value)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
                              >
                                {editIsBnplDirect && (
                                  <option value="bnpl-direct">
                                    {existingShop
                                      ? `${existingShop.platformName} · ${existingShop.billingLabel}`
                                      : `${platformName} PayLater`}
                                  </option>
                                )}
                                {(editIsCardMethod ? creditCards : accounts).map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {'bankName' in item ? `${item.bankName} ${item.cardName}` : item.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Date &amp; Time
                              </label>
                              <input
                                type="datetime-local"
                                value={editDateISO}
                                onChange={(e) => setEditDateISO(e.target.value)}
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs font-mono-num"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                                Notes
                              </label>
                              <input
                                type="text"
                                maxLength={FIELD_LIMITS.notes}
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                placeholder="Remarks or voucher ref"
                                className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editForSomeoneElse}
                                onChange={(e) => setEditForSomeoneElse(e.target.checked)}
                                className="w-4 h-4 accent-[var(--capy-accent)]"
                              />
                              <span>For someone else</span>
                            </label>
                            {editForSomeoneElse && (
                              <input
                                type="text"
                                maxLength={FIELD_LIMITS.borrowerName}
                                value={editBorrowerName}
                                onChange={(e) => setEditBorrowerName(e.target.value)}
                                placeholder="Borrower name"
                                className="flex-1 min-w-[140px] min-h-[34px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                              />
                            )}
                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                type="button"
                                onClick={() => setEditingTxId(null)}
                                className="min-h-[34px] px-3 rounded-lg border border-[var(--capy-border)] text-xs font-medium"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={editBusy}
                                onClick={() => handleSaveEditedTx(tx)}
                                className="min-h-[34px] px-4 rounded-lg bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                              >
                                {editBusy ? 'Saving...' : 'Save Changes'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Shop Installments */}
          {activeInsts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--capy-text-muted)]">
                Active Shop Installments ({activeInsts.length})
              </h3>
              <div className="space-y-2">
                {activeInsts.map((inst) => (
                  <div
                    key={inst.id}
                    className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{inst.itemName}</p>
                      <p className="text-xs text-[var(--capy-text-muted)] font-mono-num break-words">
                        {formatPHP(inst.monthlyAmortization)}/mo · Term {inst.paidTerms}/
                        {inst.totalTerms} · Total {formatPHP(inst.totalAmount)}
                        {inst.isBorrowed ? ` · For ${inst.borrowerName}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {inst.isBorrowed && (
                        <button
                          type="button"
                          onClick={() => toggleInstallmentBorrowerPaid(inst.id)}
                          className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold ${
                            inst.borrowerPaidCurrentMonth
                              ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--capy-border)] text-[var(--capy-text-muted)]'
                          }`}
                        >
                          {inst.borrowerPaidCurrentMonth ? 'Borrower Paid' : 'Mark Paid'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => advanceInstallmentTerm(inst.id)}
                        className="min-h-[30px] px-2.5 rounded-lg border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[11px] font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                      >
                        +1 Term
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteInstallment(inst.id)}
                        aria-label={`Delete ${inst.itemName}`}
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SOA & Due Configuration Form */}
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-4"
          >
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarClock className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold">Enable PayLater SOA &amp; Due Date</p>
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Track monthly SOA, cross-month due dates, and cutoff paydays for {platformName}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={hasSoaDue}
                onChange={(e) => setHasSoaDue(e.target.checked)}
                className="w-5 h-5 accent-[var(--capy-accent)] rounded shrink-0"
              />
            </label>

            {hasSoaDue && (
              <div className="space-y-3 pt-3 border-t border-[var(--capy-border)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      PayLater / Billing Name
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.platform}
                      value={billingLabel}
                      onChange={(e) => setBillingLabel(e.target.value)}
                      placeholder={preset.billingLabel}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      PayLater Credit Limit (PHP)
                    </label>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      value={totalLimit}
                      onChange={(e) => setTotalLimit(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      SOA Day (1–31)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={soaDay}
                      onChange={(e) => setSoaDay(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Due Day (1–31)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Pay Cutoff
                    </label>
                    <select
                      value={cutoffAssignment}
                      onChange={(e) => setCutoffAssignment(e.target.value as CutoffCycle)}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-semibold"
                    >
                      <option value="15th">15th Payday</option>
                      <option value="30th">30th Payday</option>
                    </select>
                  </div>
                </div>

                {/* Live Cross-Month SOA Preview */}
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3.5 py-2.5 text-xs space-y-1">
                  <p className="font-semibold text-[var(--capy-text)]">
                    Cycle Preview ({formatMonthLabel(curMonth)}):
                  </p>
                  <p className="text-[var(--capy-text-muted)] font-mono-num break-words">
                    SOA out <strong className="text-[var(--capy-text)]">{formatShortDate(previewCycle.soaDateISO)}</strong> ({formatOrdinalDay(previewSoa)}) · Due{' '}
                    <strong className="text-[var(--capy-text)]">{formatShortDate(previewCycle.dueDateISO)}</strong>
                    {previewCycle.dueIsNextMonth ? ' (next mo)' : ''} · Plan pay{' '}
                    <strong className="text-[var(--capy-accent)]">{formatShortDate(previewCycle.plannedPayDateISO)}</strong>
                  </p>
                </div>

                {/* Color Swatches */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--capy-text-muted)]">Badge Color</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SHOP_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setAccentColor(hex)}
                        aria-label={`Select color ${hex}`}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          accentColor === hex ? 'border-[var(--capy-text)] scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Installment Options (BNPL) Toggle + Selectable Terms */}
            <div className="pt-3 border-t border-[var(--capy-border)] space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CalendarRange className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">Enable Installment Options</p>
                    <p className="text-xs text-[var(--capy-text-muted)]">
                      Allow BNPL installment terms (1, 3, 6, 9, 12 mos) for {platformName}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={installmentEnabled}
                  onChange={(e) => setInstallmentEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[var(--capy-accent)] rounded shrink-0"
                />
              </label>

              {installmentEnabled && (
                <div className="space-y-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-3">
                  <p className="text-xs font-medium text-[var(--capy-text-muted)]">
                    Selectable Installment Terms (months)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BNPL_TERM_PRESETS.map((term) => {
                      const active = allowedInstallmentTerms.includes(term);
                      return (
                        <button
                          key={term}
                          type="button"
                          onClick={() => toggleTermOption(term)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-mono-num font-semibold border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--capy-accent)] text-white border-[var(--capy-accent)]'
                              : 'border-[var(--capy-border)] bg-[var(--capy-bg)] text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                          }`}
                        >
                          {term} {term === 1 ? 'mo' : 'mos'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                {existingShop && activeInsts.length === 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteShopBillingAccount(existingShop.id);
                      onClose();
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Remove Billing Config
                  </button>
                )}
                {isCustomPlatform && !existingShop && (
                  <button
                    type="button"
                    onClick={async () => {
                      await removeCustomPlatform(platformName);
                      onClose();
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Remove Custom Shop
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 ml-auto"
              >
                {saving ? 'Saving...' : 'Save Shop Settings'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
