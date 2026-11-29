import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CalendarRange,
  CreditCard as CardIcon,
  Receipt,
  ShoppingBag,
  Split,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { SplitBillModal } from './SplitBillModal';
import { useFinance } from '../context/FinanceContext';
import { formatPHP, getNowDateTimeLocal, getTodayISO, inferUpcomingCutoff } from '../lib/financeMath';
import {
  BNPL_TERM_PRESETS,
  DEFAULT_SHOPPING_PLATFORMS,
  DEPOSIT_SOURCES,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  INSTALLMENT_TERM_PRESETS,
  type AccountType,
  type CutoffCycle,
  type InstallmentKind,
  type LimitScope,
  type PaymentMethod,
  type SplitBillSummary,
  type TransactionType,
} from '../types/finance';

export type QuickAddEntryMode = 'chooser' | 'expense' | 'online' | 'deposit';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: QuickAddEntryMode;
  initialCardId?: string;
  initialPaymentMethod?: PaymentMethod;
  initialAccountId?: string;
  initialDestType?: AccountType;
  onChooseWithdraw?: () => void;
  onChooseTransfer?: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  open,
  onClose,
  initialMode = 'chooser',
  initialCardId,
  initialPaymentMethod,
  initialAccountId,
  initialDestType,
  onChooseWithdraw,
  onChooseTransfer,
}) => {
  const {
    accounts,
    creditCards,
    shopAccounts,
    workspace,
    addTransaction,
    recordSplitExpense,
    saveInstallment,
    ensureShopBillingAccount,
    depositMoney,
  } = useFinance();

  const allPlatforms = useMemo(
    () => [...DEFAULT_SHOPPING_PLATFORMS, ...(workspace.customPlatforms || [])],
    [workspace.customPlatforms]
  );

  const onlinePlatforms = useMemo(
    () => allPlatforms.filter((p) => p !== 'In-Store'),
    [allPlatforms]
  );

  const preselectedAcc = initialAccountId
    ? accounts.find((a) => a.id === initialAccountId)
    : undefined;

  const defaultDestType: AccountType =
    initialDestType ||
    (preselectedAcc
      ? preselectedAcc.type
      : accounts.some((a) => a.type === 'ewallet')
        ? 'ewallet'
        : accounts.some((a) => a.type === 'bank')
          ? 'bank'
          : 'cash');

  const defaultPaymentMethod: PaymentMethod =
    initialPaymentMethod ||
    (initialCardId ? 'credit_card' : 'ewallet');

  const [entryMode, setEntryMode] = useState<QuickAddEntryMode>(initialMode);
  const [cameFromChooser, setCameFromChooser] = useState(initialMode === 'chooser');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(
    initialMode === 'online' ? 'Online Shopping' : 'Food & Dining'
  );
  const [merchant, setMerchant] = useState('');
  const [platform, setPlatform] = useState<string>(
    initialMode === 'online' ? 'TikTok Shop' : 'In-Store'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const [sourceId, setSourceId] = useState<string>(
    () => initialCardId || (defaultPaymentMethod === 'credit_card' ? creditCards[0]?.id : accounts[0]?.id) || ''
  );
  const [limitScope, setLimitScope] = useState<LimitScope>('regular');
  const [dateISO, setDateISO] = useState<string>(() => getNowDateTimeLocal());
  const [notes, setNotes] = useState('');
  const [isForSomeoneElse, setIsForSomeoneElse] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [alsoCreatePautang, setAlsoCreatePautang] = useState(true);

  // Deposit (Add Money) state
  const [depositPreset, setDepositPreset] = useState<string>('Salary');
  const [customDepositSource, setCustomDepositSource] = useState<string>('');
  const [destType, setDestType] = useState<AccountType>(defaultDestType);
  const [destAccountId, setDestAccountId] = useState<string>(
    () => preselectedAcc?.id || accounts.find((a) => a.type === defaultDestType)?.id || ''
  );

  // Split Bill state
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitBill, setSplitBill] = useState<SplitBillSummary | null>(null);

  // Installment / Cash Advance inputs in Quick Entry & Online Order
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentKind, setInstallmentKind] = useState<InstallmentKind>('purchase');
  const [totalTerms, setTotalTerms] = useState<string>('12');
  const [firstPaymentDate, setFirstPaymentDate] = useState<string>(() => getTodayISO());
  const [customMonthlyAmort, setCustomMonthlyAmort] = useState<string>('');
  const [addCashAdvanceDeposit, setAddCashAdvanceDeposit] = useState(true);
  const [depositAccountId, setDepositAccountId] = useState<string>(() => accounts[0]?.id || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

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

  const directShopPlatform =
    paymentMethod === 'spaylater'
      ? platform !== 'In-Store'
        ? platform
        : 'Shopee'
      : paymentMethod === 'lazpaylater'
        ? platform !== 'In-Store'
          ? platform
          : 'Lazada'
        : platform !== 'In-Store'
          ? platform
          : shopAccounts[0]?.platformName || 'TikTok Shop';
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

  const destTypeAccounts = accounts.filter((a) => a.type === destType);
  const effectiveDestAccountId =
    destTypeAccounts.find((a) => a.id === destAccountId)?.id || destTypeAccounts[0]?.id || '';
  const cashGrandTotal = accounts
    .filter((a) => a.type === 'cash')
    .reduce((s, a) => s + a.balance, 0);

  const parsedAmount = parseFloat(amount) || 0;
  const parsedTerms = Math.min(60, Math.max(1, parseInt(totalTerms, 10) || 1));
  const computedMonthly = parsedAmount > 0 ? parsedAmount / parsedTerms : 0;
  const effectiveMonthlyAmort =
    customMonthlyAmort.trim() !== '' && Number.isFinite(parseFloat(customMonthlyAmort))
      ? parseFloat(customMonthlyAmort)
      : Math.round(computedMonthly * 100) / 100;

  const preselectedCard = initialCardId
    ? creditCards.find((c) => c.id === initialCardId)
    : undefined;

  const handleModeSwitch = (nextMode: 'expense' | 'online' | 'deposit') => {
    setError(null);
    setEntryMode(nextMode);
    if (nextMode === 'online') {
      setCategory('Online Shopping');
      setPlatform((prev) => (prev === 'In-Store' ? onlinePlatforms[0] || 'TikTok Shop' : prev));
      setInstallmentKind('purchase');
    } else if (nextMode === 'deposit') {
      setIsForSomeoneElse(false);
      setIsInstallment(false);
      setSplitBill(null);
    } else {
      setCategory((prev) => (prev === 'Online Shopping' ? 'Food & Dining' : prev));
      setPlatform('In-Store');
    }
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
        if (entryMode === 'online') {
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

    if (entryMode === 'deposit') {
      if ((destType === 'ewallet' || destType === 'bank') && !effectiveDestAccountId) {
        setError(`Add a ${destType === 'ewallet' ? 'E-Wallet' : 'Bank'} account in Wallets & Cards first.`);
        return;
      }
      const effectiveSourceText =
        depositPreset === 'Other' ? customDepositSource.trim() || 'Other' : depositPreset;
      setError(null);
      setSaving(true);
      try {
        await depositMoney({
          destinationType: destType,
          toAccountId: effectiveDestAccountId || undefined,
          amount: numericAmount,
          sourceOfMoney: effectiveSourceText,
          notes,
          dateISO,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save deposit.');
      } finally {
        setSaving(false);
      }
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
      setError('Please add or select a Credit Card to track a card installment.');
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

      const finalPlatform = entryMode === 'online' ? platform : 'In-Store';
      const resolvedLimitScope: LimitScope =
        paymentMethod === 'credit_card' && selectedCard?.hasMadnessLimit ? limitScope : 'regular';

      if (splitBill && !isInstallment) {
        await recordSplitExpense({
          baseData: {
            type: isCardSource ? 'card_charge' : 'expense',
            amount: numericAmount,
            category,
            merchant:
              merchant.trim() || (entryMode === 'online' ? `${finalPlatform} Order` : 'Expense'),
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
        const cleanMerchant =
          merchant.trim() ||
          (installmentKind === 'cash_advance'
            ? 'Credit Cash Advance'
            : entryMode === 'online'
              ? `${finalPlatform} Order`
              : 'Installment Purchase');

        if (selectedCard) {
          await saveInstallment(
            {
              cardId: selectedCard.id,
              billingSourceType: 'card',
              itemName: cleanMerchant,
              merchant:
                entryMode === 'online' && finalPlatform !== 'In-Store'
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
            itemName: cleanMerchant,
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
            merchant: merchant.trim() || (entryMode === 'online' ? `${finalPlatform} Order` : 'Expense'),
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

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)]">

        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-[var(--capy-border)]">
          <div className="flex items-center gap-2 min-w-0">
            {cameFromChooser && entryMode !== 'chooser' && (
              <button
                type="button"
                onClick={() => setEntryMode('chooser')}
                aria-label="Back to quick entry options"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-[var(--capy-surface-muted)] text-[var(--capy-text-muted)]"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight truncate">
                {entryMode === 'chooser'
                  ? 'Quick Entry'
                  : entryMode === 'deposit'
                    ? 'Add Money / Deposit'
                    : preselectedCard
                      ? `Charge to ${preselectedCard.bankName} ${preselectedCard.cardName}`
                      : 'Log Expense / Online Order'}
              </h2>
              <p className="text-xs text-[var(--capy-text-muted)] truncate">
                {entryMode === 'chooser'
                  ? 'Choose what you want to record'
                  : entryMode === 'deposit'
                    ? 'Add incoming funds directly to an E-Wallet, Bank, or Cash'
                    : 'Auto-updates your balances, card due & cutoff totals'}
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

        {entryMode === 'chooser' ? (
          <div className="p-5 sm:p-6 space-y-3">
            <button
              type="button"
              onClick={() => {
                setCameFromChooser(true);
                handleModeSwitch('expense');
              }}
              className="w-full rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:border-[var(--capy-accent)] hover:bg-[var(--capy-accent-soft)]/50 p-4 flex items-center gap-3.5 text-left transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-[var(--capy-accent)] text-white flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Expense / Bill & Online Order</p>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Spend, split bills, card charges, installments, TikTok/Shopee orders
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onChooseWithdraw) {
                  onChooseWithdraw();
                } else {
                  onClose();
                }
              }}
              className="w-full rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:border-[var(--capy-accent)] hover:bg-[var(--capy-accent-soft)]/50 p-4 flex items-center gap-3.5 text-left transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] flex items-center justify-center shrink-0">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Withdraw</p>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Transfer funds from an E-Wallet or Bank into Cash on Hand
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onChooseTransfer) {
                  onChooseTransfer();
                } else {
                  onClose();
                }
              }}
              className="w-full rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:border-sky-500 hover:bg-sky-50/60 dark:hover:bg-sky-950/30 p-4 flex items-center gap-3.5 text-left transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Transfer Funds</p>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Move money between Bank, E-Wallet, Cash, or external accounts with optional fee
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCameFromChooser(true);
                handleModeSwitch('deposit');
              }}
              className="w-full rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] hover:border-emerald-500 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 p-4 flex items-center gap-3.5 text-left transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Add Money / Deposit</p>
                <p className="text-xs text-[var(--capy-text-muted)]">
                  Log salary, allowance, or top-ups into E-Wallet, Bank, or Cash
                </p>
              </div>
            </button>
          </div>
        ) : entryMode === 'deposit' ? (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            {/* Amount */}
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4">
              <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                Deposit Amount (PHP)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">₱</span>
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

            {/* Source of Money Dropdown */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--capy-text-muted)]">
                Source of Money
              </label>
              <select
                value={depositPreset}
                onChange={(e) => setDepositPreset(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                {DEPOSIT_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
              {depositPreset === 'Other' && (
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.merchant}
                  value={customDepositSource}
                  onChange={(e) => setCustomDepositSource(e.target.value)}
                  placeholder="Enter custom source (e.g. Side Project, Bonus)"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                />
              )}
            </div>

            {/* Where it will go Dropdown */}
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-[var(--capy-text-muted)]">
                Where Will It Go?
              </label>
              <select
                value={destType}
                onChange={(e) => {
                  const nextType = e.target.value as AccountType;
                  setDestType(nextType);
                  const firstMatch = accounts.find((a) => a.type === nextType);
                  setDestAccountId(firstMatch?.id || '');
                }}
                className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
              >
                <option value="ewallet">E-Wallet</option>
                <option value="bank">Bank Account</option>
                <option value="cash">Cash on Hand</option>
              </select>

              {destType === 'cash' ? (
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <span className="text-[var(--capy-text-muted)] min-w-0">
                    Adding to <strong className="text-[var(--capy-text)]">Cash on Hand</strong>
                  </span>
                  <span className="font-mono-num font-bold shrink-0">{formatPHP(cashGrandTotal)}</span>
                </div>
              ) : destTypeAccounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 py-2.5 text-xs text-[var(--capy-text-muted)]">
                  No {destType === 'ewallet' ? 'E-Wallet' : 'Bank'} account added yet. Add one in Wallets & Cards first.
                </div>
              ) : (
                <select
                  value={effectiveDestAccountId}
                  onChange={(e) => setDestAccountId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                >
                  {destTypeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatPHP(acc.balance)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm font-mono-num"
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
                  placeholder="Reference or remarks"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm"
                />
              </div>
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
                className="flex-[2] min-h-[46px] rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
              >
                {saving ? 'Depositing...' : 'Save Deposit'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            {/* Merged Expense/Bill & Online Order Toggle */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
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
            </div>

            {/* Big Peso Amount Input + Split Bill Button */}
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[var(--capy-text-muted)]">
                  {isInstallment ? 'Total Principal / Plan Amount (PHP)' : 'Amount (PHP)'}
                </label>
                {!isInstallment && (
                  <button
                    type="button"
                    onClick={() => setShowSplitModal(true)}
                    className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors ${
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

              {splitBill && (
                <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                  <span className="text-[var(--capy-text-muted)] font-mono-num min-w-0 break-words">
                    My Share: <strong className="text-[var(--capy-text)]">{formatPHP(splitBill.myShare)}</strong> · To Collect:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">{formatPHP(splitBill.othersShare)}</strong>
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

            {/* Merchant & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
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
                    installmentKind === 'cash_advance'
                      ? 'e.g. BPI Credit-to-Cash'
                      : entryMode === 'online'
                        ? 'e.g. Skincare / Charger'
                        : 'e.g. Restaurant / Meralco'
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
            </div>

            {/* Platform / Store Dropdown (Online Order Only) */}
            {entryMode === 'online' && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Platform / Store</span>
                </label>
                <select
                  value={platform === 'In-Store' ? onlinePlatforms[0] || 'TikTok Shop' : platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                >
                  {onlinePlatforms.map((plat) => (
                    <option key={plat} value={plat}>
                      {plat}
                    </option>
                  ))}
                </select>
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

            {selectedCardForScope?.hasMadnessLimit && (selectedCardForScope.madnessLimit ?? 0) > 0 && (
              <div>
                <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
                  Credit Limit Bucket ({selectedCardForScope.bankName})
                </label>
                <select
                  value={limitScope}
                  onChange={(e) => setLimitScope(e.target.value as LimitScope)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--capy-accent)]"
                >
                  <option value="regular">Regular Credit Limit</option>
                  <option value="madness">Madness Limit (Bonus Limit)</option>
                </select>
              </div>
            )}

            {/* Installment Input Section */}
            <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <CalendarRange className="w-4 h-4 text-[var(--capy-accent)]" />
                  <span>
                    {entryMode === 'online'
                      ? 'Pay via Installment? (up to 60 mos)'
                      : 'Installment / Cash Advance? (up to 60 mos)'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={isInstallment}
                  onChange={(e) => handleToggleInstallment(e.target.checked)}
                  className="w-5 h-5 accent-[var(--capy-accent)] rounded"
                />
              </label>

              {isInstallment && (
                <div className="space-y-3 pt-1 border-t border-[var(--capy-border)]">
                  {paymentMethod === 'credit_card' && entryMode === 'expense' && (
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--capy-surface-muted)]">
                      <button
                        type="button"
                        onClick={() => setInstallmentKind('purchase')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                          installmentKind === 'purchase'
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        Purchase Installment
                      </button>
                      <button
                        type="button"
                        onClick={() => setInstallmentKind('cash_advance')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                          installmentKind === 'cash_advance'
                            ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                            : 'text-[var(--capy-text-muted)]'
                        }`}
                      >
                        Credit Cash Advance
                      </button>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {isBnplDirectCapable && effectiveSourceId === 'bnpl-direct' ? (
                      <div>
                        <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1.5">
                          Shop BNPL Installment Terms (months)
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
                              className={`min-h-[34px] px-3 rounded-xl text-xs font-mono-num font-semibold border transition-colors whitespace-nowrap ${
                                parsedTerms === term
                                  ? 'bg-[var(--capy-accent)] text-white border-[var(--capy-accent)]'
                                  : 'border-[var(--capy-border)] bg-[var(--capy-surface)] text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                              }`}
                            >
                              {term} {term === 1 ? 'mo' : 'mos'}
                            </button>
                          ))}
                        </div>
                        {matchedDirectShop && matchedDirectShop.installmentEnabled === false && (
                          <p className="text-[11px] text-[var(--capy-text-muted)] mt-1">
                            Installments are off in Shop Settings, but you can still record this BNPL term.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1">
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
                          className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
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

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                          className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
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
                          className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-3 text-sm font-mono-num"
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
                          className="w-full min-h-[40px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] px-2.5 text-xs font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {paymentMethod === 'credit_card' && installmentKind === 'cash_advance' && (
                    <div className="rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-3 space-y-2">
                      <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Banknote className="w-4 h-4 text-[var(--capy-accent)]" />
                          <span>Deposit cash advance into Wallet / Bank?</span>
                        </span>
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
                          className="w-full min-h-[38px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3 text-xs"
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({formatPHP(a.balance)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {parsedAmount > 0 && (
                    <p className="text-xs text-[var(--capy-text-muted)] font-mono-num">
                      Summary: {parsedTerms} monthly payments of{' '}
                      <strong className="text-[var(--capy-text)]">
                        {formatPHP(effectiveMonthlyAmort)}
                      </strong>
                      /mo starting {firstPaymentDate || getTodayISO()}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Date & Time */}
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

            {/* Charged for someone else toggle (hidden when Split Bill is active) */}
            {!splitBill && (
              <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Users className="w-4 h-4 text-[var(--capy-accent)]" />
                    <span>Charged / bought 100% for someone else?</span>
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
                {saving
                  ? 'Saving...'
                  : splitBill
                    ? 'Save Split Bill'
                    : isInstallment
                      ? 'Save Installment'
                      : 'Save Entry'}
              </button>
            </div>
          </form>
        )}
      </div>

      <SplitBillModal
        open={showSplitModal}
        totalAmount={parsedAmount}
        initialSplit={splitBill}
        onApply={(nextSplit) => {
          setSplitBill(nextSplit);
          setAmount(String(nextSplit.totalAmount));
          setIsForSomeoneElse(false);
        }}
        onClear={() => setSplitBill(null)}
        onClose={() => setShowSplitModal(false)}
      />
    </div>
  );
};
