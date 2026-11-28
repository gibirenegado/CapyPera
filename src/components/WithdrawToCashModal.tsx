import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Banknote, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatPHP, getNowDateTimeLocal } from '../lib/financeMath';
import { FIELD_LIMITS } from '../types/finance';

interface WithdrawToCashModalProps {
  open: boolean;
  onClose: () => void;
  initialFromAccountId?: string;
  initialGroupFilter?: 'all' | 'ewallet' | 'bank';
}

const QUICK_AMOUNTS = [500, 1000, 2000, 5000] as const;

export const WithdrawToCashModal: React.FC<WithdrawToCashModalProps> = ({
  open,
  onClose,
  initialFromAccountId,
  initialGroupFilter = 'all',
}) => {
  const { accounts, withdrawToCashOnHand } = useFinance();

  const sourceAccounts = useMemo(() => {
    const eligible = accounts.filter((a) => a.type === 'ewallet' || a.type === 'bank');
    if (initialGroupFilter === 'ewallet') {
      const onlyEwallets = eligible.filter((a) => a.type === 'ewallet');
      return onlyEwallets.length > 0 ? onlyEwallets : eligible;
    }
    if (initialGroupFilter === 'bank') {
      const onlyBanks = eligible.filter((a) => a.type === 'bank');
      return onlyBanks.length > 0 ? onlyBanks : eligible;
    }
    return eligible;
  }, [accounts, initialGroupFilter]);

  const cashAccounts = useMemo(() => accounts.filter((a) => a.type === 'cash'), [accounts]);

  const [fromAccountId, setFromAccountId] = useState('');
  const [toCashAccountId, setToCashAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [dateISO, setDateISO] = useState(() => getNowDateTimeLocal());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const matchedInitial = initialFromAccountId
      ? sourceAccounts.find((a) => a.id === initialFromAccountId)
      : undefined;
    setFromAccountId(matchedInitial?.id || sourceAccounts[0]?.id || '');
    setToCashAccountId(cashAccounts[0]?.id || '');
    setAmount('');
    setNotes('');
    setDateISO(getNowDateTimeLocal());
    setError(null);
  }, [open, initialFromAccountId, sourceAccounts, cashAccounts]);

  if (!open) return null;

  const selectedSource = sourceAccounts.find((a) => a.id === fromAccountId) || sourceAccounts[0];
  const selectedCash = cashAccounts.find((a) => a.id === toCashAccountId) || cashAccounts[0];
  const parsedAmt = parseFloat(amount) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource) {
      setError('Add an E-Wallet or Bank account first to withdraw cash.');
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setError('Enter a withdrawal amount greater than ₱0.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await withdrawToCashOnHand({
        fromAccountId: selectedSource.id,
        toCashAccountId: selectedCash?.id,
        amount: parsedAmt,
        notes,
        dateISO,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record cash withdrawal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[var(--capy-text)] p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4 text-[var(--capy-accent)]" />
            </div>
            <div>
              <h3 className="text-lg font-bold tracking-tight">Withdraw to Cash on Hand</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Transfer funds from E-Wallet or Bank into physical cash
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdraw modal"
            className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sourceAccounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--capy-border)] p-5 text-center space-y-2">
            <p className="text-xs text-[var(--capy-text-muted)]">
              No E-Wallets or Bank accounts available yet. Add one in Wallets & Cards first.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Withdraw From (E-Wallet / Bank)
              </label>
              <select
                value={selectedSource?.id || ''}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              >
                {sourceAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type === 'ewallet' ? 'E-Wallet' : 'Bank'}) · {formatPHP(acc.balance)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Deposit To (Cash on Hand)
              </label>
              {cashAccounts.length > 0 ? (
                <select
                  value={selectedCash?.id || ''}
                  onChange={(e) => setToCashAccountId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {cashAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} · {formatPHP(acc.balance)}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 py-2.5 text-xs text-[var(--capy-text-muted)]">
                  A new <strong className="text-[var(--capy-text)]">Cash on Hand</strong> wallet will be created automatically.
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
              <label className="block text-xs font-medium text-[var(--capy-text-muted)]">
                Withdrawal Amount (PHP)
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
                  className="w-full bg-transparent text-2xl font-bold font-mono-num focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="min-h-[30px] px-2.5 rounded-lg border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[11px] font-semibold font-mono-num hover:bg-[var(--capy-surface-muted)]"
                  >
                    ₱{preset.toLocaleString('en-PH')}
                  </button>
                ))}
                {selectedSource && selectedSource.balance > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(selectedSource.balance))}
                    className="min-h-[30px] px-2.5 rounded-lg border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[11px] font-semibold hover:bg-[var(--capy-surface-muted)]"
                  >
                    Max
                  </button>
                )}
              </div>
            </div>

            {selectedSource && parsedAmt > 0 && (
              <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-accent-soft)]/50 px-3.5 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--capy-text-muted)] truncate">{selectedSource.name}</span>
                  <span className="font-mono-num font-semibold flex items-center gap-1 shrink-0">
                    {formatPHP(selectedSource.balance)}
                    <ArrowRight className="w-3 h-3" />
                    {formatPHP(selectedSource.balance - parsedAmt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--capy-text-muted)] truncate">
                    {selectedCash?.name || 'Cash on Hand'}
                  </span>
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                    {formatPHP(selectedCash?.balance ?? 0)}
                    <ArrowRight className="w-3 h-3" />
                    {formatPHP((selectedCash?.balance ?? 0) + parsedAmt)}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. ATM withdrawal"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium hover:bg-[var(--capy-surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-[2] min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
              >
                {saving ? 'Withdrawing...' : 'Withdraw to Cash'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
