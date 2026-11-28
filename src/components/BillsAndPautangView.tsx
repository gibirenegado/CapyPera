import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HandCoins,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  computeBorrowedDebtTotals,
  computePautangTotals,
  formatPHP,
  getCurrentMonthKey,
  getTodayISO,
} from '../lib/financeMath';
import {
  FIELD_LIMITS,
  type BillCategory,
  type BorrowedDebt,
  type CutoffCycle,
  type Pautang,
  type RecurringBill,
} from '../types/finance';

export const BillsAndPautangView: React.FC = () => {
  const {
    accounts,
    recurringBills,
    pautang,
    borrowedDebts,
    saveRecurringBill,
    markBillPaid,
    deleteRecurringBill,
    addPautang,
    recordPautangPayment,
    deletePautang,
    addBorrowedDebt,
    recordBorrowedRepayment,
    deleteBorrowedDebt,
  } = useFinance();

  const [subTab, setSubTab] = useState<'bills' | 'pautang' | 'borrowed'>('bills');

  // Bill modal
  const [showBillModal, setShowBillModal] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);
  const [billName, setBillName] = useState('');
  const [billCategory, setBillCategory] = useState<BillCategory>('utility');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('15');
  const [billCutoff, setBillCutoff] = useState<CutoffCycle>('15th');
  const [billDefaultAcc, setBillDefaultAcc] = useState(() => accounts[0]?.id || '');
  const [billNotes, setBillNotes] = useState('');

  // Mark bill paid modal
  const [payingBill, setPayingBill] = useState<RecurringBill | null>(null);
  const [payAccountId, setPayAccountId] = useState(() => accounts[0]?.id || '');
  const [payingFinalAmount, setPayingFinalAmount] = useState('');

  // Quick update final monthly bill modal
  const [updatingAmountBill, setUpdatingAmountBill] = useState<RecurringBill | null>(null);
  const [updatedMonthlyAmount, setUpdatedMonthlyAmount] = useState('');

  // Pautang modal
  const [showPautangModal, setShowPautangModal] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [amountLent, setAmountLent] = useState('');
  const [dateLent, setDateLent] = useState(() => getTodayISO());
  const [plannedPaymentDate, setPlannedPaymentDate] = useState(() => getTodayISO());
  const [sourceAccountId, setSourceAccountId] = useState(() => accounts[0]?.id || '');
  const [deductFromAccount, setDeductFromAccount] = useState(true);
  const [pautangNotes, setPautangNotes] = useState('');

  // Pautang payment modal
  const [collectingPautang, setCollectingPautang] = useState<Pautang | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectAccountId, setCollectAccountId] = useState(() => accounts[0]?.id || '');

  // Borrowed Money (Utang Payable) modal
  const [showBorrowedModal, setShowBorrowedModal] = useState(false);
  const [lenderName, setLenderName] = useState('');
  const [amountBorrowed, setAmountBorrowed] = useState('');
  const [dateBorrowed, setDateBorrowed] = useState(() => getTodayISO());
  const [borrowedDueDate, setBorrowedDueDate] = useState(() => getTodayISO());
  const [depositAccountId, setDepositAccountId] = useState(() => accounts[0]?.id || '');
  const [addToAccount, setAddToAccount] = useState(true);
  const [borrowedNotes, setBorrowedNotes] = useState('');

  // Repay Borrowed Money modal
  const [repayingDebt, setRepayingDebt] = useState<BorrowedDebt | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayAccountId, setRepayAccountId] = useState(() => accounts[0]?.id || '');

  const curMonth = getCurrentMonthKey();
  const todayISO = getTodayISO();
  const pautangTotals = useMemo(() => computePautangTotals(pautang, todayISO), [pautang, todayISO]);
  const borrowedTotals = useMemo(
    () => computeBorrowedDebtTotals(borrowedDebts, todayISO),
    [borrowedDebts, todayISO]
  );

  const openBillModal = (bill?: RecurringBill) => {
    if (bill) {
      setEditingBill(bill);
      setBillName(bill.name);
      setBillCategory(bill.category);
      setBillAmount(String(bill.amount));
      setBillDueDay(String(bill.dueDay));
      setBillCutoff(bill.cutoffCycle);
      setBillDefaultAcc(bill.defaultAccountId || accounts[0]?.id || '');
      setBillNotes(bill.notes);
    } else {
      setEditingBill(null);
      setBillName('');
      setBillCategory('utility');
      setBillAmount('');
      setBillDueDay('15');
      setBillCutoff('15th');
      setBillDefaultAcc(accounts[0]?.id || '');
      setBillNotes('');
    }
    setShowBillModal(true);
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveRecurringBill(
      {
        name: billName,
        category: billCategory,
        amount: parseFloat(billAmount) || 0,
        dueDay: parseInt(billDueDay, 10) || 15,
        cutoffCycle: billCutoff,
        lastPaidMonth: editingBill?.lastPaidMonth || '',
        defaultAccountId: billDefaultAcc,
        notes: billNotes,
        isActive: true,
        isSample: false,
      },
      editingBill?.id
    );
    setShowBillModal(false);
  };

  const handleSavePautang = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountLent) || 0;
    if (amt <= 0) return;
    const acc = accounts.find((a) => a.id === sourceAccountId);
    await addPautang(
      {
        borrowerName,
        amountLent: amt,
        amountPaid: 0,
        dateLent,
        plannedPaymentDate,
        sourceAccountId,
        sourceLabel: acc?.name || 'Cash / Wallet',
        notes: pautangNotes,
        status: 'unpaid',
        isSample: false,
      },
      deductFromAccount
    );
    setBorrowerName('');
    setAmountLent('');
    setPautangNotes('');
    setShowPautangModal(false);
  };

  const handleSaveBorrowedDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountBorrowed) || 0;
    if (amt <= 0) return;
    const acc = accounts.find((a) => a.id === depositAccountId);
    await addBorrowedDebt(
      {
        lenderName,
        amountBorrowed: amt,
        amountRepaid: 0,
        dateBorrowed,
        dueDate: borrowedDueDate,
        depositAccountId,
        depositLabel: acc?.name || 'Cash / Wallet',
        notes: borrowedNotes,
        status: 'unpaid',
        isSample: false,
      },
      addToAccount
    );
    setLenderName('');
    setAmountBorrowed('');
    setBorrowedNotes('');
    setShowBorrowedModal(false);
  };

  const utilityBills = recurringBills.filter((b) => b.category !== 'government');
  const govContributions = recurringBills.filter((b) => b.category === 'government');

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start gap-1">
          <button
            type="button"
            onClick={() => setSubTab('bills')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'bills'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Bills & Gov’t
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pautang')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'pautang'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Pautang (Lent) · {pautang.filter((p) => p.status !== 'paid').length}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('borrowed')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'borrowed'
                ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                : 'text-[var(--capy-text-muted)]'
            }`}
          >
            Borrowed (Utang) · {borrowedDebts.filter((d) => d.status !== 'paid').length}
          </button>
        </div>

        {subTab === 'bills' ? (
          <button
            type="button"
            onClick={() => openBillModal()}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Bill / Contribution
          </button>
        ) : subTab === 'pautang' ? (
          <button
            type="button"
            onClick={() => setShowPautangModal(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Pautang
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowBorrowedModal(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Borrowed
          </button>
        )}
      </div>

      {subTab === 'bills' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Utilities & Housing */}
          <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center">
                <Receipt className="w-4 h-4 text-[var(--capy-accent)]" />
              </div>
              <div>
                <h2 className="text-base font-bold">Utilities, Housing & Subscriptions</h2>
                <p className="text-xs text-[var(--capy-text-muted)]">Rent, Meralco, Water, Internet/Fiber</p>
              </div>
            </div>

            {utilityBills.length === 0 ? (
              <p className="text-xs text-[var(--capy-text-muted)] py-6 text-center">No utility or housing bills yet.</p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)]">
                {utilityBills.map((bill) => {
                  const isPaid = bill.lastPaidMonth === curMonth;
                  return (
                    <div key={bill.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{bill.name}</p>
                        <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                          Due {bill.dueDay}th · {bill.cutoffCycle} Cutoff · {isPaid ? 'Paid this month' : 'Unpaid'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setUpdatingAmountBill(bill);
                            setUpdatedMonthlyAmount(String(bill.amount));
                          }}
                          title="Update final monthly bill amount"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-transparent hover:border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)] text-sm font-bold font-mono-num transition-colors"
                        >
                          <span>{formatPHP(bill.amount)}</span>
                          <Pencil className="w-3 h-3 text-[var(--capy-text-muted)]" />
                        </button>
                        <button
                          type="button"
                          disabled={isPaid}
                          onClick={() => {
                            setPayingBill(bill);
                            setPayingFinalAmount(String(bill.amount));
                            setPayAccountId(bill.defaultAccountId || accounts[0]?.id || '');
                          }}
                          className={`min-h-[34px] inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                            isPaid
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isPaid ? 'Paid' : 'Mark Paid'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openBillModal(bill)}
                          className="text-xs text-[var(--capy-text-muted)] hover:text-[var(--capy-text)] px-2 py-1"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRecurringBill(bill.id)}
                          aria-label={`Delete ${bill.name}`}
                          className="p-1.5 text-[var(--capy-text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Government Statutory & Voluntary Contributions */}
          <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center">
                <Landmark className="w-4 h-4 text-[var(--capy-accent)]" />
              </div>
              <div>
                <h2 className="text-base font-bold">Government Contributions</h2>
                <p className="text-xs text-[var(--capy-text-muted)]">SSS, Pag-IBIG (MP1/MP2/Housing), PhilHealth</p>
              </div>
            </div>

            {govContributions.length === 0 ? (
              <p className="text-xs text-[var(--capy-text-muted)] py-6 text-center">
                No government contributions added yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)]">
                {govContributions.map((bill) => {
                  const isPaid = bill.lastPaidMonth === curMonth;
                  return (
                    <div key={bill.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{bill.name}</p>
                        <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                          Due {bill.dueDay}th · {bill.cutoffCycle} Cutoff · {isPaid ? 'Paid this month' : 'Unpaid'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setUpdatingAmountBill(bill);
                            setUpdatedMonthlyAmount(String(bill.amount));
                          }}
                          title="Update final monthly bill amount"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-transparent hover:border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)] text-sm font-bold font-mono-num transition-colors"
                        >
                          <span>{formatPHP(bill.amount)}</span>
                          <Pencil className="w-3 h-3 text-[var(--capy-text-muted)]" />
                        </button>
                        <button
                          type="button"
                          disabled={isPaid}
                          onClick={() => {
                            setPayingBill(bill);
                            setPayingFinalAmount(String(bill.amount));
                            setPayAccountId(bill.defaultAccountId || accounts[0]?.id || '');
                          }}
                          className={`min-h-[34px] inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                            isPaid
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isPaid ? 'Paid' : 'Mark Paid'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openBillModal(bill)}
                          className="text-xs text-[var(--capy-text-muted)] hover:text-[var(--capy-text)] px-2 py-1"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRecurringBill(bill.id)}
                          aria-label={`Delete ${bill.name}`}
                          className="p-1.5 text-[var(--capy-text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : subTab === 'pautang' ? (
        /* Pautang / Money Lent Tracker */
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Total Uncollected Pautang</span>
              <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
                {formatPHP(pautangTotals.outstanding)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Overdue Receivables</span>
              <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
                {formatPHP(pautangTotals.overdue)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Active Borrowers</span>
              <p className="mt-1 text-2xl font-bold font-mono-num">
                {pautang.filter((p) => p.status !== 'paid').length}
              </p>
            </div>
          </div>

          <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <HandCoins className="w-5 h-5 text-[var(--capy-accent)]" />
              <h2 className="text-lg font-bold tracking-tight">Money Lent & Receivables Ledger</h2>
            </div>

            {pautang.length === 0 ? (
              <p className="text-sm text-[var(--capy-text-muted)] py-8 text-center">
                No pautang records yet. Tap “Record Pautang” whenever someone borrows cash or wallet funds.
              </p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)]">
                {pautang.map((item) => {
                  const remaining = Math.max(0, item.amountLent - item.amountPaid);
                  const isOverdue = item.status !== 'paid' && item.plannedPaymentDate < todayISO && remaining > 0;
                  return (
                    <div
                      key={item.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold">{item.borrowerName}</span>
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Overdue
                            </span>
                          )}
                          <span className="text-xs text-[var(--capy-text-muted)]">
                            · {item.status === 'paid' ? 'Paid in full' : item.status === 'partial' ? 'Partially Paid' : 'Unpaid'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                          Lent {formatPHP(item.amountLent)} on {item.dateLent} · Due {item.plannedPaymentDate} · Paid {formatPHP(item.amountPaid)}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-[var(--capy-text-muted)]">{item.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right mr-1">
                          <span className="text-[11px] text-[var(--capy-text-muted)] block">Remaining</span>
                          <span className="text-sm font-bold font-mono-num">{formatPHP(remaining)}</span>
                        </div>
                        {item.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectingPautang(item);
                              setCollectAmount(String(remaining));
                              setCollectAccountId(item.sourceAccountId || accounts[0]?.id || '');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                          >
                            Record Payment
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deletePautang(item.id)}
                          aria-label={`Delete ${item.borrowerName}`}
                          className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Borrowed Money / Utang Payable Tracker */
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Total Borrowed Owed</span>
              <p className="mt-1 text-2xl font-bold font-mono-num text-rose-700 dark:text-rose-400">
                {formatPHP(borrowedTotals.outstanding)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Overdue Payables</span>
              <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
                {formatPHP(borrowedTotals.overdue)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-4">
              <span className="text-xs text-[var(--capy-text-muted)]">Active Lenders</span>
              <p className="mt-1 text-2xl font-bold font-mono-num">
                {borrowedDebts.filter((d) => d.status !== 'paid').length}
              </p>
            </div>
          </div>

          <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <HandCoins className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              <div>
                <h2 className="text-lg font-bold tracking-tight">Money Borrowed from Others (Utang Ledger)</h2>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Track personal loans or cash you borrowed from family, friends, or colleagues
                </p>
              </div>
            </div>

            {borrowedDebts.length === 0 ? (
              <p className="text-sm text-[var(--capy-text-muted)] py-8 text-center">
                No borrowed money recorded. Tap “Record Borrowed” whenever you borrow cash or funds from someone.
              </p>
            ) : (
              <div className="divide-y divide-[var(--capy-border)]">
                {borrowedDebts.map((debt) => {
                  const remaining = Math.max(0, debt.amountBorrowed - debt.amountRepaid);
                  const isOverdue = debt.status !== 'paid' && debt.dueDate < todayISO && remaining > 0;
                  return (
                    <div
                      key={debt.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold">{debt.lenderName}</span>
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Overdue
                            </span>
                          )}
                          <span className="text-xs text-[var(--capy-text-muted)]">
                            · {debt.status === 'paid' ? 'Paid in full' : debt.status === 'partial' ? 'Partially Paid' : 'Unpaid'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                          Borrowed {formatPHP(debt.amountBorrowed)} on {debt.dateBorrowed} · Due {debt.dueDate} · Repaid {formatPHP(debt.amountRepaid)}
                        </p>
                        {debt.notes && (
                          <p className="text-xs text-[var(--capy-text-muted)]">{debt.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right mr-1">
                          <span className="text-[11px] text-[var(--capy-text-muted)] block">Remaining</span>
                          <span className="text-sm font-bold font-mono-num text-rose-700 dark:text-rose-400">
                            {formatPHP(remaining)}
                          </span>
                        </div>
                        {debt.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRepayingDebt(debt);
                              setRepayAmount(String(remaining));
                              setRepayAccountId(debt.depositAccountId || accounts[0]?.id || '');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                          >
                            Record Repayment
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteBorrowedDebt(debt.id)}
                          aria-label={`Delete ${debt.lenderName}`}
                          className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add/Edit Bill Modal */}
      {showBillModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{editingBill ? 'Edit Recurring Bill' : 'Add Recurring Bill'}</h3>
              <button type="button" onClick={() => setShowBillModal(false)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBill} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Bill Name</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.billName}
                  value={billName}
                  onChange={(e) => setBillName(e.target.value)}
                  placeholder="e.g. Meralco, Pag-IBIG MP2, Rent"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Category</label>
                  <select
                    value={billCategory}
                    onChange={(e) => setBillCategory(e.target.value as BillCategory)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="utility">Utility (Meralco/Water/Fiber)</option>
                    <option value="housing">Housing / Rent</option>
                    <option value="government">Gov’t (SSS/Pag-IBIG/PhilHealth)</option>
                    <option value="subscription">Subscription</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Amount (₱)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Due Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={billDueDay}
                    onChange={(e) => setBillDueDay(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Salary Cutoff</label>
                  <select
                    value={billCutoff}
                    onChange={(e) => setBillCutoff(e.target.value as CutoffCycle)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="15th">15th Cutoff</option>
                    <option value="30th">30th Cutoff</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Default Payment Account</label>
                <select
                  value={billDefaultAcc}
                  onChange={(e) => setBillDefaultAcc(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.billNotes}
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBillModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Final Monthly Bill Amount Modal */}
      {updatingAmountBill && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Update {updatingAmountBill.name} Bill</h3>
              <button type="button" onClick={() => setUpdatingAmountBill(null)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Adjust the final statement amount for this month (ideal for fluctuating electricity, water, or utility bills).
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const parsed = parseFloat(updatedMonthlyAmount);
                if (!Number.isFinite(parsed) || parsed < 0) return;
                await saveRecurringBill(
                  {
                    name: updatingAmountBill.name,
                    category: updatingAmountBill.category,
                    amount: parsed,
                    dueDay: updatingAmountBill.dueDay,
                    cutoffCycle: updatingAmountBill.cutoffCycle,
                    lastPaidMonth: updatingAmountBill.lastPaidMonth,
                    defaultAccountId: updatingAmountBill.defaultAccountId,
                    notes: updatingAmountBill.notes,
                    isActive: updatingAmountBill.isActive,
                    isSample: updatingAmountBill.isSample,
                  },
                  updatingAmountBill.id
                );
                setUpdatingAmountBill(null);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Final Bill Amount for This Month (₱)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={updatedMonthlyAmount}
                  onChange={(e) => setUpdatedMonthlyAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
                />
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setUpdatingAmountBill(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Amount
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Bill Paid Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Pay {payingBill.name}</h3>
              <button type="button" onClick={() => setPayingBill(null)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Final Bill Amount for This Month (₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={payingFinalAmount}
                onChange={(e) => setPayingFinalAmount(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
              />
              <p className="text-[11px] text-[var(--capy-text-muted)] mt-1">
                Adjust if this month’s actual bill differs from {formatPHP(payingBill.amount)}.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Deduct From Account
              </label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPHP(a.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPayingBill(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const finalAmt = parseFloat(payingFinalAmount);
                  await markBillPaid(
                    payingBill.id,
                    payAccountId,
                    Number.isFinite(finalAmt) && finalAmt >= 0 ? finalAmt : undefined
                  );
                  setPayingBill(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
              >
                Confirm Paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Pautang Modal */}
      {showPautangModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Record Pautang</h3>
              <button type="button" onClick={() => setShowPautangModal(false)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePautang} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Borrower Name</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.borrowerName}
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder="e.g. Marco Santos"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Amount Lent (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amountLent}
                  onChange={(e) => setAmountLent(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Date Lent</label>
                  <input
                    type="date"
                    required
                    value={dateLent}
                    onChange={(e) => setDateLent(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Planned Payment</label>
                  <input
                    type="date"
                    required
                    value={plannedPaymentDate}
                    onChange={(e) => setPlannedPaymentDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Source Wallet / Cash</label>
                <select
                  value={sourceAccountId}
                  onChange={(e) => setSourceAccountId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatPHP(a.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductFromAccount}
                  onChange={(e) => setDeductFromAccount(e.target.checked)}
                  className="w-4 h-4 accent-[var(--capy-accent)]"
                />
                <span>Deduct amount from selected account balance</span>
              </label>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Remarks / Notes</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notes}
                  value={pautangNotes}
                  onChange={(e) => setPautangNotes(e.target.value)}
                  placeholder="Reason, terms, promise to pay..."
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPautangModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Pautang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Pautang Payment Modal */}
      {collectingPautang && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Collect from {collectingPautang.borrowerName}</h3>
              <button type="button" onClick={() => setCollectingPautang(null)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Once paid in full, the record is locked as settled.
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Amount Received (₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={Math.max(0, collectingPautang.amountLent - collectingPautang.amountPaid)}
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Deposit Into Account
              </label>
              <select
                value={collectAccountId}
                onChange={(e) => setCollectAccountId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPHP(a.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCollectingPautang(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
              >
                Cancel
              </button>
                <button
                  type="button"
                  onClick={async () => {
                    const amt = parseFloat(collectAmount) || 0;
                    if (amt <= 0) return;
                    await recordPautangPayment(collectingPautang.id, amt, collectAccountId);
                    setCollectingPautang(null);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Payment
                </button>
              </div>
            </div>
          </div>
      )}

      {/* Add Borrowed Money Modal */}
      {showBorrowedModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Record Borrowed Money (Utang)</h3>
              <button type="button" onClick={() => setShowBorrowedModal(false)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBorrowedDebt} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Borrowed From (Lender Name)</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.lenderName}
                  value={lenderName}
                  onChange={(e) => setLenderName(e.target.value)}
                  placeholder="e.g. Kuya Paolo, Ate Mae, Office Paluwagan"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Amount Borrowed (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amountBorrowed}
                  onChange={(e) => setAmountBorrowed(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Date Borrowed</label>
                  <input
                    type="date"
                    required
                    value={dateBorrowed}
                    onChange={(e) => setDateBorrowed(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Target Repayment Date</label>
                  <input
                    type="date"
                    required
                    value={borrowedDueDate}
                    onChange={(e) => setBorrowedDueDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Received Into Wallet / Cash</label>
                <select
                  value={depositAccountId}
                  onChange={(e) => setDepositAccountId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatPHP(a.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={addToAccount}
                  onChange={(e) => setAddToAccount(e.target.checked)}
                  className="w-4 h-4 accent-[var(--capy-accent)]"
                />
                <span>Add borrowed cash into selected account balance</span>
              </label>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Remarks / Notes</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notes}
                  value={borrowedNotes}
                  onChange={(e) => setBorrowedNotes(e.target.value)}
                  placeholder="Reason, terms, cutoff promise..."
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBorrowedModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Borrowed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Repayment Modal */}
      {repayingDebt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Repay {repayingDebt.lenderName}</h3>
              <button type="button" onClick={() => setRepayingDebt(null)} className="p-2 rounded-xl">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Deducts from your selected account, logs a repayment entry in Transaction History, and updates your remaining debt.
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Amount to Repay (₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={Math.max(0, repayingDebt.amountBorrowed - repayingDebt.amountRepaid)}
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Pay From Account
              </label>
              <select
                value={repayAccountId}
                onChange={(e) => setRepayAccountId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPHP(a.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRepayingDebt(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const amt = parseFloat(repayAmount) || 0;
                  if (amt <= 0) return;
                  await recordBorrowedRepayment(repayingDebt.id, amt, repayAccountId);
                  setRepayingDebt(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
              >
                Confirm Repayment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
