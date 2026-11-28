import React, { useMemo, useState } from 'react';
import { Banknote, Building2, Calendar, Edit3, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  computeCardSummaries,
  computeCutoffBreakdown,
  computeNetLiquidCash,
  formatPHP,
  getCurrentMonthKey,
} from '../lib/financeMath';
import {
  FIELD_LIMITS,
  PH_BANKS,
  PH_EWALLETS,
  type Account,
  type AccountType,
  type SalarySchedule,
} from '../types/finance';

interface AccountsViewProps {
  onOpenIncomeEntry: () => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({ onOpenIncomeEntry }) => {
  const {
    workspace,
    accounts,
    creditCards,
    installments,
    transactions,
    recurringBills,
    saveAccount,
    deleteAccount,
    updateSalarySchedule,
  } = useFinance();

  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('ewallet');
  const [institution, setInstitution] = useState('GCash');
  const [balance, setBalance] = useState('');
  const [last4, setLast4] = useState('');
  const [savingAcc, setSavingAcc] = useState(false);

  // Salary Scheduler State
  const [schedule, setSchedule] = useState<SalarySchedule>(workspace.salarySchedule);
  const [monthlySalary, setMonthlySalary] = useState(String(workspace.monthlySalary));
  const [c15, setC15] = useState(String(workspace.cutoff15Allocation));
  const [c30, setC30] = useState(String(workspace.cutoff30Allocation));
  const [savingSched, setSavingSched] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const curMonth = getCurrentMonthKey();
  const netCash = useMemo(() => computeNetLiquidCash(accounts), [accounts]);
  const cardSummaries = useMemo(
    () => computeCardSummaries(creditCards, installments, transactions, curMonth),
    [creditCards, installments, transactions, curMonth]
  );
  const cutoff15 = useMemo(
    () => computeCutoffBreakdown('15th', workspace, cardSummaries, recurringBills, curMonth),
    [workspace, cardSummaries, recurringBills, curMonth]
  );
  const cutoff30 = useMemo(
    () => computeCutoffBreakdown('30th', workspace, cardSummaries, recurringBills, curMonth),
    [workspace, cardSummaries, recurringBills, curMonth]
  );

  const openCreateModal = (presetType: AccountType) => {
    setEditingAccount(null);
    setType(presetType);
    setName(presetType === 'cash' ? 'Cash on Hand' : presetType === 'ewallet' ? 'GCash' : 'BPI Savings');
    setInstitution(presetType === 'cash' ? 'Physical Cash' : presetType === 'ewallet' ? 'GCash' : 'BPI');
    setBalance('');
    setLast4('');
    setShowAccountModal(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setType(acc.type);
    setName(acc.name);
    setInstitution(acc.institution);
    setBalance(String(acc.balance));
    setLast4(acc.accountNumberLast4);
    setShowAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      await saveAccount(
        {
          name,
          type,
          institution,
          balance: parseFloat(balance) || 0,
          accountNumberLast4: last4,
          isSample: false,
        },
        editingAccount?.id
      );
      setShowAccountModal(false);
    } finally {
      setSavingAcc(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSched(true);
    try {
      const mSal = parseFloat(monthlySalary) || 0;
      const a15 = schedule === 'monthly' ? mSal : parseFloat(c15) || 0;
      const a30 = schedule === 'monthly' ? 0 : parseFloat(c30) || 0;
      await updateSalarySchedule({
        salarySchedule: schedule,
        monthlySalary: mSal,
        cutoff15Allocation: a15,
        cutoff30Allocation: a30,
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSavingSched(false);
    }
  };

  const groups: Array<{ type: AccountType; title: string; subtitle: string; icon: React.ReactNode }> = [
    {
      type: 'cash',
      title: 'Cash on Hand',
      subtitle: 'Physical wallet & petty cash',
      icon: <Banknote className="w-4 h-4 text-[var(--capy-accent)]" />,
    },
    {
      type: 'ewallet',
      title: 'E-Wallets',
      subtitle: 'GCash, Maya, ShopeePay, GrabPay',
      icon: <Smartphone className="w-4 h-4 text-[var(--capy-accent)]" />,
    },
    {
      type: 'bank',
      title: 'Bank Savings & Checking',
      subtitle: 'BPI, BDO, UnionBank, SeaBank, GoTyme',
      icon: <Building2 className="w-4 h-4 text-[var(--capy-accent)]" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--capy-text-muted)]">Total Liquid Balances</p>
          <h1 className="text-2xl sm:text-3xl font-bold font-mono-num mt-0.5">{formatPHP(netCash)}</h1>
          <p className="text-xs text-[var(--capy-text-muted)] mt-1">
            Automatically updates whenever you log expenses, bill payments, or salary inflows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenIncomeEntry}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Salary Inflow
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('ewallet')}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Account
          </button>
        </div>
      </div>

      {/* Accounts Grouped */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {groups.map((grp) => {
          const list = accounts.filter((a) => a.type === grp.type);
          const subtotal = list.reduce((s, a) => s + a.balance, 0);
          return (
            <section
              key={grp.type}
              className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
                      {grp.icon}
                    </div>
                    <div>
                      <h2 className="text-base font-bold">{grp.title}</h2>
                      <p className="text-xs text-[var(--capy-text-muted)]">{grp.subtitle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal(grp.type)}
                    aria-label={`Add ${grp.title}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-4 text-center border border-dashed border-[var(--capy-border)] rounded-2xl">
                    No {grp.title.toLowerCase()} added yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)]">
                    {list.map((acc) => (
                      <div key={acc.id} className="py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{acc.name}</p>
                          <p className="text-xs text-[var(--capy-text-muted)] truncate">
                            {acc.institution}
                            {acc.accountNumberLast4 ? ` · •• ${acc.accountNumberLast4}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono-num mr-1">
                            {formatPHP(acc.balance)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(acc)}
                            aria-label={`Edit ${acc.name}`}
                            className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)] hover:text-[var(--capy-text)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAccount(acc.id)}
                            aria-label={`Delete ${acc.name}`}
                            className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--capy-border)] flex items-center justify-between text-xs">
                <span className="text-[var(--capy-text-muted)]">Group Subtotal</span>
                <span className="font-bold font-mono-num text-sm">{formatPHP(subtotal)}</span>
              </div>
            </section>
          );
        })}
      </div>

      {/* Income & Salary Cutoff Scheduler */}
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 text-[var(--capy-accent)]" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">Income & Salary Cutoff Scheduler</h2>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Configure Monthly or Bi-Monthly (15th & 30th) payday allocations and disposable cash
              </p>
            </div>
          </div>
          {savedToast && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Cutoff schedule saved
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSchedule} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1.5">
              Payday Schedule
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
              <button
                type="button"
                onClick={() => setSchedule('bimonthly')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  schedule === 'bimonthly'
                    ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                    : 'text-[var(--capy-text-muted)]'
                }`}
              >
                15th & 30th
              </button>
              <button
                type="button"
                onClick={() => setSchedule('monthly')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  schedule === 'monthly'
                    ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                    : 'text-[var(--capy-text-muted)]'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
              Total Monthly Net (₱)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={monthlySalary}
              onChange={(e) => {
                setMonthlySalary(e.target.value);
                if (schedule === 'bimonthly') {
                  const half = ((parseFloat(e.target.value) || 0) / 2).toFixed(0);
                  setC15(half);
                  setC30(half);
                }
              }}
              className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
            />
          </div>

          {schedule === 'bimonthly' && (
            <>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  15th Cutoff Budget (₱)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={c15}
                  onChange={(e) => setC15(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  30th Cutoff Budget (₱)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={c30}
                  onChange={(e) => setC30(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                />
              </div>
            </>
          )}

          <div className={schedule === 'bimonthly' ? 'lg:col-span-3' : 'lg:col-span-7 flex justify-end'}>
            <button
              type="submit"
              disabled={savingSched}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              {savingSched ? 'Saving...' : 'Save Cutoff Schedule'}
            </button>
          </div>
        </form>

        {/* Per-Cutoff Remaining Disposable Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {[cutoff15, cutoff30].map((c) => (
            <div
              key={c.cycle}
              className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">{c.cycle} Cutoff Cycle</h3>
                <span className="text-xs font-mono-num text-[var(--capy-text-muted)]">
                  Budget: {formatPHP(c.budgetAllocation)}
                </span>
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--capy-text-muted)]">Assigned Credit Card Dues (My Share)</span>
                  <span className="font-mono-num">{formatPHP(c.cardMyShare)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--capy-text-muted)]">Unpaid Recurring Bills & Gov’t</span>
                  <span className="font-mono-num">{formatPHP(c.recurringBillsTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--capy-text-muted)]">Collectibles from Card Borrowers</span>
                  <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                    +{formatPHP(c.cardCollectibles)}
                  </span>
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--capy-border)] flex items-center justify-between">
                <span className="text-xs font-semibold">Remaining Disposable Cash</span>
                <span
                  className={`text-base font-bold font-mono-num ${
                    c.remainingDisposable < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[var(--capy-accent)]'
                  }`}
                >
                  {formatPHP(c.remainingDisposable)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Account Add / Edit Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{editingAccount ? 'Edit Account' : 'Add Wallet / Bank'}</h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Account Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  <option value="cash">Cash on Hand</option>
                  <option value="ewallet">E-Wallet (GCash, Maya, etc.)</option>
                  <option value="bank">Bank Account (BPI, SeaBank, etc.)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.accountName}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. GCash Main or BPI Payroll"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Institution / Label
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.institution}
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  list="ph-institutions"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm"
                />
                <datalist id="ph-institutions">
                  {[...PH_EWALLETS, ...PH_BANKS].map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Current Balance (₱)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Last 4 Digits (opt.)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value)}
                    placeholder="1234"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAcc}
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  {savingAcc ? 'Saving...' : 'Save Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
