import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Minus, Plus, Split, Trash2, Users, X } from 'lucide-react';
import { formatPHP } from '../lib/financeMath';
import { FIELD_LIMITS, type SplitBillParticipant, type SplitBillSummary } from '../types/finance';

interface SplitBillModalProps {
  open: boolean;
  totalAmount: number;
  initialSplit: SplitBillSummary | null;
  onApply: (split: SplitBillSummary) => void;
  onClear: () => void;
  onClose: () => void;
}

const PRESET_COUNTS = [2, 3, 4, 5, 6, 8, 10] as const;

export const SplitBillModal: React.FC<SplitBillModalProps> = ({
  open,
  totalAmount,
  initialSplit,
  onApply,
  onClear,
  onClose,
}) => {
  const [billTotalStr, setBillTotalStr] = useState('');
  const [mode, setMode] = useState<'equal' | 'custom'>('equal');
  const [splitCount, setSplitCount] = useState<number>(2);
  const [includeMe, setIncludeMe] = useState<boolean>(true);
  const [equalGroupName, setEqualGroupName] = useState<string>('');
  const [trackInReceivables, setTrackInReceivables] = useState<boolean>(true);
  const [customRows, setCustomRows] = useState<Array<{ id: string; name: string; amountStr: string; isMe: boolean }>>([
    { id: 'me', name: 'Me (My Share)', amountStr: '', isMe: true },
    { id: 'p2', name: 'Person 2', amountStr: '', isMe: false },
  ]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const baseTotal = initialSplit?.totalAmount || totalAmount || 0;
    setBillTotalStr(baseTotal > 0 ? String(baseTotal) : '');

    if (initialSplit) {
      setMode(initialSplit.mode);
      setSplitCount(Math.max(2, initialSplit.splitCount));
      setTrackInReceivables(initialSplit.trackInReceivables);
      const meRow = initialSplit.participants.find((p) => p.isMe);
      setIncludeMe(Boolean(meRow && meRow.amount > 0) || initialSplit.mode === 'custom');
      const otherRows = initialSplit.participants.filter((p) => !p.isMe);
      if (initialSplit.mode === 'equal' && otherRows.length === 1) {
        setEqualGroupName(otherRows[0].name);
      } else {
        setEqualGroupName('');
      }
      if (initialSplit.participants.length >= 2) {
        setCustomRows(
          initialSplit.participants.map((p, idx) => ({
            id: p.id || `row-${idx}`,
            name: p.name,
            amountStr: p.amount > 0 ? String(p.amount) : '',
            isMe: p.isMe,
          }))
        );
      }
    } else {
      setMode('equal');
      setSplitCount(2);
      setIncludeMe(true);
      setEqualGroupName('');
      setTrackInReceivables(true);
      const half = baseTotal > 0 ? (Math.round((baseTotal / 2) * 100) / 100).toString() : '';
      setCustomRows([
        { id: 'me', name: 'Me (My Share)', amountStr: half, isMe: true },
        { id: 'p2', name: 'Person 2', amountStr: half, isMe: false },
      ]);
    }
  }, [open, totalAmount, initialSplit]);

  const parsedBillTotal = Math.max(0, parseFloat(billTotalStr) || 0);
  const safeCount = Math.max(2, Math.min(30, Math.round(splitCount) || 2));

  const equalPerPerson = parsedBillTotal > 0 ? Math.round((parsedBillTotal / safeCount) * 100) / 100 : 0;
  const equalMyShare = includeMe ? equalPerPerson : 0;
  const equalOthersShare = Math.max(0, Math.round((parsedBillTotal - equalMyShare) * 100) / 100);
  const equalOthersCount = includeMe ? safeCount - 1 : safeCount;

  const customComputed = useMemo(() => {
    let myShare = 0;
    let othersShare = 0;
    const participants: SplitBillParticipant[] = [];
    for (const row of customRows) {
      const amt = Math.max(0, Math.round((parseFloat(row.amountStr) || 0) * 100) / 100);
      if (row.isMe) {
        myShare += amt;
      } else {
        othersShare += amt;
      }
      participants.push({
        id: row.id,
        name: row.name.trim() || (row.isMe ? 'Me' : 'Friend'),
        amount: amt,
        isMe: row.isMe,
      });
    }
    const assigned = Math.round((myShare + othersShare) * 100) / 100;
    const diff = Math.round((parsedBillTotal - assigned) * 100) / 100;
    return { myShare, othersShare, assigned, diff, participants };
  }, [customRows, parsedBillTotal]);

  if (!open) return null;

  const handleApply = () => {
    if (parsedBillTotal <= 0) {
      setError('Enter the total bill amount greater than ₱0.');
      return;
    }

    if (mode === 'equal') {
      const label =
        equalGroupName.trim() ||
        `Split (${equalOthersCount} ${equalOthersCount === 1 ? 'person' : 'others'})`;
      const participants: SplitBillParticipant[] = [];
      if (includeMe && equalMyShare > 0) {
        participants.push({ id: 'me', name: 'Me', amount: equalMyShare, isMe: true });
      }
      if (equalOthersShare > 0) {
        participants.push({ id: 'others', name: label, amount: equalOthersShare, isMe: false });
      }
      onApply({
        mode: 'equal',
        totalAmount: parsedBillTotal,
        splitCount: safeCount,
        myShare: equalMyShare,
        othersShare: equalOthersShare,
        participants,
        trackInReceivables,
      });
      onClose();
      return;
    }

    // Custom mode
    if (customComputed.assigned <= 0) {
      setError('Enter at least one person’s share amount.');
      return;
    }
    if (parsedBillTotal > 0 && Math.abs(customComputed.diff) > 0.05) {
      setError(
        `Assigned amounts (${formatPHP(customComputed.assigned)}) must match total bill (${formatPHP(parsedBillTotal)}).`
      );
      return;
    }
    onApply({
      mode: 'custom',
      totalAmount: parsedBillTotal,
      splitCount: customRows.length,
      myShare: customComputed.myShare,
      othersShare: customComputed.othersShare,
      participants: customComputed.participants.filter((p) => p.amount > 0),
      trackInReceivables,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)] p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
              <Split className="w-4 h-4 text-[var(--capy-accent)]" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Split Bill</h3>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Separate your share from what others will pay you back
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close split bill window"
            className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Total Bill */}
        <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5">
          <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
            Total Bill Amount (PHP)
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-[var(--capy-accent)]">₱</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={billTotalStr}
              onChange={(e) => setBillTotalStr(e.target.value)}
              placeholder="10000.00"
              className="w-full bg-transparent text-2xl font-bold font-mono-num focus:outline-none"
            />
          </div>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
          <button
            type="button"
            onClick={() => {
              setMode('equal');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'equal'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Split Equally
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('custom');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'custom'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Custom Per Person
          </button>
        </div>

        {mode === 'equal' ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1.5">
                How many people splitting?
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={PRESET_COUNTS.includes(safeCount as (typeof PRESET_COUNTS)[number]) ? String(safeCount) : 'custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      setSplitCount(parseInt(e.target.value, 10));
                    }
                  }}
                  className="flex-1 min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                >
                  {PRESET_COUNTS.map((cnt) => (
                    <option key={cnt} value={cnt}>
                      {cnt} people ({cnt} ways)
                    </option>
                  ))}
                  {!PRESET_COUNTS.includes(safeCount as (typeof PRESET_COUNTS)[number]) && (
                    <option value="custom">Custom ({safeCount} people)</option>
                  )}
                </select>
                <div className="inline-flex items-center rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setSplitCount((c) => Math.max(2, c - 1))}
                    aria-label="Decrease people"
                    className="p-2.5 hover:bg-[var(--capy-surface-muted)] rounded-l-xl"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min="2"
                    max="30"
                    value={safeCount}
                    onChange={(e) => setSplitCount(parseInt(e.target.value, 10) || 2)}
                    className="w-11 text-center text-xs font-bold font-mono-num bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSplitCount((c) => Math.min(30, c + 1))}
                    aria-label="Increase people"
                    className="p-2.5 hover:bg-[var(--capy-surface-muted)] rounded-r-xl"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 py-2.5 text-xs font-medium cursor-pointer">
              <span>Include me as 1 of the {safeCount} people</span>
              <input
                type="checkbox"
                checked={includeMe}
                onChange={(e) => setIncludeMe(e.target.checked)}
                className="w-4 h-4 accent-[var(--capy-accent)]"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Who is paying you back? (optional label)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.borrowerName}
                value={equalGroupName}
                onChange={(e) => setEqualGroupName(e.target.value)}
                placeholder={`e.g. Dinner Group (${equalOthersCount} others)`}
                className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              />
            </div>

            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-accent-soft)]/50 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--capy-text-muted)]">Each person pays ({safeCount} ways)</span>
                <span className="font-mono-num font-bold text-[var(--capy-text)]">{formatPHP(equalPerPerson)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--capy-text-muted)]">My share</span>
                <span className="font-mono-num font-semibold">{formatPHP(equalMyShare)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[var(--capy-border)]">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Others’ share (To Collect)
                </span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {formatPHP(equalOthersShare)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--capy-text-muted)]">
                Input amount paid by each person
              </span>
              <button
                type="button"
                onClick={() =>
                  setCustomRows((prev) => [
                    ...prev,
                    {
                      id: `p-${Date.now()}-${prev.length + 1}`,
                      name: `Person ${prev.length + 1}`,
                      amountStr: '',
                      isMe: false,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--capy-accent)] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Person
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {customRows.map((row, idx) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.borrowerName}
                      value={row.name}
                      disabled={row.isMe}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, name: val } : r))
                        );
                      }}
                      placeholder={`Person ${idx + 1}`}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs font-medium disabled:opacity-80"
                    />
                  </div>
                  <div className={customRows.length > 2 && !row.isMe ? 'col-span-5' : 'col-span-6'}>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.amountStr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, amountStr: val } : r))
                        );
                      }}
                      placeholder="0.00"
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs font-bold font-mono-num"
                    />
                  </div>
                  {customRows.length > 2 && !row.isMe && (
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove person"
                        className="p-1.5 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {parsedBillTotal > 0 && Math.abs(customComputed.diff) > 0.05 && (
              <div className="flex items-center justify-between gap-2 text-[11px] rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2">
                <span className="text-amber-800 dark:text-amber-200 font-mono-num">
                  {customComputed.diff > 0
                    ? `${formatPHP(customComputed.diff)} unallocated`
                    : `${formatPHP(Math.abs(customComputed.diff))} over total`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const othersSum = customComputed.othersShare;
                    const forMe = Math.max(0, Math.round((parsedBillTotal - othersSum) * 100) / 100);
                    setCustomRows((prev) =>
                      prev.map((r) => (r.isMe ? { ...r, amountStr: String(forMe) } : r))
                    );
                  }}
                  className="font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap"
                >
                  Assign remaining to Me
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-accent-soft)]/50 p-3.5 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--capy-text-muted)]">My share</span>
                <span className="font-mono-num font-semibold">{formatPHP(customComputed.myShare)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Others’ share (To Collect)
                </span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {formatPHP(customComputed.othersShare)}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[var(--capy-border)] font-mono-num">
                <span className="text-[var(--capy-text-muted)]">Assigned / Total</span>
                <span
                  className={
                    Math.abs(customComputed.diff) <= 0.05
                      ? 'font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1'
                      : 'font-bold'
                  }
                >
                  {Math.abs(customComputed.diff) <= 0.05 && <CheckCircle2 className="w-3 h-3" />}
                  {formatPHP(customComputed.assigned)} / {formatPHP(parsedBillTotal)}
                </span>
              </div>
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-[var(--capy-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={trackInReceivables}
            onChange={(e) => setTrackInReceivables(e.target.checked)}
            className="w-4 h-4 accent-[var(--capy-accent)] rounded"
          />
          <Users className="w-3.5 h-3.5 text-[var(--capy-accent)] shrink-0" />
          <span>Automatically track others’ share in Pautang / Card Collectibles</span>
        </label>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          {initialSplit && (
            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="min-h-[42px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[42px] rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-[2] min-h-[42px] rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90"
          >
            Apply Split
          </button>
        </div>
      </div>
    </div>
  );
};
