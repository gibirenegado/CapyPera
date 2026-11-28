import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Filter,
  Plus,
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
  type ShopBillingSummary,
} from '../lib/financeMath';
import { FIELD_LIMITS, type CutoffCycle } from '../types/finance';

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
  '#6D28D9',
];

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
    saveShopBillingAccount,
    payShopStatement,
    deleteShopBillingAccount,
    advanceInstallmentTerm,
    toggleInstallmentBorrowerPaid,
    deleteInstallment,
    removeCustomPlatform,
  } = useFinance();

  const preset = useMemo(() => getDefaultShopBillingPreset(platformName), [platformName]);
  const existingShop = summary?.shop;

  const [hasSoaDue, setHasSoaDue] = useState<boolean>(() => existingShop?.hasSoaDue ?? false);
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

  if (!open) return null;

  const activeInsts = summary?.activeInstallments || [];

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasSoaDue && activeInsts.length > 0) {
      setError(
        `This shop has ${activeInsts.length} active installment plan(s). Keep SOA & Due enabled or settle/delete the plans first.`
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
        hasSoaDue
          ? `${billingLabel.trim() || preset.billingLabel} SOA & Due settings saved`
          : `${platformName} SOA billing disabled`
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--capy-border)] rounded-full mx-auto mt-3" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-[var(--capy-border)]">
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
              <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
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
              <span>View Orders</span>
            </button>
          </div>

          {/* Statement Summary when configured */}
          {summary && existingShop?.hasSoaDue && (
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Statement Due</p>
                  <p className="text-base font-bold font-mono-num">
                    {formatPHP(summary.monthlyDueRemaining)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Total Used</p>
                  <p className="text-base font-bold font-mono-num">
                    {formatPHP(summary.totalUsed)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--capy-text-muted)]">Available Limit</p>
                  <p className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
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
                <div className="flex items-center gap-2">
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
              </div>

              {showPayPanel && (
                <form
                  onSubmit={handlePayStatement}
                  className="pt-3 border-t border-[var(--capy-border)] space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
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
                    <div>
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
                      <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                        {formatPHP(inst.monthlyAmortization)}/mo · Term {inst.paidTerms}/
                        {inst.totalTerms} · Total {formatPHP(inst.totalAmount)}
                        {inst.isBorrowed ? ` · For ${inst.borrowerName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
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
                <div>
                  <p className="text-sm font-bold">Enable PayLater SOA & Due Date</p>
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
                  <div>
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
                  <div>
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

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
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
                  <div>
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
                  <div>
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Pay Cutoff
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                      {(['15th', '30th'] as CutoffCycle[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setCutoffAssignment(c)}
                          className={`min-h-[32px] rounded-lg text-xs font-semibold ${
                            cutoffAssignment === c
                              ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                              : 'text-[var(--capy-text-muted)]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Cross-Month SOA Preview */}
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3.5 py-2.5 text-xs space-y-1">
                  <p className="font-semibold text-[var(--capy-text)]">
                    Cycle Preview ({formatMonthLabel(curMonth)}):
                  </p>
                  <p className="text-[var(--capy-text-muted)] font-mono-num">
                    SOA out <strong className="text-[var(--capy-text)]">{formatShortDate(previewCycle.soaDateISO)}</strong> ({formatOrdinalDay(previewSoa)}) · Due{' '}
                    <strong className="text-[var(--capy-text)]">{formatShortDate(previewCycle.dueDateISO)}</strong>
                    {previewCycle.dueIsNextMonth ? ' (next mo)' : ''} · Plan pay{' '}
                    <strong className="text-[var(--capy-accent)]">{formatShortDate(previewCycle.plannedPayDateISO)}</strong>
                  </p>
                </div>

                {/* Color Swatches */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--capy-text-muted)]">Badge Color</span>
                  <div className="flex items-center gap-1.5">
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
