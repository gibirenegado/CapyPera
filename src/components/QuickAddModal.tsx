import React, { useMemo, useState } from 'react';
import { X, ShoppingBag, CreditCard as CardIcon, Wallet, Users } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getNowDateTimeLocal, inferUpcomingCutoff } from '../lib/financeMath';
import {
  DEFAULT_SHOPPING_PLATFORMS,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type CutoffCycle,
  type PaymentMethod,
  type TransactionType,
} from '../types/finance';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'expense' | 'income' | 'online';
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({ open, onClose, initialMode = 'expense' }) => {
  const { accounts, creditCards, workspace, addTransaction } = useFinance();

  const allPlatforms = useMemo(
    () => [...DEFAULT_SHOPPING_PLATFORMS, ...(workspace.customPlatforms || [])],
    [workspace.customPlatforms]
  );

  const [entryMode, setEntryMode] = useState<'expense' | 'online' | 'income'>(initialMode);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(initialMode === 'online' ? 'Online Shopping' : 'Food & Dining');
  const [merchant, setMerchant] = useState('');
  const [platform, setPlatform] = useState<string>(initialMode === 'online' ? 'TikTok Shop' : 'In-Store');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('ewallet');
  const [sourceId, setSourceId] = useState<string>(() => accounts[0]?.id || '');
  const [dateISO, setDateISO] = useState<string>(() => getNowDateTimeLocal());
  const [notes, setNotes] = useState('');
  const [isForSomeoneElse, setIsForSomeoneElse] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [alsoCreatePautang, setAlsoCreatePautang] = useState(true);
  const [cutoffCycle, setCutoffCycle] = useState<CutoffCycle>(() => inferUpcomingCutoff());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isCardSource =
    paymentMethod === 'credit_card' || paymentMethod === 'spaylater' || paymentMethod === 'lazpaylater';

  const resolvedSourceList = isCardSource ? creditCards : accounts;
  const effectiveSourceId =
    resolvedSourceList.find((s) => s.id === sourceId)?.id || resolvedSourceList[0]?.id || '';

  const handleModeSwitch = (nextMode: 'expense' | 'online' | 'income') => {
    setEntryMode(nextMode);
    if (nextMode === 'online') {
      setCategory('Online Shopping');
      setPlatform('TikTok Shop');
    } else if (nextMode === 'income') {
      setCategory('Salary');
      setPlatform('In-Store');
      setPaymentMethod('bank');
      const bank = accounts.find((a) => a.type === 'bank') || accounts[0];
      if (bank) setSourceId(bank.id);
      setIsForSomeoneElse(false);
    } else {
      setCategory('Food & Dining');
      setPlatform('In-Store');
    }
  };

  const handlePaymentMethodChange = (pm: PaymentMethod) => {
    setPaymentMethod(pm);
    if (pm === 'cash' || pm === 'cod') {
      const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
      if (cashAcc) setSourceId(cashAcc.id);
    } else if (pm === 'ewallet') {
      const ew = accounts.find((a) => a.type === 'ewallet') || accounts[0];
      if (ew) setSourceId(ew.id);
    } else if (pm === 'bank') {
      const bk = accounts.find((a) => a.type === 'bank') || accounts[0];
      if (bk) setSourceId(bk.id);
    } else {
      if (creditCards[0]) setSourceId(creditCards[0].id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid amount greater than ₱0.');
      return;
    }
    if (isForSomeoneElse && !borrowerName.trim()) {
      setError('Enter the borrower’s name when charging for someone else.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const selectedCard = creditCards.find((c) => c.id === effectiveSourceId);
      const selectedAcc = accounts.find((a) => a.id === effectiveSourceId);
      const sourceLabel = isCardSource
        ? selectedCard
          ? `${selectedCard.bankName} ${selectedCard.cardName}`
          : paymentMethod.toUpperCase()
        : selectedAcc?.name || 'Cash / Wallet';

      const txType: TransactionType =
        entryMode === 'income' ? 'income' : isCardSource ? 'card_charge' : 'expense';

      await addTransaction(
        {
          type: txType,
          amount: numericAmount,
          category: entryMode === 'income' ? 'Salary' : category,
          merchant: merchant.trim() || (entryMode === 'income' ? 'Payroll / Income' : platform),
          platform,
          paymentMethod,
          sourceId: effectiveSourceId,
          sourceLabel,
          dateISO,
          notes,
          isForSomeoneElse: entryMode === 'income' ? false : isForSomeoneElse,
          borrowerName: isForSomeoneElse ? borrowerName : '',
          borrowerSettled: false,
          cutoffCycle: cutoffCycle,
          isBilled: false,
          isSample: false,
        },
        { alsoCreatePautang: !isCardSource && alsoCreatePautang }
      );
      setAmount('');
      setMerchant('');
      setNotes('');
      setBorrowerName('');
      setIsForSomeoneElse(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--capy-border)] rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-[var(--capy-border)]">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Quick Entry</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">Auto-updates your balances & cutoff totals</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {/* Entry Type Switch */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
            <button
              type="button"
              onClick={() => handleModeSwitch('expense')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                entryMode === 'expense'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              Expense / Bill
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('online')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                entryMode === 'online'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              Online Order
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('income')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                entryMode === 'income'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              Salary / Income
            </button>
          </div>

          {/* Big Peso Amount Input */}
          <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4">
            <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
              Amount (PHP)
            </label>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-[var(--capy-accent)]">₱</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-transparent text-3xl font-bold font-mono-num focus:outline-none"
              />
            </div>
          </div>

          {/* Merchant & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                {entryMode === 'income' ? 'Income Source' : 'Item / Merchant'}
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.merchant}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={
                  entryMode === 'income'
                    ? 'e.g. 15th Salary'
                    : entryMode === 'online'
                      ? 'e.g. Skincare / Charger'
                      : 'e.g. GrabFood / Jollibee'
                }
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              />
            </div>

            {entryMode !== 'income' && (
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Platform Quick Select */}
          {entryMode !== 'income' && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1.5">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Platform / Store</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {allPlatforms.map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatform(plat)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      platform === plat
                        ? 'bg-[var(--capy-accent)] text-white border-[var(--capy-accent)]'
                        : 'border-[var(--capy-border)] bg-[var(--capy-bg)] text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Payment Method & Source Account / Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                <Wallet className="w-3.5 h-3.5" />
                <span>Payment Method</span>
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => handlePaymentMethodChange(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                <option value="ewallet">E-Wallet (GCash / Maya)</option>
                <option value="cash">Cash on Hand</option>
                <option value="bank">Bank Account</option>
                {entryMode !== 'income' && (
                  <>
                    <option value="credit_card">Credit Card</option>
                    <option value="spaylater">SPayLater</option>
                    <option value="lazpaylater">LazPayLater</option>
                    <option value="cod">Cash on Delivery (COD)</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                <CardIcon className="w-3.5 h-3.5" />
                <span>{isCardSource ? 'Select Credit Card' : 'Wallet / Bank Account'}</span>
              </label>
              <select
                value={effectiveSourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                {resolvedSourceList.length === 0 ? (
                  <option value="">Default Source</option>
                ) : (
                  resolvedSourceList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {'bankName' in item ? `${item.bankName} ${item.cardName}` : item.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Date/Time & Cutoff Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Date & Time
              </label>
              <input
                type="datetime-local"
                value={dateISO}
                onChange={(e) => setDateISO(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Salary Cutoff Cycle
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                {(['15th', '30th'] as CutoffCycle[]).map((cycle) => (
                  <button
                    key={cycle}
                    type="button"
                    onClick={() => setCutoffCycle(cycle)}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      cutoffCycle === cycle
                        ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                        : 'text-[var(--capy-text-muted)]'
                    }`}
                  >
                    {cycle} Cutoff
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Charged for someone else toggle */}
          {entryMode !== 'income' && (
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Users className="w-4 h-4 text-[var(--capy-accent)]" />
                  <span>Charged / bought for someone else?</span>
                </span>
                <input
                  type="checkbox"
                  checked={isForSomeoneElse}
                  onChange={(e) => setIsForSomeoneElse(e.target.checked)}
                  className="w-5 h-5 accent-[var(--capy-accent)] rounded"
                />
              </label>

              {isForSomeoneElse && (
                <div className="space-y-2.5 pt-1">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.borrowerName}
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    placeholder="Borrower name (e.g. Ate Marga)"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                  />
                  {!isCardSource && (
                    <label className="flex items-center gap-2 text-xs text-[var(--capy-text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoCreatePautang}
                        onChange={(e) => setAlsoCreatePautang(e.target.checked)}
                        className="w-4 h-4 accent-[var(--capy-accent)] rounded"
                      />
                      <span>Also track in Pautang / Money Lent receivables</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Voucher discount, receipt ref, etc."
              className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-[var(--capy-border)] text-sm font-medium hover:bg-[var(--capy-surface-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] min-h-[46px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
