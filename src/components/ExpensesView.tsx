import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  CreditCard as CardIcon,
  History,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Split,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BillsAndPautangView } from './BillsAndPautangView';
import { CategoryIconTile, formatDayGroupLabel } from './CategoryIconTile';
import { ShopBillingModal } from './ShopBillingModal';
import { SplitBillModal } from './SplitBillModal';
import { TransactionHistoryModal } from './TransactionHistoryModal';
import { useFinance } from '../context/FinanceContext';
import {
  computeShopBillingSummaries,
  formatOrdinalDay,
  formatPHP,
  getCurrentMonthKey,
  getNowDateTimeLocal,
  getTodayISO,
  inferUpcomingCutoff,
} from '../lib/financeMath';
import {
  BNPL_TERM_PRESETS,
  DEFAULT_SHOPPING_PLATFORMS,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  INSTALLMENT_TERM_PRESETS,
  type CutoffCycle,
  type ExpensesSubTab,
  type InstallmentKind,
  type LimitScope,
  type PaymentMethod,
  type SplitBillSummary,
  type TransactionType,
} from '../types/finance';

interface ExpensesViewProps {
  activeSubTab?: ExpensesSubTab;
  onSubTabChange?: (tab: ExpensesSubTab) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  activeSubTab,
  onSubTabChange,
}) => {
  const {
    workspace,
    accounts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
    pautang,
    borrowedDebts,
    addTransaction,
    recordSplitExpense,
    saveInstallment,
    ensureShopBillingAccount,
    toggleTransactionBorrowerSettled,
    deleteTransaction,
    addCustomPlatform,
    removeCustomPlatform,
  } = useFinance();

  const [internalSubTab, setInternalSubTab] = useState<ExpensesSubTab>('spend');
  const currentSubTab = activeSubTab ?? internalSubTab;
  const handleSubTabChange = (tab: ExpensesSubTab) => {
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };

  // Entry Form State
  const [entryKind, setEntryKind] = useState<'expense' | 'online'>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [platform, setPlatform] = useState<string>('In-Store');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    accounts.some((a) => a.type === 'ewallet')
      ? 'ewallet'
      : accounts.some((a) => a.type === 'cash')
        ? 'cash'
        : creditCards.length > 0
          ? 'credit_card'
          : 'ewallet'
  );
  const [sourceId, setSourceId] = useState<string>(() => accounts[0]?.id || creditCards[0]?.id || '');
  const [limitScope, setLimitScope] = useState<LimitScope>('regular');
  const [dateISO, setDateISO] = useState<string>(() => getNowDateTimeLocal());
  const [notes, setNotes] = useState('');
  const [isForSomeoneElse, setIsForSomeoneElse] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [alsoCreatePautang, setAlsoCreatePautang] = useState(true);

  // Split Bill State
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitBill, setSplitBill] = useState<SplitBillSummary | null>(null);

  // Installment / Cash Advance State
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentKind, setInstallmentKind] = useState<InstallmentKind>('purchase');
  const [totalTerms, setTotalTerms] = useState('12');
  const [firstPaymentDate, setFirstPaymentDate] = useState<string>(() => getTodayISO());
  const [customMonthlyAmort, setCustomMonthlyAmort] = useState('');
  const [addCashAdvanceDeposit, setAddCashAdvanceDeposit] = useState(true);
  const [depositAccountId, setDepositAccountId] = useState<string>(() => accounts[0]?.id || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Collapsible Form & Custom Shop Manager State
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [showCustomShopForm, setShowCustomShopForm] = useState(false);
  const [newPlatformName, setNewPlatformName] = useState('');
  const [activeShopModal, setActiveShopModal] = useState<string | null>(null);

  // History Filters
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'expense' | 'online'>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const curMonth = getCurrentMonthKey();

  const allPlatforms = useMemo(
    () => [...DEFAULT_SHOPPING_PLATFORMS, ...(workspace.customPlatforms || [])],
    [workspace.customPlatforms]
  );

  const onlineShopNames = useMemo(
    () => allPlatforms.filter((p) => p !== 'In-Store'),
    [allPlatforms]
  );

  const shopSummaries = useMemo(
    () => computeShopBillingSummaries(shopAccounts, installments, transactions, curMonth),
    [shopAccounts, installments, transactions, curMonth]
  );

  const shopSummaryByPlatform = useMemo(() => {
    const map = new Map<string, (typeof shopSummaries)[number]>();
    for (const s of shopSummaries) {
      map.set(s.shop.platformName.trim().toLowerCase(), s);
    }
    return map;
  }, [shopSummaries]);

  const isCardSource =
    paymentMethod === 'credit_card' ||
    paymentMethod === 'spaylater' ||
    paymentMethod === 'lazpaylater' ||
    paymentMethod === 'shop_paylater';
  const isBnplDirectCapable =
    paymentMethod === 'spaylater' ||
    paymentMethod === 'lazpaylater' ||
    paymentMethod === 'shop_paylater';
  const resolvedSourceList = isCardSource ? creditCards : accounts;
  const effectiveSourceId =
    isBnplDirectCapable && sourceId === 'bnpl-direct'
      ? 'bnpl-direct'
      : resolvedSourceList.find((s) => s.id === sourceId)?.id ||
        (isBnplDirectCapable ? 'bnpl-direct' : resolvedSourceList[0]?.id || '');

  const resolveDirectShopPlatform = () => {
    if (paymentMethod === 'spaylater') {
      return platform !== 'In-Store' ? platform : 'Shopee';
    }
    if (paymentMethod === 'lazpaylater') {
      return platform !== 'In-Store' ? platform : 'Lazada';
    }
    return platform !== 'In-Store' ? platform : shopAccounts[0]?.platformName || 'TikTok Shop';
  };

  const directShopPlatform = resolveDirectShopPlatform();
  const matchedDirectShop = shopAccounts.find(
    (s) => s.platformName.trim().toLowerCase() === directShopPlatform.trim().toLowerCase()
  );
  const selectedCardForScope =
    paymentMethod === 'credit_card' && effectiveSourceId && effectiveSourceId !== 'bnpl-direct'
      ? creditCards.find((c) => c.id === effectiveSourceId)
      : undefined;
  const effectiveCutoffCycle: CutoffCycle =
    selectedCardForScope?.cutoffAssignment ||
    (isBnplDirectCapable && effectiveSourceId === 'bnpl-direct' && matchedDirectShop?.hasSoaDue
      ? matchedDirectShop.cutoffAssignment
      : inferUpcomingCutoff());

  const shopBnplTerms = useMemo(() => {
    if (matchedDirectShop?.installmentEnabled && matchedDirectShop.allowedInstallmentTerms?.length) {
      return [...matchedDirectShop.allowedInstallmentTerms].sort((a, b) => a - b);
    }
    return [...BNPL_TERM_PRESETS];
  }, [matchedDirectShop]);

  const parsedAmount = parseFloat(amount) || 0;
  const parsedTerms = Math.min(60, Math.max(1, parseInt(totalTerms, 10) || 1));
  const computedMonthly = parsedAmount > 0 ? parsedAmount / parsedTerms : 0;
  const effectiveMonthlyAmort =
    customMonthlyAmort.trim() !== '' && Number.isFinite(parseFloat(customMonthlyAmort))
      ? parseFloat(customMonthlyAmort)
      : Math.round(computedMonthly * 100) / 100;

  const expenseTransactions = useMemo(
    () => transactions.filter((tx) => tx.type === 'expense' || tx.type === 'card_charge'),
    [transactions]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    expenseTransactions.forEach((tx) => {
      const m = tx.dateISO.slice(0, 7);
      if (m.length === 7) set.add(m);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [expenseTransactions]);

  const monthlySpendTotal = useMemo(
    () =>
      expenseTransactions
        .filter((tx) => tx.dateISO.startsWith(curMonth))
        .reduce((s, tx) => s + tx.amount, 0),
    [expenseTransactions, curMonth]
  );

  const platformStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number; activeInstCount: number }>();
    const addEntry = (platName: string, amt: number, isInst = false, isActiveInst = false) => {
      const matched = onlineShopNames.find(
        (p) => p.toLowerCase() === platName.trim().toLowerCase()
      );
      const key = matched || platName;
      const prev = map.get(key) || { count: 0, total: 0, activeInstCount: 0 };
      map.set(key, {
        count: prev.count + 1,
        total: prev.total + amt,
        activeInstCount: prev.activeInstCount + (isInst && isActiveInst ? 1 : 0),
      });
    };

    for (const tx of expenseTransactions) {
      if (!tx.platform || tx.platform === 'In-Store') continue;
      addEntry(tx.platform, tx.amount);
    }
    for (const inst of installments) {
      const linkedShop = shopAccounts.find((s) => s.id === inst.cardId);
      const platName = linkedShop?.platformName || inst.merchant;
      const isOnlineInst =
        inst.billingSourceType === 'shop' ||
        Boolean(linkedShop) ||
        onlineShopNames.some((p) => p.toLowerCase() === platName.trim().toLowerCase());
      if (!isOnlineInst) continue;
      addEntry(platName, inst.totalAmount, true, inst.paidTerms < inst.totalTerms);
    }
    return map;
  }, [expenseTransactions, installments, shopAccounts, onlineShopNames]);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenseTransactions.filter((tx) => {
      const isOnline =
        (tx.platform && tx.platform !== 'In-Store') || tx.category === 'Online Shopping';
      if (historyTypeFilter === 'online' && !isOnline) return false;
      if (historyTypeFilter === 'expense' && isOnline) return false;
      if (platformFilter !== 'ALL' && tx.platform !== platformFilter) return false;
      if (monthFilter !== 'ALL' && !tx.dateISO.startsWith(monthFilter)) return false;
      if (q) {
        const hay = `${tx.merchant} ${tx.category} ${tx.platform} ${tx.sourceLabel} ${tx.notes} ${tx.borrowerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenseTransactions, historyTypeFilter, platformFilter, monthFilter, search]);

  const filteredTotal = useMemo(
    () => filteredHistory.reduce((s, tx) => s + tx.amount, 0),
    [filteredHistory]
  );

  const groupedByDay = useMemo(() => {
    const groups: Array<{
      dayKey: string;
      label: string;
      dayTotal: number;
      items: typeof filteredHistory;
    }> = [];
    const indexMap = new Map<string, number>();

    for (const tx of filteredHistory) {
      const dayKey = tx.dateISO.slice(0, 10) || 'Unknown';
      const existingIdx = indexMap.get(dayKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(tx);
        groups[existingIdx].dayTotal += tx.amount;
      } else {
        indexMap.set(dayKey, groups.length);
        groups.push({
          dayKey,
          label: formatDayGroupLabel(dayKey),
          dayTotal: tx.amount,
          items: [tx],
        });
      }
    }
    return groups;
  }, [filteredHistory]);

  const handleEntryKindSwitch = (kind: 'expense' | 'online') => {
    setError(null);
    setEntryKind(kind);
    if (kind === 'online') {
      setCategory('Online Shopping');
      setPlatform((prev) => (prev === 'In-Store' ? onlineShopNames[0] || 'TikTok Shop' : prev));
      setInstallmentKind('purchase');
    } else {
      setCategory((prev) => (prev === 'Online Shopping' ? 'Food & Dining' : prev));
      setPlatform('In-Store');
    }
  };

  const handleSelectPlatform = (plat: string) => {
    setPlatform(plat);
  };

  const handlePaymentMethodChange = (pm: PaymentMethod) => {
    setPaymentMethod(pm);
    if (pm === 'cash' || pm === 'cod') {
      const cashAcc = accounts.find((a) => a.type === 'cash') || accounts[0];
      if (cashAcc) setSourceId(cashAcc.id);
      setIsInstallment(false);
      setLimitScope('regular');
    } else if (pm === 'ewallet') {
      const ew = accounts.find((a) => a.type === 'ewallet') || accounts[0];
      if (ew) setSourceId(ew.id);
      setIsInstallment(false);
      setLimitScope('regular');
    } else if (pm === 'bank') {
      const bk = accounts.find((a) => a.type === 'bank') || accounts[0];
      if (bk) setSourceId(bk.id);
      setIsInstallment(false);
      setLimitScope('regular');
    } else if (pm === 'credit_card') {
      const targetCard = creditCards.find((c) => c.id === sourceId) || creditCards[0];
      if (targetCard) {
        setSourceId(targetCard.id);
        if (!targetCard.hasMadnessLimit) setLimitScope('regular');
      }
    } else {
      setInstallmentKind('purchase');
      setSourceId('bnpl-direct');
      setLimitScope('regular');
      if (pm === 'spaylater' && platform === 'In-Store') setPlatform('Shopee');
      if (pm === 'lazpaylater' && platform === 'In-Store') setPlatform('Lazada');
    }
  };

  const handleToggleInstallment = (checked: boolean) => {
    setIsInstallment(checked);
    if (checked) {
      setSplitBill(null);
      if (!isCardSource) {
        if (entryKind === 'online') {
          const defaultBnpl: PaymentMethod =
            platform === 'Shopee'
              ? 'spaylater'
              : platform === 'Lazada'
                ? 'lazpaylater'
                : 'shop_paylater';
          setPaymentMethod(defaultBnpl);
          setSourceId('bnpl-direct');
          const shopMatch = shopAccounts.find(
            (s) => s.platformName.trim().toLowerCase() === platform.trim().toLowerCase()
          );
          if (shopMatch?.installmentEnabled && shopMatch.allowedInstallmentTerms?.length) {
            setTotalTerms(String(shopMatch.allowedInstallmentTerms[0]));
          } else {
            setTotalTerms('3');
          }
        } else if (creditCards.length > 0) {
          setPaymentMethod('credit_card');
          setSourceId(creditCards[0].id);
        } else {
          setPaymentMethod('shop_paylater');
          setSourceId('bnpl-direct');
        }
      }
    } else {
      setInstallmentKind('purchase');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid amount greater than ₱0.');
      return;
    }
    if (!splitBill && isForSomeoneElse && !borrowerName.trim()) {
      setError('Enter the borrower’s name when charging for someone else.');
      return;
    }

    const selectedCard =
      effectiveSourceId && effectiveSourceId !== 'bnpl-direct'
        ? creditCards.find((c) => c.id === effectiveSourceId)
        : undefined;

    if (isInstallment && paymentMethod === 'credit_card' && !selectedCard) {
      setError('Please add or select a Credit Card in Wallets & Cards to track a card installment.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const selectedAcc = accounts.find((a) => a.id === effectiveSourceId);
      const isDirectShopBnpl = isBnplDirectCapable && effectiveSourceId === 'bnpl-direct';
      const resolvedShopAccount = isDirectShopBnpl
        ? await ensureShopBillingAccount(
            directShopPlatform,
            paymentMethod === 'spaylater'
              ? 'SPayLater'
              : paymentMethod === 'lazpaylater'
                ? 'LazPayLater'
                : undefined
          )
        : undefined;

      const resolvedSourceId = resolvedShopAccount
        ? resolvedShopAccount.id
        : effectiveSourceId === 'bnpl-direct'
          ? ''
          : effectiveSourceId;

      const sourceLabel = isCardSource
        ? selectedCard
          ? `${selectedCard.bankName} ${selectedCard.cardName}`
          : resolvedShopAccount
            ? `${resolvedShopAccount.platformName} (${resolvedShopAccount.billingLabel})`
            : paymentMethod === 'spaylater'
              ? 'SPayLater Direct'
              : paymentMethod === 'lazpaylater'
                ? 'LazPayLater Direct'
                : 'Shop PayLater'
        : selectedAcc?.name || 'Cash / Wallet';

      const finalPlatform = entryKind === 'online' ? platform : 'In-Store';
      const resolvedLimitScope: LimitScope =
        paymentMethod === 'credit_card' && selectedCard?.hasMadnessLimit ? limitScope : 'regular';

      const cleanMerchant =
        merchant.trim() || (entryKind === 'online' ? `${finalPlatform} Order` : 'Expense');

      if (splitBill && !isInstallment) {
        await recordSplitExpense({
          baseData: {
            type: isCardSource ? 'card_charge' : 'expense',
            amount: numericAmount,
            category,
            merchant: cleanMerchant,
            platform: finalPlatform,
            paymentMethod,
            sourceId: resolvedSourceId,
            sourceLabel,
            ...(selectedCard?.hasMadnessLimit ? { limitScope: resolvedLimitScope } : {}),
            dateISO,
            notes,
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: effectiveCutoffCycle,
            isBilled: false,
            isSample: false,
          },
          split: { ...splitBill, totalAmount: numericAmount },
        });
      } else if (isInstallment) {
        const finalMonthly =
          effectiveMonthlyAmort > 0 ? effectiveMonthlyAmort : numericAmount / parsedTerms;
        const instItem =
          merchant.trim() ||
          (installmentKind === 'cash_advance'
            ? 'Credit Cash Advance'
            : entryKind === 'online'
              ? `${finalPlatform} Order`
              : 'Installment Purchase');

        if (selectedCard) {
          await saveInstallment(
            {
              cardId: selectedCard.id,
              billingSourceType: 'card',
              itemName: instItem,
              merchant:
                entryKind === 'online' && finalPlatform !== 'In-Store'
                  ? finalPlatform
                  : installmentKind === 'cash_advance'
                    ? selectedCard.bankName
                    : merchant.trim() || finalPlatform,
              totalAmount: numericAmount,
              monthlyAmortization: finalMonthly,
              startDate: dateISO.slice(0, 10) || getTodayISO(),
              firstPaymentDate: firstPaymentDate || dateISO.slice(0, 10) || getTodayISO(),
              totalTerms: parsedTerms,
              paidTerms: 0,
              isBorrowed: isForSomeoneElse,
              borrowerName: isForSomeoneElse ? borrowerName.trim() : '',
              borrowerPaidCurrentMonth: false,
              cutoffOverride: 'card_default',
              installmentKind,
              limitScope: resolvedLimitScope,
              depositAccountId:
                installmentKind === 'cash_advance' && addCashAdvanceDeposit
                  ? depositAccountId
                  : '',
              isSample: false,
            },
            undefined,
            installmentKind === 'cash_advance' && addCashAdvanceDeposit && depositAccountId
              ? {
                  addCashAdvanceDeposit: true,
                  depositAmount: numericAmount,
                  depositAccountId,
                }
              : undefined
          );
        } else if (resolvedShopAccount) {
          await saveInstallment({
            cardId: resolvedShopAccount.id,
            billingSourceType: 'shop',
            itemName: instItem,
            merchant: resolvedShopAccount.platformName,
            totalAmount: numericAmount,
            monthlyAmortization: finalMonthly,
            startDate: dateISO.slice(0, 10) || getTodayISO(),
            firstPaymentDate: firstPaymentDate || dateISO.slice(0, 10) || getTodayISO(),
            totalTerms: parsedTerms,
            paidTerms: 0,
            isBorrowed: isForSomeoneElse,
            borrowerName: isForSomeoneElse ? borrowerName.trim() : '',
            borrowerPaidCurrentMonth: false,
            cutoffOverride: 'card_default',
            installmentKind: 'purchase',
            depositAccountId: '',
            isSample: false,
          });
        } else {
          setError('Select a Credit Card or Shop PayLater billing source for this installment.');
          setSaving(false);
          return;
        }
      } else {
        const txType: TransactionType = isCardSource ? 'card_charge' : 'expense';
        await addTransaction(
          {
            type: txType,
            amount: numericAmount,
            category,
            merchant: cleanMerchant,
            platform: finalPlatform,
            paymentMethod,
            sourceId: resolvedSourceId,
            sourceLabel,
            ...(selectedCard?.hasMadnessLimit ? { limitScope: resolvedLimitScope } : {}),
            dateISO,
            notes,
            isForSomeoneElse,
            borrowerName: isForSomeoneElse ? borrowerName : '',
            borrowerSettled: false,
            cutoffCycle: effectiveCutoffCycle,
            isBilled: false,
            isSample: false,
          },
          { alsoCreatePautang: !isCardSource && alsoCreatePautang }
        );
      }

      setAmount('');
      setMerchant('');
      setNotes('');
      setSplitBill(null);
      setIsForSomeoneElse(false);
      setBorrowerName('');
      setIsInstallment(false);
      setLimitScope('regular');
      setCustomMonthlyAmort('');
      setDateISO(getNowDateTimeLocal());
      setFirstPaymentDate(getTodayISO());
      setSavedBanner(`Saved ${cleanMerchant} (${formatPHP(numericAmount)})`);
      setTimeout(() => setSavedBanner(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const activePautangCount = useMemo(
    () => pautang.filter((p) => p.status !== 'paid').length,
    [pautang]
  );
  const activeBorrowedCount = useMemo(
    () => borrowedDebts.filter((d) => d.status !== 'paid').length,
    [borrowedDebts]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Unified Expenses Hub Header & Sub-Tab Switcher */}
      <section className="rounded-3xl glass-surface p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--capy-accent-soft)] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4 text-[var(--capy-accent)]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">Expenses</h1>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Spend &amp; online orders, recurring bills, pautang collectibles, and borrowed money
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-num text-[var(--capy-text-muted)] shrink-0">
            This Month Spend:{' '}
            <strong className="text-[var(--capy-text)]">{formatPHP(monthlySpendTotal)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap p-1 rounded-2xl bg-[var(--capy-surface-muted)] gap-1">
            {(
              [
                { id: 'spend', label: 'Spend & Orders' },
                { id: 'bills', label: `Recurring Bills · ${recurringBills.length}` },
                { id: 'pautang', label: `Pautang (Lent) · ${activePautangCount}` },
                { id: 'borrowed', label: `Borrowed (Utang) · ${activeBorrowedCount}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSubTabChange(tab.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  currentSubTab === tab.id
                    ? 'bg-[var(--capy-accent)] text-white shadow-sm'
                    : 'text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {currentSubTab === 'spend' && (
            <button
              type="button"
              onClick={() => setShowEntryForm((v) => !v)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                showEntryForm
                  ? 'border border-[var(--capy-border)] bg-[var(--capy-bg)] text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                  : 'bg-[var(--capy-accent)] text-white hover:opacity-90 shadow-xs'
              }`}
            >
              {showEntryForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showEntryForm ? 'Close Form' : 'Log Spend / Order'}</span>
            </button>
          )}
        </div>
      </section>

      {currentSubTab !== 'spend' ? (
        <BillsAndPautangView controlledTab={currentSubTab} />
      ) : (
        <>
      {/* Collapsible Expense / Online Order Entry Form */}
      {showEntryForm && (
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">Log Spend or Online Order</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Record expenses, split bills, installments, and online orders directly into your wallets &amp; cards
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start shrink-0">
            <button
              type="button"
              onClick={() => handleEntryKindSwitch('expense')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                entryKind === 'expense'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              Expense / Bill
            </button>
            <button
              type="button"
              onClick={() => handleEntryKindSwitch('online')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                entryKind === 'online'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              Online Order
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount + Split Bill Button */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5 rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--capy-text-muted)]">
                  {isInstallment ? 'Principal / Plan Amount (PHP)' : 'Amount (PHP)'}
                </label>
                {!isInstallment && (
                  <button
                    type="button"
                    onClick={() => setShowSplitModal(true)}
                    className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      splitBill
                        ? 'border-[var(--capy-accent)] bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]'
                        : 'border-[var(--capy-border)] bg-[var(--capy-surface)] hover:bg-[var(--capy-surface-muted)]'
                    }`}
                  >
                    <Split className="w-3.5 h-3.5" />
                    <span>{splitBill ? `Split (${splitBill.splitCount} ways)` : 'Split Bill'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-2xl font-bold text-[var(--capy-accent)] shrink-0">₱</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-w-0 bg-transparent text-2xl sm:text-3xl font-bold font-mono-num focus:outline-none"
                />
              </div>
              {splitBill && (
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                  <span className="text-[var(--capy-text-muted)] font-mono-num break-words">
                    My Share: <strong className="text-[var(--capy-text)]">{formatPHP(splitBill.myShare)}</strong> · To Collect:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {formatPHP(splitBill.othersShare)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSplitModal(true)}
                    className="font-semibold text-[var(--capy-accent)] hover:underline shrink-0"
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  {isInstallment && installmentKind === 'cash_advance'
                    ? 'Cash Advance Label'
                    : 'Item / Merchant / Bill'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.merchant}
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder={
                    entryKind === 'online'
                      ? 'e.g. Skincare / Charger'
                      : 'e.g. Restaurant / Meralco / Groceries'
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                />
              </div>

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
                  {!isInstallment && (
                    <>
                      <option value="ewallet">E-Wallet (GCash / Maya)</option>
                      <option value="cash">Cash on Hand</option>
                      <option value="bank">Bank Account</option>
                    </>
                  )}
                  <option value="credit_card">Credit Card</option>
                  <option value="spaylater">SPayLater</option>
                  <option value="lazpaylater">LazPayLater</option>
                  <option value="shop_paylater">Shop PayLater (TikTok / Other)</option>
                  {!isInstallment && <option value="cod">Cash on Delivery (COD)</option>}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  <CardIcon className="w-3.5 h-3.5" />
                  <span>{isCardSource ? 'Credit Card / Shop BNPL' : 'Wallet / Bank Account'}</span>
                </label>
                <select
                  value={effectiveSourceId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSourceId(val);
                    const nextCard = creditCards.find((c) => c.id === val);
                    if (!nextCard?.hasMadnessLimit) setLimitScope('regular');
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                >
                  {isBnplDirectCapable && (
                    <option value="bnpl-direct">
                      {matchedDirectShop
                        ? `${matchedDirectShop.platformName} · ${matchedDirectShop.billingLabel} (${matchedDirectShop.cutoffAssignment})`
                        : `${directShopPlatform} PayLater (Auto SOA)`}
                    </option>
                  )}
                  {resolvedSourceList.length === 0 && !isBnplDirectCapable ? (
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
          </div>

          {selectedCardForScope?.hasMadnessLimit && (selectedCardForScope.madnessLimit ?? 0) > 0 && (
            <div>
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Credit Limit Bucket ({selectedCardForScope.bankName})
              </label>
              <select
                value={limitScope}
                onChange={(e) => setLimitScope(e.target.value as LimitScope)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                <option value="regular">Regular Credit Limit</option>
                <option value="madness">Madness Limit (Bonus Limit)</option>
              </select>
            </div>
          )}

          {/* Platform / Store Dropdown (Online Order Only) */}
          {entryKind === 'online' && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Platform / Store</span>
              </label>
              <select
                value={platform === 'In-Store' ? onlineShopNames[0] || 'TikTok Shop' : platform}
                onChange={(e) => handleSelectPlatform(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                {onlineShopNames.map((plat) => (
                  <option key={plat} value={plat}>
                    {plat}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date & Notes */}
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
                Notes (optional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.notes}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Order details or remarks"
                className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm"
              />
            </div>
          </div>

          {/* Installment & Shared Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                  <CalendarRange className="w-4 h-4 text-[var(--capy-accent)]" />
                  <span>Installment / Cash Advance (up to 60 mos)</span>
                </span>
                <input
                  type="checkbox"
                  checked={isInstallment}
                  onChange={(e) => handleToggleInstallment(e.target.checked)}
                  className="w-5 h-5 accent-[var(--capy-accent)] rounded"
                />
              </label>

              {isInstallment && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--capy-border)]">
                  {paymentMethod === 'credit_card' && entryKind === 'expense' && (
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                      <button
                        type="button"
                        onClick={() => setInstallmentKind('purchase')}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                          installmentKind === 'purchase'
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        Purchase
                      </button>
                      <button
                        type="button"
                        onClick={() => setInstallmentKind('cash_advance')}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                          installmentKind === 'cash_advance'
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        Cash Advance
                      </button>
                    </div>
                  )}

                  {isBnplDirectCapable && effectiveSourceId === 'bnpl-direct' ? (
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--capy-text-muted)] mb-1">
                        Shop BNPL Terms (months)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {shopBnplTerms.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setTotalTerms(String(term));
                              setCustomMonthlyAmort('');
                            }}
                            className={`min-h-[32px] px-2.5 rounded-xl text-xs font-mono-num font-semibold border transition-colors whitespace-nowrap ${
                              parsedTerms === term
                                ? 'bg-[var(--capy-accent)] text-white border-[var(--capy-accent)]'
                                : 'border-[var(--capy-border)] bg-[var(--capy-surface)] hover:bg-[var(--capy-surface-muted)]'
                            }`}
                          >
                            {term} {term === 1 ? 'mo' : 'mos'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                        Installment Term Preset
                      </label>
                      <select
                        value={
                          INSTALLMENT_TERM_PRESETS.includes(
                            parsedTerms as (typeof INSTALLMENT_TERM_PRESETS)[number]
                          )
                            ? String(parsedTerms)
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) {
                            setTotalTerms(e.target.value);
                            setCustomMonthlyAmort('');
                          }
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-mono-num"
                      >
                        <option value="">Custom months ({parsedTerms} mos)</option>
                        {INSTALLMENT_TERM_PRESETS.map((term) => (
                          <option key={term} value={term}>
                            {term} months
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                        Months (1–60)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={totalTerms}
                        onChange={(e) => {
                          setTotalTerms(e.target.value);
                          setCustomMonthlyAmort('');
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-[11px] text-[var(--capy-text-muted)]">
                          Monthly (₱/mo)
                        </label>
                        {customMonthlyAmort !== '' && (
                          <button
                            type="button"
                            onClick={() => setCustomMonthlyAmort('')}
                            className="text-[10px] font-semibold text-[var(--capy-accent)] hover:underline"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={
                          customMonthlyAmort !== ''
                            ? customMonthlyAmort
                            : computedMonthly > 0
                              ? (Math.round(computedMonthly * 100) / 100).toString()
                              : ''
                        }
                        onChange={(e) => setCustomMonthlyAmort(e.target.value)}
                        placeholder="Auto"
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--capy-text-muted)] mb-1">
                        First Payment Date
                      </label>
                      <input
                        type="date"
                        value={firstPaymentDate}
                        onChange={(e) => setFirstPaymentDate(e.target.value)}
                        className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs font-mono-num"
                      />
                    </div>
                  </div>

                  {parsedAmount > 0 && (
                    <p className="text-[11px] text-[var(--capy-text-muted)] font-mono-num">
                      Plan: {parsedTerms} mos @{' '}
                      <strong className="text-[var(--capy-text)]">
                        {formatPHP(effectiveMonthlyAmort)}/mo
                      </strong>{' '}
                      · starts {firstPaymentDate || getTodayISO()}
                    </p>
                  )}

                  {installmentKind === 'cash_advance' && paymentMethod === 'credit_card' && (
                    <div className="space-y-1.5 pt-1">
                      <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                        <span>Deposit cash proceeds to wallet/bank?</span>
                        <input
                          type="checkbox"
                          checked={addCashAdvanceDeposit}
                          onChange={(e) => setAddCashAdvanceDeposit(e.target.checked)}
                          className="w-4 h-4 accent-[var(--capy-accent)]"
                        />
                      </label>
                      {addCashAdvanceDeposit && (
                        <select
                          value={depositAccountId}
                          onChange={(e) => setDepositAccountId(e.target.value)}
                          className="w-full min-h-[36px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs"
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
                </div>
              )}
            </div>

            {!splitBill && (
              <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                    <Users className="w-4 h-4 text-[var(--capy-accent)]" />
                    <span>Charged / Paid for Someone Else?</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isForSomeoneElse}
                    onChange={(e) => setIsForSomeoneElse(e.target.checked)}
                    className="w-5 h-5 accent-[var(--capy-accent)] rounded"
                  />
                </label>

                {isForSomeoneElse && (
                  <div className="space-y-2 pt-2 border-t border-[var(--capy-border)]">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.borrowerName}
                      value={borrowerName}
                      onChange={(e) => setBorrowerName(e.target.value)}
                      placeholder="Who will pay you back? (e.g. Kuya Marco)"
                      className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
                    />
                    {!isCardSource && !isInstallment && (
                      <label className="flex items-center gap-2 text-xs text-[var(--capy-text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={alsoCreatePautang}
                          onChange={(e) => setAlsoCreatePautang(e.target.checked)}
                          className="w-4 h-4 accent-[var(--capy-accent)]"
                        />
                        <span>Also add to Pautang receivable tracker</span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2">
              {error}
            </p>
          )}

          {savedBanner && (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedBanner}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>
                {saving
                  ? 'Saving...'
                  : splitBill
                    ? 'Save Split Expense'
                    : isInstallment
                      ? 'Save Installment Plan'
                      : entryKind === 'online'
                        ? 'Save Online Order'
                        : 'Save Expense / Bill'}
              </span>
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Clickable Online Shops & SOA Billing Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight">Online Shops &amp; PayLater SOA</h2>
            <p className="text-xs text-[var(--capy-text-muted)]">
              Tap any shop to view, edit, or delete orders, and configure SOA, due date &amp; BNPL terms
            </p>
          </div>
          <span className="text-xs font-mono-num text-[var(--capy-text-muted)] shrink-0">
            This Month Spend: <strong className="text-[var(--capy-text)]">{formatPHP(monthlySpendTotal)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {onlineShopNames.map((plat) => {
            const st = platformStats.get(plat) || { count: 0, total: 0, activeInstCount: 0 };
            const shopSum = shopSummaryByPlatform.get(plat.trim().toLowerCase());
            const hasSoa = Boolean(shopSum?.shop.hasSoaDue);
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setActiveShopModal(plat)}
                className={`text-left rounded-2xl p-4 transition-all space-y-2 min-w-0 overflow-hidden ${
                  platformFilter === plat
                    ? 'border border-[var(--capy-accent)] bg-[var(--capy-accent-soft)]'
                    : 'glass-surface hover:border-[var(--capy-accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                      style={{
                        backgroundColor: shopSum?.shop.accentColor || '#15803D',
                      }}
                    >
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold truncate">{plat}</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="text-base sm:text-lg font-bold font-mono-num break-words">{formatPHP(st.total)}</p>
                  <p className="text-[11px] text-[var(--capy-text-muted)]">
                    {st.count} {st.count === 1 ? 'order' : 'orders'}
                    {st.activeInstCount > 0 ? ` · ${st.activeInstCount} plan` : ''}
                  </p>
                </div>

                {hasSoa && shopSum ? (
                  <div className="pt-2 border-t border-[var(--capy-border)] space-y-0.5 text-[11px] min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 min-w-0">
                      <span className="font-semibold text-[var(--capy-accent)] truncate">
                        {shopSum.shop.billingLabel}
                      </span>
                      <span className="font-mono-num font-bold break-words">
                        {formatPHP(shopSum.monthlyDueRemaining)} due
                      </span>
                    </div>
                    <p className="text-[var(--capy-text-muted)] font-mono-num truncate">
                      SOA {formatOrdinalDay(shopSum.shop.soaDay)} · Due {formatOrdinalDay(shopSum.shop.dueDay)} ·{' '}
                      {shopSum.shop.cutoffAssignment}
                    </p>
                    {shopSum.shop.installmentEnabled && (
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono-num truncate">
                        BNPL: {(shopSum.shop.allowedInstallmentTerms || BNPL_TERM_PRESETS).join('/')}m
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[var(--capy-border)] flex items-center justify-between gap-1 text-[11px] text-[var(--capy-text-muted)] min-w-0">
                    <span className="inline-flex items-center gap-1 truncate">
                      <CalendarClock className="w-3 h-3 shrink-0" />
                      <span className="truncate">Tap for history &amp; SOA</span>
                    </span>
                    {shopSum?.shop.installmentEnabled && (
                      <span className="text-[10px] font-mono-num text-emerald-700 dark:text-emerald-400 shrink-0">
                        BNPL
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Expense & Online Order History (Grouped by Day) */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Expenses List</h2>
            <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
              {filteredHistory.length} entries · Total {formatPHP(filteredTotal)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Entries' },
                  { id: 'expense', label: 'Expenses & Bills' },
                  { id: 'online', label: 'Online Orders' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryTypeFilter(tab.id)}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                    historyTypeFilter === tab.id
                      ? 'bg-[#F97316] text-white shadow-sm shadow-orange-500/25'
                      : 'border border-[var(--capy-border)] bg-[var(--capy-bg)] text-[var(--capy-text-muted)] hover:text-[var(--capy-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold text-[#F97316] hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>Full Ledger &rsaquo;</span>
            </button>
          </div>
        </div>

        {/* Search, Platform Filter, Month & Custom Shop Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--capy-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, store, notes, person..."
              className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs"
            >
              <option value="ALL">All Platforms</option>
              {allPlatforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs font-mono-num"
            >
              <option value="ALL">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={() => setShowCustomShopForm((v) => !v)}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
              <span>{showCustomShopForm ? 'Hide' : 'Add Shop'}</span>
            </button>
          </div>
        </div>

        {showCustomShopForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPlatformName.trim()) return;
              await addCustomPlatform(newPlatformName);
              setNewPlatformName('');
              setShowCustomShopForm(false);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3"
          >
            <input
              type="text"
              maxLength={FIELD_LIMITS.platform}
              value={newPlatformName}
              onChange={(e) => setNewPlatformName(e.target.value)}
              placeholder="Custom shop name (e.g. Shein, Zalora)"
              className="flex-1 min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-xs"
            />
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl bg-[var(--capy-accent)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              Save Custom Shop
            </button>
          </form>
        )}

        {(workspace.customPlatforms || []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--capy-text-muted)]">
            <span>Custom shops:</span>
            {(workspace.customPlatforms || []).map((cp) => (
              <button
                key={cp}
                type="button"
                onClick={() => removeCustomPlatform(cp)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--capy-border)] hover:text-rose-600"
              >
                <span>{cp}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}

        {/* Grouped-by-Day History Cards */}
        {groupedByDay.length === 0 ? (
          <p className="text-sm text-[var(--capy-text-muted)] py-8 text-center border border-dashed border-[var(--capy-border)] rounded-2xl">
            No expenses or online orders match this filter yet.
          </p>
        ) : (
          <div className="space-y-4">
            {groupedByDay.map((group) => (
              <div
                key={group.dayKey}
                className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)]/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1">
                  <h3 className="text-sm font-bold tracking-tight">{group.label}</h3>
                  <span className="text-xs font-semibold font-mono-num text-[#F97316]">
                    {formatPHP(group.dayTotal)}
                  </span>
                </div>

                <div className="divide-y divide-[var(--capy-border)]">
                  {group.items.map((tx) => {
                    const timeStr = tx.dateISO.includes('T')
                      ? tx.dateISO.split('T')[1]?.slice(0, 5)
                      : '';
                    return (
                      <div
                        key={tx.id}
                        className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <CategoryIconTile tx={tx} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate">{tx.merchant}</p>
                            <p className="text-xs text-[var(--capy-text-muted)] truncate">
                              {timeStr ? `${timeStr} · ` : ''}
                              {tx.platform !== 'In-Store' ? `${tx.platform} · ` : ''}
                              {tx.category} · {tx.sourceLabel}
                              {tx.isForSomeoneElse ? ` · For ${tx.borrowerName}` : ''}
                            </p>
                            {tx.notes && (
                              <p className="text-[11px] text-[var(--capy-text-muted)] break-words mt-0.5">
                                {tx.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0 pl-13 sm:pl-0">
                          {tx.isForSomeoneElse && tx.type === 'card_charge' && (
                            <button
                              type="button"
                              onClick={() => toggleTransactionBorrowerSettled(tx.id)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap ${
                                tx.borrowerSettled
                                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                  : 'border-[var(--capy-border)] text-[var(--capy-text-muted)]'
                              }`}
                            >
                              {tx.borrowerSettled ? 'Settled' : 'Collect'}
                            </button>
                          )}
                          <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                            <span className="text-sm font-bold font-mono-num">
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
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
        </>
      )}

      <SplitBillModal
        open={showSplitModal}
        totalAmount={parsedAmount}
        initialSplit={splitBill}
        onClose={() => setShowSplitModal(false)}
        onApply={(summary) => {
          setSplitBill(summary);
          setAmount(String(summary.totalAmount));
          setIsForSomeoneElse(false);
          setShowSplitModal(false);
        }}
        onClear={() => {
          setSplitBill(null);
          setShowSplitModal(false);
        }}
      />

      <TransactionHistoryModal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
      />

      {activeShopModal && (
        <ShopBillingModal
          open={Boolean(activeShopModal)}
          platformName={activeShopModal}
          summary={shopSummaryByPlatform.get(activeShopModal.trim().toLowerCase())}
          orderStats={platformStats.get(activeShopModal) || { count: 0, total: 0 }}
          isCustomPlatform={(workspace.customPlatforms || []).includes(activeShopModal)}
          onClose={() => setActiveShopModal(null)}
          onPrefillOrder={(plat, asInstallment) => {
            setShowEntryForm(true);
            setEntryKind('online');
            setCategory('Online Shopping');
            setPlatform(plat);
            const nextMethod: PaymentMethod =
              plat === 'Shopee'
                ? 'spaylater'
                : plat === 'Lazada'
                  ? 'lazpaylater'
                  : asInstallment
                    ? 'shop_paylater'
                    : paymentMethod;
            if (asInstallment) {
              setPaymentMethod(nextMethod);
              setSourceId('bnpl-direct');
              setIsInstallment(true);
              setSplitBill(null);
            } else {
              const matchedShop = shopSummaryByPlatform.get(plat.trim().toLowerCase())?.shop;
              if (matchedShop?.hasSoaDue) {
                setPaymentMethod(
                  plat === 'Shopee' ? 'spaylater' : plat === 'Lazada' ? 'lazpaylater' : 'shop_paylater'
                );
                setSourceId('bnpl-direct');
              }
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onFilterHistory={(plat) => {
            setHistoryTypeFilter('online');
            setPlatformFilter(plat);
          }}
        />
      )}
    </div>
  );
};
