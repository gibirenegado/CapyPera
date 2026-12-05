import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useFinance } from '../context/FinanceContext';
import { formatPHP } from '../lib/financeMath';
import { DEFAULT_SHOPPING_PLATFORMS } from '../types/finance';

interface TransactionHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

export const TransactionHistoryModal: React.FC<TransactionHistoryModalProps> = ({ open, onClose }) => {
  const { transactions, accounts, creditCards, workspace, deleteTransaction } = useFinance();

  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [platformFilter, setPlatformFilter] = useState('ALL');

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      const m = tx.dateISO.slice(0, 7);
      if (m.length === 7) set.add(m);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const sourceOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string }> = [];
    creditCards.forEach((c) => {
      opts.push({ id: c.id, label: `Card: ${c.bankName} ${c.cardName}` });
    });
    accounts.forEach((a) => {
      opts.push({ id: a.id, label: `Account: ${a.name}` });
    });
    return opts;
  }, [creditCards, accounts]);

  const platformOptions = useMemo(() => {
    return [...DEFAULT_SHOPPING_PLATFORMS, ...(workspace.customPlatforms || [])];
  }, [workspace.customPlatforms]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (search.trim()) count++;
    if (monthFilter !== 'ALL') count++;
    if (typeFilter !== 'ALL') count++;
    if (paymentMethodFilter !== 'ALL') count++;
    if (sourceFilter !== 'ALL') count++;
    if (platformFilter !== 'ALL') count++;
    return count;
  }, [search, monthFilter, typeFilter, paymentMethodFilter, sourceFilter, platformFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (monthFilter !== 'ALL' && !tx.dateISO.startsWith(monthFilter)) return false;
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (paymentMethodFilter !== 'ALL' && tx.paymentMethod !== paymentMethodFilter) return false;
      if (sourceFilter !== 'ALL' && tx.sourceId !== sourceFilter) return false;
      if (platformFilter !== 'ALL' && tx.platform !== platformFilter) return false;
      if (q) {
        const hay = `${tx.merchant} ${tx.category} ${tx.platform} ${tx.sourceLabel} ${tx.targetLabel || ''} ${tx.notes} ${tx.borrowerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, monthFilter, typeFilter, paymentMethodFilter, sourceFilter, platformFilter, search]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    filtered.forEach((tx) => {
      if (tx.type === 'income') inflow += tx.amount;
      else if (tx.type === 'transfer') {
        if (tx.fee) outflow += tx.fee;
      } else {
        outflow += tx.amount + (tx.fee || 0);
      }
    });
    return { inflow, outflow };
  }, [filtered]);

  if (!open) return null;

  const filterSummaryText = [
    monthFilter === 'ALL' ? 'All Months' : `Month: ${monthFilter}`,
    typeFilter === 'ALL' ? 'All Types' : `Type: ${typeFilter}`,
    paymentMethodFilter === 'ALL' ? 'All Modes' : `Mode: ${paymentMethodFilter}`,
    sourceFilter === 'ALL'
      ? 'All Cards/Accounts'
      : sourceOptions.find((s) => s.id === sourceFilter)?.label || sourceFilter,
    platformFilter === 'ALL' ? 'All Platforms' : `Platform: ${platformFilter}`,
  ].join(' · ');

  const fileSlug = [
    'capypera-transactions',
    monthFilter === 'ALL' ? 'all' : monthFilter,
    paymentMethodFilter === 'ALL' ? '' : paymentMethodFilter,
  ]
    .filter(Boolean)
    .join('-');

  const handleDownloadExcel = () => {
    const rows = filtered.map((tx) => ({
      'Date & Time': tx.dateISO.replace('T', ' '),
      Type: tx.type,
      Merchant: tx.merchant,
      Category: tx.category,
      Platform: tx.platform,
      'Payment Mode': tx.paymentMethod.toUpperCase(),
      'Card / Account': tx.type === 'transfer' && tx.targetLabel ? `${tx.sourceLabel} -> ${tx.targetLabel}` : tx.sourceLabel,
      'Amount (PHP)': tx.type === 'income' ? tx.amount : -tx.amount,
      'Fee (PHP)': tx.fee || 0,
      'Cutoff Cycle': tx.cutoffCycle,
      'For Someone Else': tx.isForSomeoneElse ? tx.borrowerName || 'Yes' : 'No',
      Notes: tx.notes,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 12 },
      { wch: 28 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 26 },
      { wch: 14 },
      { wch: 10 },
      { wch: 12 },
      { wch: 16 },
      { wch: 28 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Transactions');
    XLSX.writeFile(wb, `${fileSlug}.xlsx`);
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(16);
    doc.text('CapyPera — Transaction History', 40, 40);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Filters: ${filterSummaryText}`, 40, 58);
    doc.text(
      `Entries: ${filtered.length}   |   Inflow: PHP ${totals.inflow.toLocaleString('en-PH', { minimumFractionDigits: 2 })}   |   Outflow: PHP ${totals.outflow.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`,
      40,
      73
    );

    autoTable(doc, {
      startY: 88,
      head: [['Date & Time', 'Type', 'Merchant', 'Category', 'Platform', 'Mode', 'Card / Account', 'Amount (PHP)']],
      body: filtered.map((tx) => [
        tx.dateISO.replace('T', ' '),
        tx.type,
        tx.merchant,
        tx.category,
        tx.platform,
        tx.paymentMethod.toUpperCase(),
        tx.type === 'transfer' && tx.targetLabel ? `${tx.sourceLabel} -> ${tx.targetLabel}` : tx.sourceLabel,
        `${tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-'}PHP ${tx.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}${tx.fee ? ` (Fee ${tx.fee.toFixed(2)})` : ''}`,
      ]),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [63, 98, 77] },
    });

    doc.save(`${fileSlug}.pdf`);
  };

  const resetFilters = () => {
    setSearch('');
    setMonthFilter('ALL');
    setTypeFilter('ALL');
    setPaymentMethodFilter('ALL');
    setSourceFilter('ALL');
    setPlatformFilter('ALL');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl max-h-[88dvh] flex flex-col rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)] overflow-hidden">
        {/* Compact Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--capy-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">All Transaction History</h2>
            <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
              {filtered.length} of {transactions.length} entries · Inflow{' '}
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {formatPHP(totals.inflow)}
              </span>{' '}
              · Outflow <span className="text-[var(--capy-text)] font-semibold">{formatPHP(totals.outflow)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilterPopover(true)}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                activeFilterCount > 0
                  ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]'
                  : 'border-[var(--capy-border)] bg-[var(--capy-bg)] hover:bg-[var(--capy-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{activeFilterCount > 0 ? `Filter (${activeFilterCount})` : 'Filter'}</span>
            </button>

            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleDownloadExcel}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleDownloadPDF}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close transaction history"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Active Filter Readout (only when filters applied) */}
        {activeFilterCount > 0 && (
          <div className="px-5 sm:px-6 py-2 border-b border-[var(--capy-border)] bg-[var(--capy-bg)] flex items-center justify-between gap-3 text-xs">
            <span className="text-[var(--capy-text-muted)] truncate">
              Active: {search.trim() ? `"${search.trim()}" · ` : ''}
              {filterSummaryText}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-[var(--capy-accent)] hover:underline whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {/* Spacious Scrollable History List */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 divide-y divide-[var(--capy-border)]">
          {filtered.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm text-[var(--capy-text-muted)]">No transactions match your current filters.</p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-[var(--capy-accent)] hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            filtered.map((tx) => {
              const isDeposit = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const isWithdrawal = tx.category === 'Cash Withdrawal';
              return (
                <div key={tx.id} className="py-3.5 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2 min-[420px]:gap-3 min-w-0">
                  <div className="min-w-0">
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
                      {tx.dateISO.replace('T', ' ')} ·{' '}
                      {isTransfer
                        ? `${tx.sourceLabel} → ${tx.targetLabel || tx.merchant}${tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`
                        : `${tx.category} · ${tx.platform} · ${tx.paymentMethod.toUpperCase()} (${tx.sourceLabel})${isWithdrawal && tx.fee ? ` · Fee ${formatPHP(tx.fee)}` : ''}`}
                      {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                    </p>
                    {tx.notes && (
                      <p className="text-[11px] text-[var(--capy-text-muted)] break-words mt-0.5">{tx.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between min-[420px]:justify-end gap-2 shrink-0">
                    <span
                      className={`text-sm font-bold font-mono-num ${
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
                    <button
                      type="button"
                      onClick={() => deleteTransaction(tx.id)}
                      aria-label={`Delete ${tx.merchant}`}
                      className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pop-out Filter Dialog */}
        {showFilterPopover && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-backdrop-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowFilterPopover(false);
            }}
          >
            <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold">Filter Transactions</h3>
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Narrow down entries before viewing or exporting
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilterPopover(false)}
                  aria-label="Close filter popout"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Search
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--capy-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Merchant, notes, borrower..."
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Month
                    </label>
                    <select
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                    >
                      <option value="ALL">All Months</option>
                      {availableMonths.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Entry Type
                    </label>
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                    >
                      <option value="ALL">All Types</option>
                      <option value="expense">Expense</option>
                      <option value="card_charge">Card Charge</option>
                      <option value="income">Deposit / Income</option>
                      <option value="transfer">Fund Transfer</option>
                      <option value="payment">Withdraw / Payment</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={paymentMethodFilter}
                      onChange={(e) => setPaymentMethodFilter(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                    >
                      <option value="ALL">All Modes</option>
                      <option value="cash">Cash</option>
                      <option value="ewallet">E-Wallet</option>
                      <option value="bank">Bank</option>
                      <option value="credit_card">Credit Card</option>
                      <option value="spaylater">SPayLater</option>
                      <option value="lazpaylater">LazPayLater</option>
                      <option value="cod">COD</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Platform
                    </label>
                    <select
                      value={platformFilter}
                      onChange={(e) => setPlatformFilter(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                    >
                      <option value="ALL">All Platforms</option>
                      {platformOptions.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Specific Card / Account
                  </label>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="ALL">All Cards & Accounts</option>
                    {sourceOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium hover:bg-[var(--capy-surface-muted)]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilterPopover(false)}
                  className="flex-[2] min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90"
                >
                  Apply ({filtered.length})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
