import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatPHP, getNowDateTimeLocal } from '../lib/financeMath';
import { FIELD_LIMITS } from '../types/finance';

interface TransferModalProps {
  open: boolean;
  initialFromAccountId?: string;
  onClose: () => void;
}

type DestinationType = 'bank' | 'ewallet' | 'external';

export const TransferModal: React.FC<TransferModalProps> = ({
  open,
  initialFromAccountId,
  onClose,
}) => {
  const { accounts, transferFunds } = useFinance();

  const sourceAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'bank' || a.type === 'ewallet' || a.type === 'cash'),
    [accounts]
  );

  const [fromId, setFromId] = useState('');
  const [destinationType, setDestinationType] = useState<DestinationType>('bank');
  const [toAccountId, setToAccountId] = useState('');
  const [externalRecipient, setExternalRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('');
  const [dateTimeISO, setDateTimeISO] = useState(getNowDateTimeLocal());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetAccounts = useMemo(() => {
    if (destinationType === 'external') return [];
    return accounts.filter((a) => a.type === destinationType && a.id !== fromId);
  }, [accounts, destinationType, fromId]);

  useEffect(() => {
    if (!open) return;
    const defaultFrom =
      (initialFromAccountId && sourceAccounts.find((a) => a.id === initialFromAccountId)?.id) ||
      sourceAccounts[0]?.id ||
      '';
    setFromId(defaultFrom);

    const bankTargets = accounts.filter((a) => a.type === 'bank' && a.id !== defaultFrom);
    const ewalletTargets = accounts.filter((a) => a.type === 'ewallet' && a.id !== defaultFrom);
    if (bankTargets.length > 0) {
      setDestinationType('bank');
      setToAccountId(bankTargets[0].id);
    } else if (ewalletTargets.length > 0) {
      setDestinationType('ewallet');
      setToAccountId(ewalletTargets[0].id);
    } else {
      setDestinationType('external');
      setToAccountId('');
    }
    setExternalRecipient('');
    setAmount('');
    setFee('');
    setDateTimeISO(getNowDateTimeLocal());
    setNotes('');
  }, [open, initialFromAccountId, sourceAccounts, accounts]);

  useEffect(() => {
    if (destinationType === 'external') {
      setToAccountId('');
      return;
    }
    if (!targetAccounts.some((a) => a.id === toAccountId)) {
      setToAccountId(targetAccounts[0]?.id || '');
    }
  }, [destinationType, targetAccounts, toAccountId]);

  if (!open) return null;

  const fromAcc = sourceAccounts.find((a) => a.id === fromId);
  const toAcc = targetAccounts.find((a) => a.id === toAccountId);
  const parsedAmount = parseFloat(amount) || 0;
  const parsedFee = Math.max(0, parseFloat(fee) || 0);
  const totalDeducted = parsedAmount + parsedFee;

  const canSubmit =
    Boolean(fromAcc) &&
    parsedAmount > 0 &&
    (destinationType === 'external' ? externalRecipient.trim().length > 0 : Boolean(toAcc));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !fromAcc) return;
    setSubmitting(true);
    try {
      await transferFunds({
        fromAccountId: fromAcc.id,
        destinationType,
        toAccountId: destinationType !== 'external' ? toAcc?.id : undefined,
        externalRecipient: destinationType === 'external' ? externalRecipient : undefined,
        amount: parsedAmount,
        fee: parsedFee,
        notes,
        dateISO: dateTimeISO,
      });
      onClose();
    } finally {
      setSubmitting(false);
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
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-tight">Transfer Funds</h2>
              <p className="text-xs text-[var(--capy-text-muted)] truncate">
                Move funds to another bank, e-wallet, or external recipient
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--capy-surface-muted)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sourceAccounts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-5 text-center space-y-2">
            <p className="text-sm font-semibold">No accounts available</p>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Add a bank account or e-wallet in Wallets &amp; Cards first.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                From Source Account
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              >
                {sourceAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type.toUpperCase()}) · {formatPHP(acc.balance)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Transfer Destination Type
                </label>
                <select
                  value={destinationType}
                  onChange={(e) => setDestinationType(e.target.value as DestinationType)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  <option value="bank">Another Bank Account</option>
                  <option value="ewallet">An E-Wallet</option>
                  <option value="external">External / Another Person</option>
                </select>
              </div>

              {destinationType === 'external' ? (
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Recipient / External Account
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.targetLabel}
                    value={externalRecipient}
                    onChange={(e) => setExternalRecipient(e.target.value)}
                    placeholder="e.g. Ate Mae GCash, Landbank"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Destination {destinationType === 'bank' ? 'Bank' : 'E-Wallet'}
                  </label>
                  {targetAccounts.length === 0 ? (
                    <div className="min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface-muted)] px-3 flex items-center text-xs text-[var(--capy-text-muted)]">
                      No other {destinationType === 'bank' ? 'bank' : 'e-wallet'} found
                    </div>
                  ) : (
                    <select
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                    >
                      {targetAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} · {formatPHP(acc.balance)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Transfer Amount (₱)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Transaction Fee (₱, optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0.00 (e.g. InstaPay ₱15)"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={dateTimeISO}
                  onChange={(e) => setDateTimeISO(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. InstaPay transfer"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
            </div>

            {fromAcc && parsedAmount > 0 && (
              <div className="rounded-2xl bg-[var(--capy-surface-muted)]/85 border border-[var(--capy-border)] p-3.5 text-xs space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                  <span className="text-[var(--capy-text-muted)] break-words">
                    Total deducted from {fromAcc.name}
                    {parsedFee > 0 ? ` (incl. ₱${parsedFee.toFixed(2)} fee)` : ''}
                  </span>
                  <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400 break-words">
                    -{formatPHP(totalDeducted)} → {formatPHP(fromAcc.balance - totalDeducted)}
                  </span>
                </div>
                {destinationType === 'external' ? (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                    <span className="text-[var(--capy-text-muted)]">Sent to External Recipient</span>
                    <span className="font-mono-num font-semibold text-[var(--capy-accent)] break-words">
                      {externalRecipient.trim() || 'External'} ({formatPHP(parsedAmount)})
                    </span>
                  </div>
                ) : (
                  toAcc && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                      <span className="text-[var(--capy-text-muted)] break-words">Credited to {toAcc.name}</span>
                      <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 break-words">
                        +{formatPHP(parsedAmount)} → {formatPHP(toAcc.balance + parsedAmount)}
                      </span>
                    </div>
                  )
                )}
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !canSubmit}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
              >
                {submitting ? 'Transferring...' : 'Confirm Transfer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
