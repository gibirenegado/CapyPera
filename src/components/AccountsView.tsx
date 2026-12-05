import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard as CardIcon,
  Edit3,
  History,
  Plus,
  Receipt,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { CardNetworkMark, inferCardNetwork } from './CardNetworkMark';
import { WithdrawToCashModal } from './WithdrawToCashModal';
import { useFinance } from '../context/FinanceContext';
import {
  computeCardSummaries,
  computeCutoffBreakdown,
  computeNetLiquidCash,
  formatMonthLabel,
  formatOrdinalDay,
  formatPHP,
  formatShortDate,
  getCardBillingCycleForSoaMonth,
  getCardDueCountdown,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../lib/financeMath';
import {
  getGroupedCardPresets,
  matchPhAccountDesign,
  matchPhCreditCardDesign,
  PH_ACCOUNT_CATALOG,
  PH_CARD_BANKS,
  PH_CREDIT_CARD_CATALOG,
} from '../lib/phCardCatalog';
import {
  CARD_NETWORKS,
  FIELD_LIMITS,
  INSTALLMENT_TERM_PRESETS,
  PH_BANKS,
  PH_EWALLETS,
  type Account,
  type AccountType,
  type CardNetwork,
  type CreditCard,
  type CutoffCycle,
  type Installment,
  type InstallmentKind,
  type LimitScope,
  type SalarySchedule,
} from '../types/finance';

interface AccountsViewProps {
  onOpenDeposit: (opts?: { accountId?: string; destType?: AccountType }) => void;
  onOpenCardExpenseModal: (cardId: string) => void;
  onOpenTransfer?: (fromId?: string) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  onOpenDeposit,
  onOpenCardExpenseModal,
  onOpenTransfer,
}) => {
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
    saveCreditCard,
    payCreditCardStatement,
    deleteCreditCard,
    saveInstallment,
    advanceInstallmentTerm,
    toggleInstallmentBorrowerPaid,
    deleteInstallment,
    toggleTransactionBorrowerSettled,
  } = useFinance();

  // Section Filter
  const [sectionFilter, setSectionFilter] = useState<'all' | 'wallets' | 'banks' | 'cards'>('all');

  // Account Add / Edit Modal State
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('ewallet');
  const [institution, setInstitution] = useState('GCash');
  const [balance, setBalance] = useState('');
  const [last4, setLast4] = useState('');
  const [savingAcc, setSavingAcc] = useState(false);

  // Account & Cash Detail Modals
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [accountHistoryFilter, setAccountHistoryFilter] = useState<
    'all' | 'deposits' | 'withdrawals' | 'expenses'
  >('all');
  const [showCashDetailModal, setShowCashDetailModal] = useState(false);
  const [cashHistoryFilter, setCashHistoryFilter] = useState<
    'all' | 'deposits' | 'withdrawals' | 'expenses'
  >('all');

  // Withdraw to Cash Modal State
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawFromId, setWithdrawFromId] = useState<string | undefined>(undefined);
  const [withdrawGroup, setWithdrawGroup] = useState<'all' | 'ewallet' | 'bank'>('all');

  // Cutoff & Salary Schedule Modal State
  const [showCutoffModal, setShowCutoffModal] = useState(false);
  const [schedule, setSchedule] = useState<SalarySchedule>(workspace.salarySchedule);
  const [monthlySalary, setMonthlySalary] = useState(String(workspace.monthlySalary));
  const [c15, setC15] = useState(String(workspace.cutoff15Allocation));
  const [c30, setC30] = useState(String(workspace.cutoff30Allocation));
  const [savingSched, setSavingSched] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [cutoffMonth, setCutoffMonth] = useState<string>(() => getCurrentMonthKey());

  // Credit Card Add / Edit Modal State
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [bankName, setBankName] = useState('BPI');
  const [cardName, setCardName] = useState('');
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>('mastercard');
  const [cardLast4, setCardLast4] = useState('');
  const [totalLimit, setTotalLimit] = useState('');
  const [hasMadnessLimit, setHasMadnessLimit] = useState(false);
  const [madnessLimit, setMadnessLimit] = useState('');
  const [soaDay, setSoaDay] = useState('12');
  const [dueDay, setDueDay] = useState('2');
  const [cutoffAssignment, setCutoffAssignment] = useState<CutoffCycle>('30th');
  const [accentColor, setAccentColor] = useState('#1D4ED8');
  const [selectedCardPresetId, setSelectedCardPresetId] = useState('');
  const [manualColorOverride, setManualColorOverride] = useState(false);

  // Credit Card Detail Modal & Statement Payment State
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [payModalCardId, setPayModalCardId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState(() => accounts[0]?.id || '');

  // Installment & Cash Advance Modal State
  const [showInstModal, setShowInstModal] = useState(false);
  const [instCardId, setInstCardId] = useState('');
  const [installmentKind, setInstallmentKind] = useState<InstallmentKind>('purchase');
  const [limitScope, setLimitScope] = useState<LimitScope>('regular');
  const [itemName, setItemName] = useState('');
  const [merchant, setMerchant] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [totalTerms, setTotalTerms] = useState('12');
  const [paidTerms, setPaidTerms] = useState('0');
  const [monthlyAmort, setMonthlyAmort] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayISO());
  const [firstPaymentDate, setFirstPaymentDate] = useState(() => getTodayISO());
  const [isBorrowed, setIsBorrowed] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [cutoffOverride, setCutoffOverride] = useState<'card_default' | CutoffCycle>('card_default');
  const [addCashAdvanceDeposit, setAddCashAdvanceDeposit] = useState(true);
  const [depositAccountId, setDepositAccountId] = useState(() => accounts[0]?.id || '');

  const curMonth = getCurrentMonthKey();
  const netCash = useMemo(() => computeNetLiquidCash(accounts), [accounts]);
  const cashAccounts = useMemo(() => accounts.filter((a) => a.type === 'cash'), [accounts]);
  const ewalletAccounts = useMemo(() => accounts.filter((a) => a.type === 'ewallet'), [accounts]);
  const bankAccounts = useMemo(() => accounts.filter((a) => a.type === 'bank'), [accounts]);

  const cashGrandTotal = useMemo(
    () => cashAccounts.reduce((s, a) => s + a.balance, 0),
    [cashAccounts]
  );
  const ewalletSubtotal = useMemo(
    () => ewalletAccounts.reduce((s, a) => s + a.balance, 0),
    [ewalletAccounts]
  );
  const bankSubtotal = useMemo(
    () => bankAccounts.reduce((s, a) => s + a.balance, 0),
    [bankAccounts]
  );

  const cardSummaries = useMemo(
    () => computeCardSummaries(creditCards, installments, transactions, curMonth, recurringBills),
    [creditCards, installments, transactions, curMonth, recurringBills]
  );

  const cutoffCardSummaries = useMemo(
    () =>
      cutoffMonth === curMonth
        ? cardSummaries
        : computeCardSummaries(creditCards, installments, transactions, cutoffMonth, recurringBills),
    [cutoffMonth, curMonth, cardSummaries, creditCards, installments, transactions, recurringBills]
  );

  const cutoff15 = useMemo(
    () => computeCutoffBreakdown('15th', workspace, cutoffCardSummaries, recurringBills, cutoffMonth),
    [workspace, cutoffCardSummaries, recurringBills, cutoffMonth]
  );
  const cutoff30 = useMemo(
    () => computeCutoffBreakdown('30th', workspace, cutoffCardSummaries, recurringBills, cutoffMonth),
    [workspace, cutoffCardSummaries, recurringBills, cutoffMonth]
  );

  const cashHistoryAll = useMemo(() => {
    const cashIds = new Set(cashAccounts.map((a) => a.id));
    return transactions.filter(
      (tx) =>
        cashIds.has(tx.sourceId) ||
        tx.paymentMethod === 'cash' ||
        tx.category === 'Cash Withdrawal'
    );
  }, [transactions, cashAccounts]);

  const openCreateModal = (presetType: AccountType) => {
    setEditingAccount(null);
    setType(presetType);
    setName(presetType === 'cash' ? 'Cash on Hand' : presetType === 'ewallet' ? 'GCash' : 'BPI Savings');
    setInstitution(
      presetType === 'cash' ? 'Physical Cash' : presetType === 'ewallet' ? 'GCash' : 'BPI'
    );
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

  const openCardModal = (card?: CreditCard) => {
    if (card) {
      setEditingCard(card);
      setBankName(card.bankName);
      setCardName(card.cardName);
      const matched = matchPhCreditCardDesign(card.bankName, card.cardName);
      setCardNetwork(inferCardNetwork(card.cardName, card.cardNetwork));
      setCardLast4(card.last4);
      setTotalLimit(String(card.totalLimit));
      setHasMadnessLimit(Boolean(card.hasMadnessLimit));
      setMadnessLimit(card.madnessLimit ? String(card.madnessLimit) : '');
      setSoaDay(String(card.soaDay));
      setDueDay(String(card.dueDay));
      setCutoffAssignment(card.cutoffAssignment);
      setAccentColor(card.accentColor || matched.accentColor);
      setSelectedCardPresetId(matched.matchedPreset?.id || '');
      setManualColorOverride(
        Boolean(
          card.accentColor &&
            card.accentColor !== '#3F624D' &&
            card.accentColor.toLowerCase() !== matched.accentColor.toLowerCase()
        )
      );
    } else {
      const initial = matchPhCreditCardDesign('BPI', 'Rewards Card (Blue)');
      setEditingCard(null);
      setBankName('BPI');
      setCardName('');
      setCardNetwork(initial.network);
      setCardLast4('');
      setTotalLimit('50000');
      setHasMadnessLimit(false);
      setMadnessLimit('');
      setSoaDay('12');
      setDueDay('2');
      setCutoffAssignment('30th');
      setAccentColor(initial.accentColor);
      setSelectedCardPresetId('');
      setManualColorOverride(false);
    }
    setShowCardModal(true);
  };

  const applyCardAutoMatch = (nextBank: string, nextCardName: string, forceColor = false) => {
    const matched = matchPhCreditCardDesign(nextBank, nextCardName);
    setCardNetwork(matched.network);
    if (forceColor || !manualColorOverride) {
      setAccentColor(matched.accentColor);
    }
    setSelectedCardPresetId(matched.matchedPreset?.id || '');
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveCreditCard(
      {
        bankName,
        cardName,
        cardNetwork,
        last4: cardLast4,
        totalLimit: parseFloat(totalLimit) || 0,
        hasMadnessLimit,
        madnessLimit: hasMadnessLimit ? parseFloat(madnessLimit) || 0 : 0,
        soaDay: parseInt(soaDay, 10) || 1,
        dueDay: parseInt(dueDay, 10) || 15,
        cutoffAssignment,
        accentColor,
        isSample: false,
      },
      editingCard?.id
    );
    setShowCardModal(false);
  };

  const openInstModal = (cardId: string, kind: InstallmentKind = 'purchase') => {
    const targetCard = creditCards.find((c) => c.id === cardId);
    setInstCardId(cardId);
    setInstallmentKind(kind);
    setLimitScope('regular');
    setItemName(kind === 'cash_advance' ? 'Credit Cash Advance' : '');
    setMerchant(kind === 'cash_advance' ? targetCard?.bankName || 'Bank Cash Advance' : '');
    setTotalAmount('');
    setTotalTerms('12');
    setPaidTerms('0');
    setMonthlyAmort('');
    const today = getTodayISO();
    setStartDate(today);
    setFirstPaymentDate(today);
    setIsBorrowed(false);
    setBorrowerName('');
    setCutoffOverride('card_default');
    setAddCashAdvanceDeposit(true);
    setDepositAccountId(accounts[0]?.id || '');
    setShowInstModal(true);
  };

  const handleSaveInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    const tAmount = parseFloat(totalAmount) || 0;
    const terms = Math.min(60, Math.max(1, parseInt(totalTerms, 10) || 1));
    const mAmort = parseFloat(monthlyAmort) || tAmount / terms;
    const targetCard = creditCards.find((c) => c.id === instCardId);
    const resolvedScope: LimitScope = targetCard?.hasMadnessLimit ? limitScope : 'regular';
    await saveInstallment(
      {
        cardId: instCardId,
        billingSourceType: 'card',
        itemName,
        merchant,
        totalAmount: tAmount,
        monthlyAmortization: mAmort,
        startDate,
        firstPaymentDate: firstPaymentDate || startDate,
        totalTerms: terms,
        paidTerms: Math.min(terms, Math.max(0, parseInt(paidTerms, 10) || 0)),
        isBorrowed,
        borrowerName,
        borrowerPaidCurrentMonth: false,
        cutoffOverride,
        installmentKind,
        limitScope: resolvedScope,
        depositAccountId:
          installmentKind === 'cash_advance' && addCashAdvanceDeposit ? depositAccountId : '',
        isSample: false,
      },
      undefined,
      installmentKind === 'cash_advance' && addCashAdvanceDeposit && depositAccountId
        ? {
            addCashAdvanceDeposit: true,
            depositAmount: tAmount,
            depositAccountId,
          }
        : undefined
    );
    setShowInstModal(false);
  };

  const handlePayStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalCardId) return;
    const amt = parseFloat(payAmount) || 0;
    if (amt <= 0) return;
    await payCreditCardStatement(payModalCardId, amt, payAccountId || accounts[0]?.id || '', curMonth);
    setPayModalCardId(null);
  };

  const renderWalletCardTile = (acc: Account) => {
    const design = matchPhAccountDesign(acc);
    return (
      <button
        key={acc.id}
        type="button"
        onClick={() => {
          setSelectedAccountId(acc.id);
          setAccountHistoryFilter('all');
        }}
        className="group text-left rounded-3xl glass-surface overflow-hidden hover:border-[var(--capy-accent)] hover:shadow-md transition-all flex flex-col justify-between min-w-0"
      >
        {/* Visual Wallet/Bank Card Face */}
        <div
          className="p-5 text-white relative overflow-hidden"
          style={{
            background: design.gradient,
          }}
        >
          <div className="pointer-events-none absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/15" />
          <div className="relative flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                {acc.institution || (acc.type === 'ewallet' ? 'E-Wallet' : 'Bank Account')}
              </p>
              <h3 className="text-base font-bold tracking-tight truncate">{acc.name}</h3>
            </div>
            <div
              className="w-8 h-6 rounded-md border border-amber-200/60 shrink-0 shadow-xs"
              style={{
                background: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 55%, #D97706 100%)',
              }}
            />
          </div>

          <div className="relative mt-5 flex flex-wrap items-end justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] text-white/80">Available Balance</p>
              <p className="text-lg sm:text-xl font-bold font-mono-num tracking-tight break-words">
                {formatPHP(acc.balance)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono-num text-white/90 tracking-wider">
                {acc.accountNumberLast4
                  ? `•••• ${acc.accountNumberLast4}`
                  : acc.type === 'ewallet'
                    ? 'WALLET'
                    : 'SAVINGS'}
              </span>
              <div className="flex items-center -space-x-1.5">
                <span className="w-4 h-4 rounded-full bg-[#EF4444]/90" />
                <span className="w-4 h-4 rounded-full bg-[#F59E0B]/90" />
              </div>
            </div>
          </div>
        </div>

        {/* Compact Card Footer */}
        <div className="p-4 flex items-center justify-between gap-2 text-xs text-[var(--capy-text-muted)] min-w-0">
          <span className="truncate">
            {acc.type === 'ewallet' ? 'E-Wallet' : 'Bank Savings'} · Deposit &amp; withdraw logs
          </span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--capy-accent)] group-hover:translate-x-0.5 transition-transform shrink-0">
            History <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header Summary */}
      <div className="rounded-3xl glass-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--capy-text-muted)]">Total Liquid Balances</p>
          <h1 className="text-2xl sm:text-3xl font-bold font-mono-num mt-0.5 break-words">
            {formatPHP(netCash)}
          </h1>
          <p className="text-xs text-[var(--capy-text-muted)] mt-1 break-words">
            Cash {formatPHP(cashGrandTotal)} · E-Wallets {formatPHP(ewalletSubtotal)} · Banks{' '}
            {formatPHP(bankSubtotal)} · {creditCards.length} credit card
            {creditCards.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenDeposit()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Deposit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWithdrawGroup('all');
              setWithdrawFromId(undefined);
              setShowWithdrawModal(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap"
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span>Withdraw</span>
          </button>
          {onOpenTransfer && (
            <button
              type="button"
              onClick={() => onOpenTransfer()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Transfer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSchedule(workspace.salarySchedule);
              setMonthlySalary(String(workspace.monthlySalary));
              setC15(String(workspace.cutoff15Allocation));
              setC30(String(workspace.cutoff30Allocation));
              setShowCutoffModal(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
          >
            <Calendar className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Salary & Schedule</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('ewallet')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Wallet / Bank</span>
          </button>
        </div>
      </div>

      {/* Section Switcher to Declutter Wallets, Banks & Cards */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--capy-surface-muted)]">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'wallets', label: `Cash & E-Wallets (${ewalletAccounts.length + 1})` },
            { id: 'banks', label: `Banks (${bankAccounts.length})` },
            { id: 'cards', label: `Credit Cards (${cardSummaries.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionFilter(tab.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              sectionFilter === tab.id
                ? 'bg-[var(--capy-accent)] text-white shadow-xs'
                : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Cash on Hand (Compact Single Grand Total Card — press for Cash History) */}
      {(sectionFilter === 'all' || sectionFilter === 'wallets') && (
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
            <h2 className="text-base font-bold tracking-tight">Cash on Hand</h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCashHistoryFilter('all');
            setShowCashDetailModal(true);
          }}
          className="w-full group text-left rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] overflow-hidden hover:border-[var(--capy-accent)] hover:shadow-md transition-all"
        >
          <div
            className="p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 relative overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 55%, #1D4ED8 100%)',
            }}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium">
                Physical Wallet Total
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono-num tracking-tight break-words">
                {formatPHP(cashGrandTotal)}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 self-start sm:self-center px-3.5 py-2 rounded-xl bg-white/15 text-white text-xs font-semibold group-hover:bg-white/25 transition-colors shrink-0 whitespace-nowrap">
              <History className="w-4 h-4" />
              <span>Cash History</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </button>
      </section>
      )}

      {/* E-Wallets Cards Grid */}
      {(sectionFilter === 'all' || sectionFilter === 'wallets') && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Smartphone className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
            <h2 className="text-base font-bold tracking-tight">
              E-Wallets ({ewalletAccounts.length})
            </h2>
            <span className="text-xs font-mono-num text-[var(--capy-text-muted)]">
              · {formatPHP(ewalletSubtotal)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal('ewallet')}
            className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add E-Wallet</span>
          </button>
        </div>

        {ewalletAccounts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-surface)] p-6 text-center space-y-2">
            <p className="text-xs text-[var(--capy-text-muted)]">
              No E-Wallets added yet (GCash, Maya, ShopeePay, GrabPay).
            </p>
            <button
              type="button"
              onClick={() => openCreateModal('ewallet')}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add E-Wallet
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {ewalletAccounts.map(renderWalletCardTile)}
          </div>
        )}
      </section>
      )}

      {/* Bank Savings & Checking Cards Grid */}
      {(sectionFilter === 'all' || sectionFilter === 'banks') && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
            <h2 className="text-base font-bold tracking-tight">
              Bank Savings &amp; Checking ({bankAccounts.length})
            </h2>
            <span className="text-xs font-mono-num text-[var(--capy-text-muted)]">
              · {formatPHP(bankSubtotal)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal('bank')}
            className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bank</span>
          </button>
        </div>

        {bankAccounts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-surface)] p-6 text-center space-y-2">
            <p className="text-xs text-[var(--capy-text-muted)]">
              No bank savings or checking accounts added yet (BPI, BDO, UnionBank, SeaBank, GoTyme).
            </p>
            <button
              type="button"
              onClick={() => openCreateModal('bank')}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add Bank Account
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {bankAccounts.map(renderWalletCardTile)}
          </div>
        )}
      </section>
      )}

      {/* Credit Cards & Installments Section */}
      {(sectionFilter === 'all' || sectionFilter === 'cards') && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CardIcon className="w-4 h-4 text-[var(--capy-accent)] shrink-0" />
            <h2 className="text-base font-bold tracking-tight">
              Credit Cards &amp; Installments ({cardSummaries.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => openCardModal()}
            className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Credit Card</span>
          </button>
        </div>

        {cardSummaries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-surface)] p-10 text-center space-y-3">
            <CardIcon className="w-8 h-8 mx-auto text-[var(--capy-text-muted)]" />
            <h3 className="text-base font-bold">No credit cards added yet</h3>
            <p className="text-xs text-[var(--capy-text-muted)] max-w-md mx-auto">
              Add your BPI, UnionBank, BDO, or RCBC credit cards to track available limits, SOA/Due dates, 15th/30th payment assignments, and shared installments.
            </p>
            <button
              type="button"
              onClick={() => openCardModal()}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold"
            >
              Add First Credit Card
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {cardSummaries.map((summary) => {
              const { card } = summary;
              const cardDesign = matchPhCreditCardDesign(
                card.bankName,
                card.cardName,
                card.accentColor,
                card.cardNetwork
              );
              const cardColor = cardDesign.accentColor;
              const dueInfo = getCardDueCountdown(summary.cycleInfo, summary.monthlyDueRemaining);
              const dueLabel =
                dueInfo.status === 'paid'
                  ? 'Settled'
                  : dueInfo.status === 'overdue'
                    ? `Overdue ${Math.abs(dueInfo.daysUntilDue)}d`
                    : dueInfo.daysUntilDue === 0
                      ? 'Due today'
                      : `Due in ${dueInfo.daysUntilDue}d`;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCardId(card.id)}
                  className="group text-left rounded-3xl glass-surface overflow-hidden hover:border-[var(--capy-accent)] hover:shadow-md transition-all flex flex-col justify-between min-w-0"
                >
                  {/* Visual Credit Card Face */}
                  <div
                    className="p-5 text-white relative overflow-hidden"
                    style={{
                      background: cardDesign.gradient,
                    }}
                  >
                    <div className="pointer-events-none absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/10" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/15" />
                    <div className="relative flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-white/80 font-medium truncate">
                          {card.bankName} · {cardDesign.tierLabel}
                        </p>
                        <h3 className="text-base font-bold tracking-tight truncate">{card.cardName}</h3>
                      </div>
                      <div
                        className="w-8 h-6 rounded-md border border-amber-200/60 shrink-0 shadow-xs"
                        style={{
                          background: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 55%, #D97706 100%)',
                        }}
                      />
                    </div>

                    <div className="relative mt-5 flex flex-wrap items-end justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[11px] text-white/80">Amount Due</p>
                        <p className="text-lg sm:text-xl font-bold font-mono-num tracking-tight break-words">
                          {formatPHP(summary.monthlyDueRemaining)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono-num text-white/90 tracking-wider">
                          •••• {card.last4 || '0000'}
                        </span>
                        <CardNetworkMark
                          network={card.cardNetwork || cardDesign.network}
                          cardName={card.cardName}
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Compact Card Footer */}
                  <div className="p-4 space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-[var(--capy-text-muted)] min-w-0">
                      <span className="font-mono-num break-words min-w-0">
                        SOA {formatOrdinalDay(card.soaDay)} → Due {formatOrdinalDay(card.dueDay)}
                        {card.dueDay < card.soaDay ? ' (next mo)' : ''} · {card.cutoffAssignment} cutoff
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--capy-accent)] group-hover:translate-x-0.5 transition-transform shrink-0">
                        Details <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${summary.utilizationPct}%`,
                          backgroundColor: summary.utilizationPct > 80 ? '#DC2626' : cardColor,
                        }}
                      />
                    </div>
                    {summary.hasMadnessLimit && summary.madnessLimit > 0 && (
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--capy-text-muted)]">
                          <span>Madness Limit</span>
                          <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                            {formatPHP(summary.madnessAvailable, true)} avail
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${summary.madnessUtilizationPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--capy-text-muted)] min-w-0">
                      <span className="min-w-0">
                        Avail:{' '}
                        <strong className="font-mono-num text-[var(--capy-text)]">
                          {formatPHP(summary.availableCredit, true)}
                        </strong>
                      </span>
                      <span
                        className={`font-semibold shrink-0 ${
                          dueInfo.status === 'overdue'
                            ? 'text-rose-600 dark:text-rose-400'
                            : dueInfo.status === 'due_soon'
                              ? 'text-amber-600 dark:text-amber-400'
                              : dueInfo.status === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : ''
                        }`}
                      >
                        {dueLabel} · {summary.activeInstallments.length} plan
                        {summary.activeInstallments.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Cash on Hand Detail & History Modal */}
      {showCashDetailModal && (() => {
        const totalDeposited = cashHistoryAll
          .filter((tx) => tx.type === 'income')
          .reduce((s, tx) => s + tx.amount, 0);
        const totalWithdrawnIn = cashHistoryAll
          .filter((tx) => tx.category === 'Cash Withdrawal')
          .reduce((s, tx) => s + tx.amount, 0);
        const filteredCashTx = cashHistoryAll.filter((tx) => {
          if (cashHistoryFilter === 'deposits') return tx.type === 'income';
          if (cashHistoryFilter === 'withdrawals') return tx.category === 'Cash Withdrawal';
          if (cashHistoryFilter === 'expenses') {
            return tx.type === 'expense' || (tx.type === 'payment' && tx.category !== 'Cash Withdrawal');
          }
          return true;
        });

        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowCashDetailModal(false);
            }}
          >
            <div className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-5 text-[var(--capy-text)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--capy-accent)] text-white flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold tracking-tight">Cash on Hand</h3>
                    <p className="text-xs text-[var(--capy-text-muted)]">
                      Grand total across {cashAccounts.length || 1} physical cash wallet
                      {cashAccounts.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCashDetailModal(false)}
                  aria-label="Close cash details"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Grand Total</span>
                  <span className="text-lg sm:text-xl font-bold font-mono-num break-words">{formatPHP(cashGrandTotal)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Cash Deposits</span>
                  <span className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                    +{formatPHP(totalDeposited)}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Withdrawn from Banks/Wallets</span>
                  <span className="text-base font-bold font-mono-num text-rose-600 dark:text-rose-400 break-words">
                    +{formatPHP(totalWithdrawnIn)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCashDetailModal(false);
                    onOpenDeposit({ accountId: cashAccounts[0]?.id, destType: 'cash' });
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Deposit to Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCashDetailModal(false);
                    setWithdrawGroup('all');
                    setWithdrawFromId(undefined);
                    setShowWithdrawModal(true);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Withdraw from E-Wallet / Bank</span>
                </button>
                {cashAccounts[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCashDetailModal(false);
                      openEditModal(cashAccounts[0]);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Adjust Balance</span>
                  </button>
                )}
              </div>

              {cashAccounts.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Cash Pockets ({cashAccounts.length})
                  </p>
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {cashAccounts.map((ca) => (
                      <div key={ca.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold truncate">{ca.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-num font-bold">{formatPHP(ca.balance)}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setShowCashDetailModal(false);
                              openEditModal(ca);
                            }}
                            aria-label={`Edit ${ca.name}`}
                            className="p-1.5 rounded-lg hover:bg-[var(--capy-surface-muted)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cash History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Cash History ({filteredCashTx.length})
                  </h4>
                  <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--capy-surface-muted)] gap-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'deposits', label: 'Deposits' },
                        { id: 'withdrawals', label: 'Withdrawals' },
                        { id: 'expenses', label: 'Expenses' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCashHistoryFilter(tab.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          cashHistoryFilter === tab.id
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredCashTx.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-6 text-center border border-dashed border-[var(--capy-border)] rounded-2xl">
                    No cash history logged for this filter yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {filteredCashTx.map((tx) => {
                      const isDeposit = tx.type === 'income';
                      const isWithdrawal = tx.category === 'Cash Withdrawal';
                      return (
                        <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {isDeposit
                                ? `Deposit · ${tx.merchant}`
                                : isWithdrawal
                                  ? `Withdraw · ${tx.merchant}`
                                  : tx.merchant}
                            </p>
                            <p className="text-[var(--capy-text-muted)] truncate">
                              {tx.dateISO.replace('T', ' ')} · {tx.category} · {tx.sourceLabel}
                              {tx.notes ? ` · ${tx.notes}` : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono-num font-bold shrink-0 ${
                              isDeposit || isWithdrawal
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[var(--capy-text)]'
                            }`}
                          >
                            {isDeposit || isWithdrawal ? '+' : '-'}
                            {formatPHP(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Selected E-Wallet / Bank Detail Modal (Withdraw & Deposit History) */}
      {selectedAccountId && (() => {
        const acc = accounts.find((a) => a.id === selectedAccountId);
        if (!acc) return null;
        const accDesign = matchPhAccountDesign(acc);
        const accTxs = transactions.filter(
          (tx) => tx.sourceId === acc.id || (tx.type === 'transfer' && tx.targetLabel === acc.name)
        );
        const totalDeposited = accTxs
          .filter((tx) => tx.type === 'income' || (tx.type === 'transfer' && tx.sourceId !== acc.id))
          .reduce((s, tx) => s + tx.amount, 0);
        const totalWithdrawn = accTxs
          .filter((tx) => tx.category === 'Cash Withdrawal')
          .reduce((s, tx) => s + tx.amount, 0);
        const filteredAccTxs = accTxs.filter((tx) => {
          if (accountHistoryFilter === 'deposits') {
            return tx.type === 'income' || (tx.type === 'transfer' && tx.sourceId !== acc.id);
          }
          if (accountHistoryFilter === 'withdrawals') return tx.category === 'Cash Withdrawal';
          if (accountHistoryFilter === 'expenses') {
            return (
              tx.type !== 'income' &&
              tx.category !== 'Cash Withdrawal' &&
              !(tx.type === 'transfer' && tx.sourceId !== acc.id)
            );
          }
          return true;
        });

        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedAccountId(null);
            }}
          >
            <div className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-5 text-[var(--capy-text)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-9 rounded-xl flex items-center justify-center text-white text-[11px] font-bold font-mono-num shrink-0 shadow-xs"
                    style={{ background: accDesign.gradient }}
                  >
                    {acc.accountNumberLast4 || (acc.type === 'ewallet' ? 'WALLET' : 'BANK')}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold tracking-tight truncate">{acc.name}</h3>
                    <p className="text-xs text-[var(--capy-text-muted)]">
                      {acc.institution} · {acc.type === 'ewallet' ? 'E-Wallet' : 'Bank Account'}
                      {acc.accountNumberLast4 ? ` · •• ${acc.accountNumberLast4}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAccountId(null)}
                  aria-label="Close wallet details"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Current Balance</span>
                  <span className="text-lg sm:text-xl font-bold font-mono-num break-words">{formatPHP(acc.balance)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Total Deposited</span>
                  <span className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                    +{formatPHP(totalDeposited)}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Total Withdrawn</span>
                  <span className="text-base font-bold font-mono-num text-rose-600 dark:text-rose-400 break-words">
                    -{formatPHP(totalWithdrawn)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountId(null);
                    onOpenDeposit({ accountId: acc.id, destType: acc.type });
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-90"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Deposit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountId(null);
                    setWithdrawGroup(acc.type === 'ewallet' ? 'ewallet' : 'bank');
                    setWithdrawFromId(acc.id);
                    setShowWithdrawModal(true);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Withdraw to Cash</span>
                </button>
                {onOpenTransfer && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAccountId(null);
                      onOpenTransfer(acc.id);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-[var(--capy-surface-muted)]"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Transfer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountId(null);
                    openEditModal(acc);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAccount(acc.id);
                    setSelectedAccountId(null);
                  }}
                  aria-label={`Delete ${acc.name}`}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Withdraw & Deposit History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Withdraw & Deposit History ({filteredAccTxs.length})
                  </h4>
                  <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--capy-surface-muted)] gap-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'deposits', label: 'Deposits' },
                        { id: 'withdrawals', label: 'Withdrawals' },
                        { id: 'expenses', label: 'Expenses & Pay' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setAccountHistoryFilter(tab.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          accountHistoryFilter === tab.id
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredAccTxs.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-6 text-center border border-dashed border-[var(--capy-border)] rounded-2xl">
                    No deposits, withdrawals, or expenses recorded on this account yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {filteredAccTxs.map((tx) => {
                      const isDeposit = tx.type === 'income';
                      const isTransfer = tx.type === 'transfer';
                      const isIncomingTransfer = isTransfer && tx.sourceId !== acc.id;
                      const isWithdrawal = tx.category === 'Cash Withdrawal';
                      return (
                        <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {isDeposit
                                ? `Deposit · ${tx.merchant}`
                                : isTransfer
                                  ? isIncomingTransfer
                                    ? `Transfer from ${tx.sourceLabel}`
                                    : `Transfer to ${tx.targetLabel || tx.merchant}`
                                  : isWithdrawal
                                    ? `Withdraw · ${tx.merchant}`
                                    : tx.merchant}
                            </p>
                            <p className="text-[var(--capy-text-muted)] truncate">
                              {tx.dateISO.replace('T', ' ')} · {tx.category}
                              {tx.fee && !isIncomingTransfer ? ` · Fee ${formatPHP(tx.fee)}` : ''}
                              {tx.notes ? ` · ${tx.notes}` : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono-num font-bold shrink-0 ${
                              isDeposit || isIncomingTransfer
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : isTransfer
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : isWithdrawal
                                    ? 'text-[var(--capy-accent)]'
                                    : ''
                            }`}
                          >
                            {isDeposit || isIncomingTransfer
                              ? '+'
                              : isWithdrawal || isTransfer
                                ? '⇄ -'
                                : '-'}
                            {formatPHP(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Salary & Payday Schedule Modal Window */}
      {showCutoffModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCutoffModal(false);
          }}
        >
          <div className="w-full max-w-4xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-5 text-[var(--capy-text)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-[var(--capy-accent)]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-tight">Income & Salary Schedule</h3>
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Configure Monthly or Bi-Monthly (15th & 30th) payday allocations and disposable cash
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {savedToast && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Schedule saved
                  </span>
                )}
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                  <button
                    type="button"
                    onClick={() => setCutoffMonth((m) => shiftMonthKey(m, -1))}
                    aria-label="Previous month"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <input
                    type="month"
                    aria-label="Breakdown month"
                    value={cutoffMonth}
                    onChange={(e) => {
                      if (e.target.value) setCutoffMonth(e.target.value);
                    }}
                    className="min-h-[34px] bg-transparent px-2 text-xs font-semibold font-mono-num text-[var(--capy-text)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCutoffMonth((m) => shiftMonthKey(m, 1))}
                    aria-label="Next month"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-[var(--capy-surface)] text-[var(--capy-text-muted)]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCutoffModal(false)}
                  aria-label="Close salary schedule"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveSchedule} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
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
                  Monthly Net (₱)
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
                      15th Budget (₱)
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
                      30th Budget (₱)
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
                  {savingSched ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </form>

            {/* Per-Payday Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[cutoff15, cutoff30].map((c) => (
                <div
                  key={c.cycle}
                  className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold">
                      {c.cycle} Payday · {formatMonthLabel(cutoffMonth)}
                    </h4>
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
                    {c.paidBillsTotal > 0 && (
                      <div className="flex justify-between">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Already Paid for {formatMonthLabel(cutoffMonth)}
                        </span>
                        <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                          {formatPHP(c.paidBillsTotal)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-[var(--capy-text-muted)]">Collectibles from Card Borrowers</span>
                      <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                        +{formatPHP(c.cardCollectibles)}
                      </span>
                    </div>
                  </div>

                  {(c.cutoffCardItems.length > 0 || c.assignedBills.length > 0 || c.cardLinkedBills.length > 0) && (
                    <div className="pt-2 border-t border-[var(--capy-border)] space-y-1.5">
                      {c.cutoffCardItems.map((item) => (
                        <div key={item.summary.card.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-[var(--capy-text-muted)]">
                            {item.summary.card.bankName} {item.summary.card.cardName} (SOA{' '}
                            {formatShortDate(item.cycleInfo.soaDateISO)} → Due{' '}
                            {formatShortDate(item.cycleInfo.dueDateISO)})
                          </span>
                          {item.isPaid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              Paid
                            </span>
                          ) : (
                            <span className="font-mono-num font-semibold shrink-0">
                              {formatPHP(item.remainingDue)}
                            </span>
                          )}
                        </div>
                      ))}
                      {c.assignedBills.map((bill) => {
                        const isPaid = bill.lastPaidMonth === cutoffMonth;
                        const paidEarly =
                          isPaid &&
                          bill.lastPaidDate &&
                          bill.lastPaidDate.startsWith(cutoffMonth) &&
                          Number(bill.lastPaidDate.slice(8, 10)) < bill.dueDay;
                        return (
                          <div key={bill.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate text-[var(--capy-text-muted)]">
                              {bill.name} (Due {bill.dueDay}th)
                            </span>
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                Paid{bill.lastPaidDate ? ` ${bill.lastPaidDate}` : ''}
                                {paidEarly ? ' · Adv' : ''}
                              </span>
                            ) : (
                              <span className="font-mono-num font-semibold shrink-0">
                                {formatPHP(bill.amount)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {c.cardLinkedBills.map(({ bill, cardLabel }) => {
                        const isPaid = bill.lastPaidMonth === cutoffMonth;
                        return (
                          <div key={bill.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate text-[var(--capy-text-muted)]">
                              {bill.name} (Via {cardLabel})
                            </span>
                            <span
                              className={`font-mono-num shrink-0 ${
                                isPaid
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-[var(--capy-text-muted)]'
                              }`}
                            >
                              {isPaid ? `Paid${bill.lastPaidDate ? ` ${bill.lastPaidDate}` : ''}` : formatPHP(bill.amount)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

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
          </div>
        </div>
      )}

      {/* Floating Credit Card Detail Modal */}
      {selectedCardId && (() => {
        const summary = cardSummaries.find((s) => s.card.id === selectedCardId);
        if (!summary) return null;
        const { card } = summary;
        const cardDesign = matchPhCreditCardDesign(
          card.bankName,
          card.cardName,
          card.accentColor,
          card.cardNetwork
        );
        const dueInfo = getCardDueCountdown(summary.cycleInfo, summary.monthlyDueRemaining);
        const dueReminderText =
          dueInfo.status === 'paid'
            ? 'Statement settled for this cycle'
            : dueInfo.status === 'overdue'
              ? `Statement overdue by ${Math.abs(dueInfo.daysUntilDue)} day(s)`
              : dueInfo.daysUntilDue === 0
                ? 'Statement due today'
                : `Statement due in ${dueInfo.daysUntilDue} day(s)`;
        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedCardId(null);
            }}
          >
            <div className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-5 text-[var(--capy-text)]">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className="w-16 h-11 rounded-xl flex flex-col items-center justify-between p-1.5 text-white shrink-0 shadow-xs"
                    style={{ background: cardDesign.gradient }}
                  >
                    <span className="text-[9px] font-mono-num leading-none self-start opacity-85">
                      ••{card.last4 || '0000'}
                    </span>
                    <div className="self-end scale-90 origin-bottom-right">
                      <CardNetworkMark
                        network={card.cardNetwork || cardDesign.network}
                        cardName={card.cardName}
                        size="sm"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold tracking-tight truncate">
                      {card.bankName} {card.cardName}
                    </h2>
                    <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                      SOA {formatShortDate(summary.cycleInfo.soaDateISO)} → Due{' '}
                      {formatShortDate(summary.cycleInfo.dueDateISO)}
                      {summary.cycleInfo.dueIsNextMonth ? ' (next mo)' : ''} · Plan Pay{' '}
                      {formatShortDate(summary.cycleInfo.plannedPayDateISO)}
                    </p>
                    <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num">
                      Pay Cutoff: <strong className="text-[var(--capy-text)]">{card.cutoffAssignment} Payday</strong> · Regular Limit {formatPHP(card.totalLimit)} · Next SOA {formatShortDate(summary.cycleInfo.nextSoaDateISO)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        dueInfo.status === 'overdue'
                          ? 'text-rose-600 dark:text-rose-400'
                          : dueInfo.status === 'due_soon'
                            ? 'text-amber-600 dark:text-amber-400'
                            : dueInfo.status === 'paid'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[var(--capy-text-muted)]'
                      }`}
                    >
                      {dueReminderText}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCardId(null)}
                  aria-label="Close card details"
                  className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)] shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2">

                <button
                  type="button"
                  onClick={() => {
                    setPayModalCardId(card.id);
                    setPayAmount(String(Math.round(summary.monthlyDueRemaining)));
                    setPayAccountId(accounts[0]?.id || '');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  Pay Statement
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId(null);
                    onOpenCardExpenseModal(card.id);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3.5 rounded-xl border border-[var(--capy-accent)]/40 bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>+ Add Expense / Bill</span>
                </button>

                <button
                  type="button"
                  onClick={() => openInstModal(card.id, 'purchase')}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                >
                  + Installment
                </button>

                <button
                  type="button"
                  onClick={() => openInstModal(card.id, 'cash_advance')}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3.5 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
                >
                  <Banknote className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
                  <span>+ Cash Advance</span>
                </button>

                <button
                  type="button"
                  onClick={() => openCardModal(card)}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCreditCard(card.id);
                    setSelectedCardId(null);
                  }}
                  aria-label={`Delete ${card.cardName}`}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Statement & Limit Breakdown */}
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-[var(--capy-bg)] border border-[var(--capy-border)] p-4">
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Available Credit</span>
                  <span className="text-base font-bold font-mono-num break-words">{formatPHP(summary.availableCredit)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Total Statement Due</span>
                  <span className="text-base font-bold font-mono-num break-words">{formatPHP(summary.monthlyDueRemaining)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">My Share</span>
                  <span className="text-base font-bold font-mono-num text-rose-700 dark:text-rose-400 break-words">
                    {formatPHP(summary.myShareDue)}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--capy-text-muted)] block">Others’ Share</span>
                  <span className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 break-words">
                    {formatPHP(summary.othersShareDue)}
                  </span>
                </div>
              </div>

              {/* Utilization Progress */}
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--capy-text-muted)]">
                    <span>
                      Installments Principal:{' '}
                      <strong className="font-mono-num text-[var(--capy-text)]">
                        {formatPHP(summary.remainingInstallmentPrincipal)}
                      </strong>{' '}
                      · Unbilled Charges:{' '}
                      <strong className="font-mono-num text-[var(--capy-text)]">
                        {formatPHP(summary.unbilledChargesTotal)}
                      </strong>
                    </span>
                    <span className="font-mono-num">{summary.utilizationPct.toFixed(1)}% used</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${summary.utilizationPct}%`,
                        backgroundColor: summary.utilizationPct > 80 ? '#DC2626' : card.accentColor || '#3F624D',
                      }}
                    />
                  </div>
                </div>

                {summary.hasMadnessLimit && summary.madnessLimit > 0 && (
                  <div className="space-y-1 pt-1 border-t border-[var(--capy-border)]">
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--capy-text-muted)]">
                      <span>
                        Madness Limit: Used{' '}
                        <strong className="font-mono-num text-[var(--capy-text)]">
                          {formatPHP(summary.madnessUsed)}
                        </strong>{' '}
                        of{' '}
                        <strong className="font-mono-num text-[var(--capy-text)]">
                          {formatPHP(summary.madnessLimit)}
                        </strong>
                      </span>
                      <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                        {formatPHP(summary.madnessAvailable)} avail ({summary.madnessUtilizationPct.toFixed(1)}% used)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--capy-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${summary.madnessUtilizationPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Ongoing Installments */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                  Ongoing Installments ({summary.activeInstallments.length})
                </h3>
                {summary.activeInstallments.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-2">
                    No active installment plans on this card.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.activeInstallments.map((inst: Installment) => {
                      const effectiveCutoff =
                        inst.cutoffOverride === 'card_default' ? card.cutoffAssignment : inst.cutoffOverride;
                      return (
                        <div
                          key={inst.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold">{inst.itemName}</span>
                              {inst.installmentKind === 'cash_advance' && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] text-[10px] font-semibold">
                                  Cash Advance
                                </span>
                              )}
                              <span className="text-xs text-[var(--capy-text-muted)]">
                                · {inst.isBorrowed ? `Borrowed by ${inst.borrowerName || 'Someone'}` : 'Mine'}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                              {inst.merchant} · Term {inst.paidTerms}/{inst.totalTerms} · {effectiveCutoff} · Total{' '}
                              {formatPHP(inst.totalAmount)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-sm font-bold font-mono-num mr-1">
                              {formatPHP(inst.monthlyAmortization)}/mo
                            </span>

                            {inst.isBorrowed && (
                              <button
                                type="button"
                                onClick={() => toggleInstallmentBorrowerPaid(inst.id)}
                                className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-medium border transition-colors ${
                                  inst.borrowerPaidCurrentMonth
                                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--capy-border)] text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{inst.borrowerPaidCurrentMonth ? 'Borrower Paid' : 'Mark Paid'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => advanceInstallmentTerm(inst.id)}
                              className="min-h-[34px] px-2.5 rounded-xl border border-[var(--capy-border)] text-xs font-medium hover:bg-[var(--capy-surface-muted)]"
                            >
                              +1 Term
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteInstallment(inst.id)}
                              aria-label={`Delete ${inst.itemName}`}
                              className="p-2 rounded-lg text-[var(--capy-text-muted)] hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recurring Bills Charged to This Card */}
              {summary.cardRecurringBills.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Recurring Bills Assigned to This Card ({summary.cardRecurringBills.length})
                  </h3>
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.cardRecurringBills.map((bill) => {
                      const billPaid = bill.lastPaidMonth === curMonth;
                      return (
                        <div key={bill.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{bill.name}</p>
                            <p className="text-[var(--capy-text-muted)] font-mono-num">
                              Due {bill.dueDay}th · {billPaid ? `Charged for ${curMonth}` : 'Scheduled in monthly bill'}
                            </p>
                          </div>
                          <span className="font-mono-num font-bold shrink-0">{formatPHP(bill.amount)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Shared Card Swipes */}
              {summary.cardTransactions.some((t) => t.isForSomeoneElse) && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                    Shared Card Swipes
                  </h3>
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.cardTransactions
                      .filter((t) => t.isForSomeoneElse)
                      .map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold">{tx.merchant}</span>
                            <span className="text-[var(--capy-text-muted)]">
                              {' '}
                              · For {tx.borrowerName} · {tx.dateISO.slice(0, 10)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num font-bold">{formatPHP(tx.amount)}</span>
                            <button
                              type="button"
                              onClick={() => toggleTransactionBorrowerSettled(tx.id)}
                              className={`px-2.5 py-1 rounded-lg border font-medium ${
                                tx.borrowerSettled
                                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                  : 'border-[var(--capy-border)] text-[var(--capy-text-muted)]'
                              }`}
                            >
                              {tx.borrowerSettled ? 'Settled' : 'Collect'}
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Card Transactions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--capy-text-muted)]">
                  Card Transactions ({summary.cardTransactions.length})
                </h3>
                {summary.cardTransactions.length === 0 ? (
                  <p className="text-xs text-[var(--capy-text-muted)] py-2">
                    No card charges or payments logged for this card yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--capy-border)] border border-[var(--capy-border)] rounded-2xl px-4">
                    {summary.cardTransactions.map((tx) => (
                      <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{tx.merchant}</p>
                          <p className="text-[var(--capy-text-muted)] truncate">
                            {tx.dateISO.replace('T', ' ')} · {tx.category} · {tx.platform}
                            {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num font-bold shrink-0 ${
                            tx.type === 'payment' ? 'text-emerald-700 dark:text-emerald-400' : ''
                          }`}
                        >
                          {tx.type === 'payment' ? 'Paid ' : ''}
                          {formatPHP(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Account Add / Edit Modal */}
      {showAccountModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAccountModal(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4 text-[var(--capy-text)]">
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
              {/* Live Auto-Styled Account Preview */}
              {(() => {
                const previewDesign = matchPhAccountDesign({ type, institution, name });
                return (
                  <div
                    className="rounded-2xl p-4 text-white relative overflow-hidden shadow-md"
                    style={{ background: previewDesign.gradient }}
                  >
                    <div className="pointer-events-none absolute -right-5 -top-6 w-20 h-20 rounded-full bg-white/10" />
                    <div className="relative flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-white/80 font-semibold truncate">
                          {institution || (type === 'ewallet' ? 'E-Wallet' : type === 'bank' ? 'Bank' : 'Cash')} ·{' '}
                          {previewDesign.badgeLabel}
                        </p>
                        <p className="text-base font-bold truncate mt-0.5">
                          {name || 'New Account'}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono-num text-white/90 shrink-0">
                        {last4 ? `•••• ${last4}` : type.toUpperCase()}
                      </span>
                    </div>
                    <p className="relative mt-3 text-lg font-bold font-mono-num">
                      {formatPHP(parseFloat(balance) || 0)}
                    </p>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Account Type
                </label>
                <select
                  value={type}
                  onChange={(e) => {
                    const nextType = e.target.value as AccountType;
                    setType(nextType);
                    if (!editingAccount) {
                      if (nextType === 'cash') {
                        setInstitution('Physical Cash');
                        setName('Cash on Hand');
                      } else if (nextType === 'ewallet') {
                        setInstitution('GCash');
                        setName('GCash');
                      } else {
                        setInstitution('BPI');
                        setName('BPI Savings');
                      }
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  <option value="ewallet">E-Wallet (GCash, Maya, ShopeePay, etc.)</option>
                  <option value="bank">Bank Account (BPI, SeaBank, GoTyme, BDO, etc.)</option>
                  <option value="cash">Cash on Hand</option>
                </select>
              </div>

              {type !== 'cash' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    PH Institution Preset (Auto-Colors Card)
                  </label>
                  <select
                    value={
                      PH_ACCOUNT_CATALOG.find(
                        (a) =>
                          a.type === type &&
                          a.institution.toLowerCase() === institution.trim().toLowerCase()
                      )?.id || ''
                    }
                    onChange={(e) => {
                      const picked = PH_ACCOUNT_CATALOG.find((a) => a.id === e.target.value);
                      if (!picked) return;
                      setInstitution(picked.institution);
                      if (
                        !editingAccount &&
                        (!name.trim() ||
                          PH_ACCOUNT_CATALOG.some(
                            (a) =>
                              name.trim().toLowerCase() === a.institution.toLowerCase() ||
                              name.trim().toLowerCase() === `${a.institution.toLowerCase()} savings`
                          ))
                      ) {
                        setName(type === 'bank' ? `${picked.institution} Savings` : picked.institution);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="">Custom / Other Institution...</option>
                    {PH_ACCOUNT_CATALOG.filter((a) => a.type === type).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.institution} ({a.badgeLabel})
                      </option>
                    ))}
                  </select>
                </div>
              )}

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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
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
                <div className="min-w-0">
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

      {/* Credit Card Add / Edit Modal */}
      {showCardModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCardModal(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4 text-[var(--capy-text)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{editingCard ? 'Edit Credit Card' : 'Add Credit Card'}</h3>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="space-y-3">
              {/* Live PH Card Design Preview */}
              {(() => {
                const liveDesign = matchPhCreditCardDesign(
                  bankName,
                  cardName,
                  manualColorOverride ? accentColor : undefined,
                  cardNetwork
                );
                return (
                  <div
                    className="rounded-2xl p-4 text-white relative overflow-hidden shadow-md"
                    style={{ background: liveDesign.gradient }}
                  >
                    <div className="pointer-events-none absolute -right-5 -top-6 w-20 h-20 rounded-full bg-white/10" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/15" />
                    <div className="relative flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-white/80 font-semibold truncate">
                          {bankName || 'PH Bank'} · {liveDesign.tierLabel}
                        </p>
                        <p className="text-base font-bold truncate mt-0.5">
                          {cardName || 'Card Product Name'}
                        </p>
                      </div>
                      <div
                        className="w-8 h-5 rounded-md border border-amber-200/60 shrink-0"
                        style={{
                          background: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 55%, #D97706 100%)',
                        }}
                      />
                    </div>
                    <div className="relative mt-4 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-num text-white/90 tracking-wider">
                        •••• {cardLast4 || '0000'}
                      </span>
                      <CardNetworkMark
                        network={cardNetwork}
                        cardName={cardName}
                        size="sm"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* PH Credit Card Catalog Preset Dropdown */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)]">
                    PH Card Preset (Auto-Colors &amp; Network)
                  </label>
                  {manualColorOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualColorOverride(false);
                        applyCardAutoMatch(bankName, cardName, true);
                      }}
                      className="text-[11px] font-semibold text-[var(--capy-accent)] hover:underline"
                    >
                      Reset to Auto-Color
                    </button>
                  )}
                </div>
                <select
                  value={selectedCardPresetId}
                  onChange={(e) => {
                    const presetId = e.target.value;
                    setSelectedCardPresetId(presetId);
                    const preset = PH_CREDIT_CARD_CATALOG.find((p) => p.id === presetId);
                    if (preset) {
                      setBankName(preset.bank);
                      setCardName(preset.cardName);
                      setCardNetwork(preset.network);
                      setAccentColor(preset.accentColor);
                      setManualColorOverride(false);
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  <option value="">Custom or Type Below ({PH_CREDIT_CARD_CATALOG.length} PH Cards)...</option>
                  {(() => {
                    const allGroups = getGroupedCardPresets();
                    const bLower = bankName.trim().toLowerCase();
                    const sorted = [...allGroups].sort((a, b) => {
                      const aMatch = bLower && (a.bank.toLowerCase().includes(bLower) || bLower.includes(a.bank.toLowerCase())) ? 0 : 1;
                      const bMatch = bLower && (b.bank.toLowerCase().includes(bLower) || bLower.includes(b.bank.toLowerCase())) ? 0 : 1;
                      return aMatch - bMatch;
                    });
                    return sorted.map((group) => (
                      <optgroup key={group.bank} label={group.bank}>
                        {group.presets.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.cardName} ({preset.network.toUpperCase()})
                          </option>
                        ))}
                      </optgroup>
                    ));
                  })()}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Bank</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.bankName}
                    value={bankName}
                    list="ph-card-banks"
                    onChange={(e) => {
                      const nextBank = e.target.value;
                      setBankName(nextBank);
                      applyCardAutoMatch(nextBank, cardName);
                    }}
                    placeholder="BPI, BDO, UnionBank, RCBC"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  />
                  <datalist id="ph-card-banks">
                    {PH_CARD_BANKS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Card Name</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.cardName}
                    value={cardName}
                    onChange={(e) => {
                      const nextCard = e.target.value;
                      setCardName(nextCard);
                      applyCardAutoMatch(bankName, nextCard);
                    }}
                    placeholder="Amore Cashback, ShopMore, Rewards"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Card Network / Type
                  </label>
                  <select
                    value={cardNetwork}
                    onChange={(e) => setCardNetwork(e.target.value as CardNetwork)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    {CARD_NETWORKS.map((net) => (
                      <option key={net.value} value={net.value}>
                        {net.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Total Limit (₱)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={totalLimit}
                    onChange={(e) => setTotalLimit(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Last 4 Digits</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="4821"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold">Enable Madness Limit</p>
                    <p className="text-[11px] text-[var(--capy-text-muted)]">
                      Track a secondary bonus credit limit separately from the regular limit
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={hasMadnessLimit}
                    onChange={(e) => setHasMadnessLimit(e.target.checked)}
                    className="w-4 h-4 accent-[var(--capy-accent)] rounded shrink-0"
                  />
                </label>
                {hasMadnessLimit && (
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                      Madness Limit Amount (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={madnessLimit}
                      onChange={(e) => setMadnessLimit(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
                    />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">SOA Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={soaDay}
                    onChange={(e) => setSoaDay(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Due Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Salary Schedule</label>
                  <select
                    value={cutoffAssignment}
                    onChange={(e) => setCutoffAssignment(e.target.value as CutoffCycle)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                  >
                    <option value="15th">15th Payday</option>
                    <option value="30th">30th Payday</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Card Color {manualColorOverride ? '(Custom)' : '(Auto)'}
                  </label>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => {
                      setAccentColor(e.target.value);
                      setManualColorOverride(true);
                    }}
                    className="w-full h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-1 cursor-pointer"
                  />
                </div>
              </div>
              {(() => {
                const sNum = Math.min(31, Math.max(1, parseInt(soaDay, 10) || 1));
                const dNum = Math.min(31, Math.max(1, parseInt(dueDay, 10) || 15));
                const preview = getCardBillingCycleForSoaMonth(
                  { soaDay: sNum, dueDay: dNum, cutoffAssignment },
                  curMonth
                );
                return (
                  <p className="text-[11px] rounded-xl bg-[var(--capy-bg)] border border-[var(--capy-border)] px-3 py-2 text-[var(--capy-text-muted)] leading-relaxed">
                    Cycle preview: SOA <strong className="text-[var(--capy-text)]">{formatShortDate(preview.soaDateISO)}</strong>{' '}
                    → Due <strong className="text-[var(--capy-text)]">{formatShortDate(preview.dueDateISO)}</strong>
                    {preview.dueIsNextMonth ? ' (next month)' : ' (same month)'} · Planned Pay:{' '}
                    <strong className="text-[var(--capy-accent)]">{formatShortDate(preview.plannedPayDateISO)}</strong>{' '}
                    ({cutoffAssignment} payday, before next SOA on {formatShortDate(preview.nextSoaDateISO)}).
                  </p>
                );
              })()}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCardModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Save Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Installment & Cash Advance Modal (up to 60 months) */}
      {showInstModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowInstModal(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4 text-[var(--capy-text)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {installmentKind === 'cash_advance' ? 'Credit Cash Advance' : 'Add Installment Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setShowInstModal(false)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInstallment} className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                <button
                  type="button"
                  onClick={() => {
                    setInstallmentKind('purchase');
                    if (itemName === 'Credit Cash Advance') setItemName('');
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    installmentKind === 'purchase'
                      ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                      : 'text-[var(--capy-text-muted)]'
                  }`}
                >
                  Purchase Installment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInstallmentKind('cash_advance');
                    if (!itemName.trim()) setItemName('Credit Cash Advance');
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    installmentKind === 'cash_advance'
                      ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                      : 'text-[var(--capy-text-muted)]'
                  }`}
                >
                  Credit Cash Advance
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  {installmentKind === 'cash_advance' ? 'Cash Advance Label' : 'Item Name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.itemName}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={
                    installmentKind === 'cash_advance'
                      ? 'e.g. BPI Credit-to-Cash / Emergency Funds'
                      : 'e.g. iPhone 16 Pro'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  {installmentKind === 'cash_advance' ? 'Bank / Source' : 'Merchant'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder={
                    installmentKind === 'cash_advance'
                      ? 'e.g. BPI / UnionBank / RCBC'
                      : 'Power Mac Center / Abenson'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    {installmentKind === 'cash_advance' ? 'Cash Advance Amount (₱)' : 'Total Amount (₱)'}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={totalAmount}
                    onChange={(e) => {
                      setTotalAmount(e.target.value);
                      const t = Math.min(60, Math.max(1, parseInt(totalTerms, 10) || 1));
                      setMonthlyAmort(((parseFloat(e.target.value) || 0) / t).toFixed(2));
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Monthly Amort (₱)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={monthlyAmort}
                    onChange={(e) => setMonthlyAmort(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              {(() => {
                const targetInstCard = creditCards.find((c) => c.id === instCardId);
                return targetInstCard?.hasMadnessLimit && (targetInstCard.madnessLimit ?? 0) > 0 ? (
                  <div>
                    <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                      Credit Limit Bucket ({targetInstCard.bankName})
                    </label>
                    <select
                      value={limitScope}
                      onChange={(e) => setLimitScope(e.target.value as LimitScope)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                    >
                      <option value="regular">Regular Credit Limit</option>
                      <option value="madness">Madness Limit (Bonus Limit)</option>
                    </select>
                  </div>
                ) : null;
              })()}

              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Installment Term Preset
                </label>
                <select
                  value={
                    INSTALLMENT_TERM_PRESETS.includes(
                      (parseInt(totalTerms, 10) || 0) as (typeof INSTALLMENT_TERM_PRESETS)[number]
                    )
                      ? totalTerms
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setTotalTerms(e.target.value);
                      const n = parseInt(e.target.value, 10) || 1;
                      if (totalAmount) {
                        setMonthlyAmort(((parseFloat(totalAmount) || 0) / n).toFixed(2));
                      }
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                >
                  <option value="">Custom months ({totalTerms || 1} mos)</option>
                  {INSTALLMENT_TERM_PRESETS.map((n) => (
                    <option key={n} value={n}>
                      {n} months
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    Months (1-60)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    required
                    value={totalTerms}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setTotalTerms(raw);
                      const t = Math.min(60, Math.max(1, parseInt(raw, 10) || 1));
                      if (totalAmount) {
                        setMonthlyAmort(((parseFloat(totalAmount) || 0) / t).toFixed(2));
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Paid Terms</label>
                  <input
                    type="number"
                    min="0"
                    max={Math.min(60, Math.max(1, parseInt(totalTerms, 10) || 60))}
                    value={paidTerms}
                    onChange={(e) => setPaidTerms(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Payday</label>
                  <select
                    value={cutoffOverride}
                    onChange={(e) => setCutoffOverride(e.target.value as 'card_default' | CutoffCycle)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-2 text-xs"
                  >
                    <option value="card_default">Card Default</option>
                    <option value="15th">15th</option>
                    <option value="30th">30th</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                    First Payment Date
                  </label>
                  <input
                    type="date"
                    value={firstPaymentDate}
                    onChange={(e) => setFirstPaymentDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              {installmentKind === 'cash_advance' && (
                <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <Banknote className="w-4 h-4 text-[var(--capy-accent)]" />
                      <span>Deposit Cash Proceeds to Wallet / Bank?</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={addCashAdvanceDeposit}
                      onChange={(e) => setAddCashAdvanceDeposit(e.target.checked)}
                      className="w-5 h-5 accent-[var(--capy-accent)]"
                    />
                  </label>
                  {addCashAdvanceDeposit && (
                    <select
                      value={depositAccountId}
                      onChange={(e) => setDepositAccountId(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({formatPHP(acc.balance)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <span>Borrowed by Someone Else?</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isBorrowed}
                    onChange={(e) => setIsBorrowed(e.target.checked)}
                    className="w-5 h-5 accent-[var(--capy-accent)]"
                  />
                </label>
                {isBorrowed && (
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.borrowerName}
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    placeholder="Borrower name (e.g. Ate Marga)"
                    className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm"
                  />
                )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInstModal(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  {installmentKind === 'cash_advance' ? 'Save Cash Advance' : 'Add Installment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Statement Modal */}
      {payModalCardId && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPayModalCardId(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-5 sm:p-6 space-y-4 text-[var(--capy-text)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Pay Credit Card Statement</h3>
              <button
                type="button"
                onClick={() => setPayModalCardId(null)}
                className="p-2 rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePayStatement} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Amount to Pay (₱)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-base font-bold font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Deduct From Wallet / Bank
                </label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatPHP(acc.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPayModalCardId(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <WithdrawToCashModal
        open={showWithdrawModal}
        onClose={() => setShowWithdrawModal(false)}
        initialFromAccountId={withdrawFromId}
        initialGroupFilter={withdrawGroup}
      />
    </div>
  );
};
