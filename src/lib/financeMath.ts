import type {
  Account,
  BgPreset,
  BorrowedDebt,
  CreditCard,
  CutoffCycle,
  Installment,
  Pautang,
  RecurringBill,
  ShopBillingAccount,
  ThemeMode,
  Transaction,
  UserWorkspace,
} from '../types/finance';

export function formatPHP(amount: number, compact = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (compact && Math.abs(safe) >= 100000) {
    return `₱${(safe / 1000).toFixed(1)}k`;
  }
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function getCurrentMonthKey(refDate = new Date()): string {
  const year = refDate.getFullYear();
  const month = String(refDate.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return getCurrentMonthKey();
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthKeyDiff(fromMonthKey: string, toMonthKey: string): number {
  const [fy, fm] = fromMonthKey.split('-').map(Number);
  const [ty, tm] = toMonthKey.split('-').map(Number);
  if (!Number.isFinite(fy) || !Number.isFinite(fm) || !Number.isFinite(ty) || !Number.isFinite(tm)) {
    return 0;
  }
  return (ty - fy) * 12 + (tm - fm);
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
}

export function formatOrdinalDay(day: number): string {
  const safe = Math.max(1, Math.min(31, Math.round(day)));
  const mod100 = safe % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

export function getDaysInMonthKey(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 30;
  return new Date(y, m, 0).getDate();
}

export function clampDateISO(monthKey: string, day: number): string {
  const maxDay = getDaysInMonthKey(monthKey);
  const clamped = Math.max(1, Math.min(maxDay, Math.round(day)));
  return `${monthKey}-${String(clamped).padStart(2, '0')}`;
}

export function formatShortDate(dateISO: string): string {
  const [yStr, mStr, dStr] = dateISO.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const d = parseInt(dStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

export function isDueNextMonth(soaDay: number, dueDay: number): boolean {
  return dueDay < soaDay;
}

/**
 * Given a salary cutoff payday (e.g. '2026-11' + '30th'), determine which SOA month
 * is being settled on that payday:
 * - If soaDay <= cutoffDay (e.g. SOA 21st <= 30th), the SOA for that same month is already out,
 *   so you pay it on the 30th of the SOA's month (even if due date is next month, e.g. 14th,
 *   and before next month's SOA).
 * - If soaDay > cutoffDay (e.g. SOA 24th > 15th), that month's SOA isn't out yet on the 15th,
 *   so the 15th payday settles the previous month's SOA.
 */
export function getSoaMonthForCutoffPayday(
  cutoffMonthKey: string,
  cutoffCycle: CutoffCycle,
  soaDay: number
): string {
  const cutoffDay = cutoffCycle === '15th' ? 15 : 30;
  return soaDay <= cutoffDay ? cutoffMonthKey : shiftMonthKey(cutoffMonthKey, -1);
}

/**
 * Given an SOA month (e.g. '2026-11'), determine which salary cutoff month & exact payday date
 * will pay that SOA before the next SOA (and before/around due date).
 */
export function getCutoffPaydayForSoaMonth(
  soaMonthKey: string,
  cutoffCycle: CutoffCycle,
  soaDay: number
): { cutoffMonthKey: string; payDateISO: string } {
  const cutoffDay = cutoffCycle === '15th' ? 15 : 30;
  const cutoffMonthKey = soaDay <= cutoffDay ? soaMonthKey : shiftMonthKey(soaMonthKey, 1);
  return {
    cutoffMonthKey,
    payDateISO: clampDateISO(cutoffMonthKey, cutoffDay),
  };
}

export interface CardBillingCycleInfo {
  soaMonthKey: string;
  soaDateISO: string;
  dueMonthKey: string;
  dueDateISO: string;
  dueIsNextMonth: boolean;
  nextSoaDateISO: string;
  cutoffMonthKey: string;
  plannedPayDateISO: string;
}

export function getCardBillingCycleForSoaMonth(
  card: Pick<CreditCard, 'soaDay' | 'dueDay' | 'cutoffAssignment'>,
  soaMonthKey: string,
  cutoffCycleOverride?: CutoffCycle
): CardBillingCycleInfo {
  const dueNext = isDueNextMonth(card.soaDay, card.dueDay);
  const dueMonthKey = dueNext ? shiftMonthKey(soaMonthKey, 1) : soaMonthKey;
  const nextSoaMonthKey = shiftMonthKey(soaMonthKey, 1);
  const cycle = cutoffCycleOverride || card.cutoffAssignment;
  const { cutoffMonthKey, payDateISO } = getCutoffPaydayForSoaMonth(soaMonthKey, cycle, card.soaDay);

  return {
    soaMonthKey,
    soaDateISO: clampDateISO(soaMonthKey, card.soaDay),
    dueMonthKey,
    dueDateISO: clampDateISO(dueMonthKey, card.dueDay),
    dueIsNextMonth: dueNext,
    nextSoaDateISO: clampDateISO(nextSoaMonthKey, card.soaDay),
    cutoffMonthKey,
    plannedPayDateISO: payDateISO,
  };
}

/**
 * Returns the inclusive transaction date window (YYYY-MM-DD) billed onto `soaMonthKey`'s statement:
 * from the day after the previous month's SOA through `soaMonthKey`'s SOA day.
 * Example: soaMonthKey='2026-11', soaDay=21 -> '2026-10-22' .. '2026-11-21'.
 */
export function getSoaBillingWindow(
  soaMonthKey: string,
  soaDay: number
): { startISO: string; endISO: string } {
  const prevMonthKey = shiftMonthKey(soaMonthKey, -1);
  const prevSoaISO = clampDateISO(prevMonthKey, soaDay);
  const [py, pm, pd] = prevSoaISO.split('-').map(Number);
  const startDate = new Date(py, pm - 1, pd + 1);
  const startISO = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`;
  const endISO = clampDateISO(soaMonthKey, soaDay);
  return { startISO, endISO };
}

export function getTodayISO(refDate = new Date()): string {
  const year = refDate.getFullYear();
  const month = String(refDate.getMonth() + 1).padStart(2, '0');
  const day = String(refDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNowDateTimeLocal(refDate = new Date()): string {
  const year = refDate.getFullYear();
  const month = String(refDate.getMonth() + 1).padStart(2, '0');
  const day = String(refDate.getDate()).padStart(2, '0');
  const hrs = String(refDate.getHours()).padStart(2, '0');
  const mins = String(refDate.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hrs}:${mins}`;
}

export function inferUpcomingCutoff(refDate = new Date()): CutoffCycle {
  const day = refDate.getDate();
  return day <= 15 ? '15th' : '30th';
}

export function getEffectiveInstallmentBillingOffset(
  inst: Installment,
  targetMonthKey: string,
  refMonthKey = getCurrentMonthKey()
): number | null {
  const firstMonth = (inst.firstPaymentDate || inst.startDate || '').slice(0, 7);
  const effectiveStart = /^\d{4}-\d{2}$/.test(firstMonth) ? firstMonth : refMonthKey;
  if (targetMonthKey < effectiveStart) return null;
  const baseMonth = effectiveStart > refMonthKey ? effectiveStart : refMonthKey;
  const termOffset = Math.max(0, monthKeyDiff(baseMonth, targetMonthKey));
  if (inst.paidTerms + termOffset >= inst.totalTerms) return null;
  return termOffset;
}

export function getInstallmentRemainingTermsForMonth(
  inst: Installment,
  targetMonthKey: string,
  refMonthKey = getCurrentMonthKey()
): number {
  const firstMonth = (inst.firstPaymentDate || inst.startDate || '').slice(0, 7);
  const effectiveStart = /^\d{4}-\d{2}$/.test(firstMonth) ? firstMonth : refMonthKey;
  if (targetMonthKey < effectiveStart) {
    return Math.max(0, inst.totalTerms - inst.paidTerms);
  }
  const baseMonth = effectiveStart > refMonthKey ? effectiveStart : refMonthKey;
  const termOffset = Math.max(0, monthKeyDiff(baseMonth, targetMonthKey));
  return Math.max(0, inst.totalTerms - (inst.paidTerms + termOffset));
}

export interface CardSummary {
  card: CreditCard;
  cycleInfo: CardBillingCycleInfo;
  remainingInstallmentPrincipal: number;
  unbilledChargesTotal: number;
  totalUsed: number;
  availableCredit: number;
  utilizationPct: number;
  hasMadnessLimit: boolean;
  madnessLimit: number;
  madnessUsed: number;
  madnessAvailable: number;
  madnessUtilizationPct: number;
  monthlyDueGross: number;
  monthlyDueRemaining: number;
  myShareDue: number;
  othersShareDue: number;
  cardRecurringBillsTotal: number;
  cardRecurringBills: RecurringBill[];
  activeInstallments: Installment[];
  cardTransactions: Transaction[];
}

export function computeCardSummaries(
  cards: CreditCard[],
  installments: Installment[],
  transactions: Transaction[],
  currentMonthKey = getCurrentMonthKey(),
  recurringBills: RecurringBill[] = []
): CardSummary[] {
  const refMonth = getCurrentMonthKey();
  return cards.map((card) => {
    const cycleInfo = getCardBillingCycleForSoaMonth(card, currentMonthKey);
    const activeInstallments = installments.filter(
      (inst) =>
        inst.cardId === card.id &&
        getInstallmentRemainingTermsForMonth(inst, currentMonthKey, refMonth) > 0
    );

    const billingInstallments = activeInstallments.filter(
      (inst) => getEffectiveInstallmentBillingOffset(inst, currentMonthKey, refMonth) !== null
    );

    const hasMadnessLimit = Boolean(card.hasMadnessLimit && (card.madnessLimit ?? 0) > 0);
    const madnessLimit = hasMadnessLimit ? Math.max(0, card.madnessLimit ?? 0) : 0;

    let regularInstallmentPrincipal = 0;
    let madnessInstallmentPrincipal = 0;
    for (const inst of activeInstallments) {
      const remainingTerms = getInstallmentRemainingTermsForMonth(inst, currentMonthKey, refMonth);
      const principal = remainingTerms * inst.monthlyAmortization;
      if (hasMadnessLimit && inst.limitScope === 'madness') {
        madnessInstallmentPrincipal += principal;
      } else {
        regularInstallmentPrincipal += principal;
      }
    }
    const remainingInstallmentPrincipal = regularInstallmentPrincipal + madnessInstallmentPrincipal;

    const cardTransactions = transactions.filter(
      (tx) => tx.type === 'card_charge' && tx.sourceId === card.id
    );

    let regularUnbilled = 0;
    let madnessUnbilled = 0;
    for (const tx of cardTransactions) {
      if (tx.isBilled) continue;
      if (hasMadnessLimit && tx.limitScope === 'madness') {
        madnessUnbilled += tx.amount;
      } else {
        regularUnbilled += tx.amount;
      }
    }
    const unbilledChargesTotal = regularUnbilled + madnessUnbilled;

    const { startISO, endISO } = getSoaBillingWindow(currentMonthKey, card.soaDay);
    const currentCycleCharges = cardTransactions.filter((tx) => {
      const txDay = tx.dateISO.slice(0, 10);
      return txDay >= startISO && txDay <= endISO;
    });

    const cardRecurringBills = recurringBills.filter(
      (b) => b.isActive && b.paymentMethodType === 'credit_card' && b.defaultCardId === card.id
    );
    const unpaidCardRecurringBills = cardRecurringBills.filter(
      (b) => b.lastPaidMonth !== currentMonthKey
    );
    const cardRecurringBillsTotal = unpaidCardRecurringBills.reduce((sum, b) => sum + b.amount, 0);

    const installmentMyShare = billingInstallments
      .filter((inst) => !inst.isBorrowed)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersShare = billingInstallments
      .filter((inst) => inst.isBorrowed && !inst.borrowerPaidCurrentMonth)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersGross = billingInstallments
      .filter((inst) => inst.isBorrowed)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const chargesMyShare = currentCycleCharges
      .filter((tx) => !tx.isForSomeoneElse)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const chargesOthersShare = currentCycleCharges
      .filter((tx) => tx.isForSomeoneElse && !tx.borrowerSettled)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const chargesOthersGross = currentCycleCharges
      .filter((tx) => tx.isForSomeoneElse)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const paidThisMonth =
      card.lastStatementPaidMonth === currentMonthKey ? card.statementPaidAmount : 0;

    const monthlyDueGross =
      installmentMyShare +
      installmentOthersGross +
      chargesMyShare +
      chargesOthersGross +
      cardRecurringBillsTotal;

    const monthlyDueRemaining = Math.max(0, monthlyDueGross - paidThisMonth);

    const regularGross = regularInstallmentPrincipal + regularUnbilled;
    const madnessGross = madnessInstallmentPrincipal + madnessUnbilled;
    const combinedGross = regularGross + madnessGross;
    const paidRatioReg = combinedGross > 0 ? regularGross / combinedGross : 1;
    const paidRatioMad = combinedGross > 0 ? madnessGross / combinedGross : 0;

    const totalUsed = Math.max(0, regularGross - paidThisMonth * paidRatioReg);
    const availableCredit = Math.max(0, card.totalLimit - totalUsed);
    const utilizationPct = card.totalLimit > 0 ? Math.min(100, (totalUsed / card.totalLimit) * 100) : 0;

    const madnessUsed = hasMadnessLimit ? Math.max(0, madnessGross - paidThisMonth * paidRatioMad) : 0;
    const madnessAvailable = hasMadnessLimit ? Math.max(0, madnessLimit - madnessUsed) : 0;
    const madnessUtilizationPct =
      hasMadnessLimit && madnessLimit > 0 ? Math.min(100, (madnessUsed / madnessLimit) * 100) : 0;

    // Proportional reduction if partially paid toward statement
    const paymentRatio = monthlyDueGross > 0 ? monthlyDueRemaining / monthlyDueGross : 0;
    const myShareDue = Math.max(
      0,
      (installmentMyShare + chargesMyShare + cardRecurringBillsTotal) * paymentRatio
    );
    const othersShareDue = installmentOthersShare + chargesOthersShare;

    return {
      card,
      cycleInfo,
      remainingInstallmentPrincipal,
      unbilledChargesTotal,
      totalUsed,
      availableCredit,
      utilizationPct,
      hasMadnessLimit,
      madnessLimit,
      madnessUsed,
      madnessAvailable,
      madnessUtilizationPct,
      monthlyDueGross,
      monthlyDueRemaining,
      myShareDue,
      othersShareDue,
      cardRecurringBillsTotal,
      cardRecurringBills,
      activeInstallments,
      cardTransactions,
    };
  });
}

export interface ShopBillingPreset {
  billingLabel: string;
  soaDay: number;
  dueDay: number;
  cutoffAssignment: CutoffCycle;
  totalLimit: number;
  accentColor: string;
}

export function getDefaultShopBillingPreset(platformName: string): ShopBillingPreset {
  const lower = platformName.trim().toLowerCase();
  if (lower === 'shopee') {
    return {
      billingLabel: 'SPayLater',
      soaDay: 25,
      dueDay: 5,
      cutoffAssignment: '30th',
      totalLimit: 25000,
      accentColor: '#EE4D2D',
    };
  }
  if (lower === 'lazada') {
    return {
      billingLabel: 'LazPayLater',
      soaDay: 1,
      dueDay: 16,
      cutoffAssignment: '30th',
      totalLimit: 20000,
      accentColor: '#0F146D',
    };
  }
  if (lower === 'tiktok shop' || lower === 'tiktok') {
    return {
      billingLabel: 'TikTok PayLater',
      soaDay: 21,
      dueDay: 14,
      cutoffAssignment: '30th',
      totalLimit: 15000,
      accentColor: '#1F2937',
    };
  }
  if (lower === 'pinduoduo') {
    return {
      billingLabel: 'Pinduoduo PayLater',
      soaDay: 15,
      dueDay: 25,
      cutoffAssignment: '30th',
      totalLimit: 15000,
      accentColor: '#E02E24',
    };
  }
  return {
    billingLabel: `${platformName.trim() || 'Shop'} PayLater`,
    soaDay: 21,
    dueDay: 14,
    cutoffAssignment: '30th',
    totalLimit: 15000,
    accentColor: '#3F624D',
  };
}

export interface ShopBillingSummary {
  shop: ShopBillingAccount;
  cycleInfo: CardBillingCycleInfo;
  remainingInstallmentPrincipal: number;
  unbilledChargesTotal: number;
  totalUsed: number;
  availableCredit: number;
  utilizationPct: number;
  monthlyDueGross: number;
  monthlyDueRemaining: number;
  myShareDue: number;
  othersShareDue: number;
  activeInstallments: Installment[];
  shopBillingTransactions: Transaction[];
}

export function computeShopBillingSummaries(
  shopAccounts: ShopBillingAccount[],
  installments: Installment[],
  transactions: Transaction[],
  currentMonthKey = getCurrentMonthKey()
): ShopBillingSummary[] {
  const refMonth = getCurrentMonthKey();
  return shopAccounts.map((shop) => {
    const cycleInfo = getCardBillingCycleForSoaMonth(shop, currentMonthKey);
    const activeInstallments = installments.filter(
      (inst) =>
        inst.cardId === shop.id &&
        getInstallmentRemainingTermsForMonth(inst, currentMonthKey, refMonth) > 0
    );

    const billingInstallments = activeInstallments.filter(
      (inst) => getEffectiveInstallmentBillingOffset(inst, currentMonthKey, refMonth) !== null
    );

    const remainingInstallmentPrincipal = activeInstallments.reduce((sum, inst) => {
      const remainingTerms = getInstallmentRemainingTermsForMonth(inst, currentMonthKey, refMonth);
      return sum + remainingTerms * inst.monthlyAmortization;
    }, 0);

    const shopLower = shop.platformName.trim().toLowerCase();
    const shopBillingTransactions = transactions.filter((tx) => {
      if (tx.type !== 'card_charge') return false;
      if (tx.sourceId === shop.id) return true;
      if (
        !tx.sourceId &&
        tx.platform.trim().toLowerCase() === shopLower &&
        (tx.paymentMethod === 'spaylater' ||
          tx.paymentMethod === 'lazpaylater' ||
          tx.paymentMethod === 'shop_paylater')
      ) {
        return true;
      }
      return false;
    });

    const unbilledChargesTotal = shopBillingTransactions
      .filter((tx) => !tx.isBilled)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const { startISO, endISO } = getSoaBillingWindow(currentMonthKey, shop.soaDay);
    const currentCycleCharges = shopBillingTransactions.filter((tx) => {
      const txDay = tx.dateISO.slice(0, 10);
      return txDay >= startISO && txDay <= endISO;
    });

    const installmentMyShare = billingInstallments
      .filter((inst) => !inst.isBorrowed)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersShare = billingInstallments
      .filter((inst) => inst.isBorrowed && !inst.borrowerPaidCurrentMonth)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersGross = billingInstallments
      .filter((inst) => inst.isBorrowed)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const chargesMyShare = currentCycleCharges
      .filter((tx) => !tx.isForSomeoneElse)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const chargesOthersShare = currentCycleCharges
      .filter((tx) => tx.isForSomeoneElse && !tx.borrowerSettled)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const chargesOthersGross = currentCycleCharges
      .filter((tx) => tx.isForSomeoneElse)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const paidThisMonth =
      shop.lastStatementPaidMonth === currentMonthKey ? shop.statementPaidAmount : 0;

    const monthlyDueGross =
      installmentMyShare + installmentOthersGross + chargesMyShare + chargesOthersGross;

    const monthlyDueRemaining = Math.max(0, monthlyDueGross - paidThisMonth);
    const totalUsed = Math.max(
      0,
      remainingInstallmentPrincipal + unbilledChargesTotal - paidThisMonth
    );
    const availableCredit = Math.max(0, shop.totalLimit - totalUsed);
    const utilizationPct =
      shop.totalLimit > 0 ? Math.min(100, (totalUsed / shop.totalLimit) * 100) : 0;

    const paymentRatio = monthlyDueGross > 0 ? monthlyDueRemaining / monthlyDueGross : 0;
    const myShareDue = Math.max(0, (installmentMyShare + chargesMyShare) * paymentRatio);
    const othersShareDue = installmentOthersShare + chargesOthersShare;

    return {
      shop,
      cycleInfo,
      remainingInstallmentPrincipal,
      unbilledChargesTotal,
      totalUsed,
      availableCredit,
      utilizationPct,
      monthlyDueGross,
      monthlyDueRemaining,
      myShareDue,
      othersShareDue,
      activeInstallments,
      shopBillingTransactions,
    };
  });
}

export interface CutoffCardItem {
  summary: CardSummary;
  cycleInfo: CardBillingCycleInfo;
  soaMonthKey: string;
  myShareGross: number;
  othersShareDue: number;
  grossTotal: number;
  paidAmount: number;
  remainingDue: number;
  myShareRemaining: number;
  postSoaUnbilled: number;
  isPaid: boolean;
}

export interface CutoffShopItem {
  summary: ShopBillingSummary;
  cycleInfo: CardBillingCycleInfo;
  soaMonthKey: string;
  myShareGross: number;
  othersShareDue: number;
  grossTotal: number;
  paidAmount: number;
  remainingDue: number;
  myShareRemaining: number;
  postSoaUnbilled: number;
  isPaid: boolean;
}

export interface CutoffBreakdown {
  cycle: CutoffCycle;
  monthKey: string;
  plannedPayDateISO: string;
  budgetAllocation: number;
  cardMyShare: number;
  cardCollectibles: number;
  shopMyShare: number;
  shopCollectibles: number;
  recurringBillsTotal: number;
  paidBillsTotal: number;
  totalMyCommitted: number;
  remainingDisposable: number;
  assignedCards: CardSummary[];
  cutoffCardItems: CutoffCardItem[];
  cutoffShopItems: CutoffShopItem[];
  assignedBills: RecurringBill[];
  cardLinkedBills: Array<{ bill: RecurringBill; cardLabel: string }>;
}

export function computeCutoffBreakdown(
  cycle: CutoffCycle,
  workspace: UserWorkspace,
  cardSummaries: CardSummary[],
  bills: RecurringBill[],
  currentMonthKey = getCurrentMonthKey(),
  shopSummaries: ShopBillingSummary[] = []
): CutoffBreakdown {
  const budgetAllocation =
    workspace.salarySchedule === 'monthly'
      ? cycle === '15th'
        ? workspace.monthlySalary
        : 0
      : cycle === '15th'
        ? workspace.cutoff15Allocation
        : workspace.cutoff30Allocation;

  const cutoffDay = cycle === '15th' ? 15 : 30;
  const plannedPayDateISO = clampDateISO(currentMonthKey, cutoffDay);
  const refMonth = getCurrentMonthKey();

  const assignedCards = cardSummaries.filter((c) => c.card.cutoffAssignment === cycle);
  const cardMap = new Map(cardSummaries.map((s) => [s.card.id, s.card]));

  let cardMyShare = 0;
  let cardCollectibles = 0;
  const cutoffCardItems: CutoffCardItem[] = [];

  for (const summary of cardSummaries) {
    const soaMonthKey = getSoaMonthForCutoffPayday(currentMonthKey, cycle, summary.card.soaDay);
    const cycleInfo = getCardBillingCycleForSoaMonth(summary.card, soaMonthKey, cycle);

    let cardSpecificMyShare = 0;
    let cardSpecificOthersShare = 0;
    let cardSpecificOthersGross = 0;

    for (const inst of summary.activeInstallments) {
      if (getEffectiveInstallmentBillingOffset(inst, soaMonthKey, refMonth) === null) continue;
      const effectiveCycle =
        inst.cutoffOverride === 'card_default' ? summary.card.cutoffAssignment : inst.cutoffOverride;
      if (effectiveCycle !== cycle) continue;
      if (inst.isBorrowed) {
        cardSpecificOthersGross += inst.monthlyAmortization;
        if (!inst.borrowerPaidCurrentMonth) {
          cardSpecificOthersShare += inst.monthlyAmortization;
          cardCollectibles += inst.monthlyAmortization;
        }
      } else {
        cardSpecificMyShare += inst.monthlyAmortization;
      }
    }

    const { startISO, endISO } = getSoaBillingWindow(soaMonthKey, summary.card.soaDay);
    const cycleCharges =
      summary.card.cutoffAssignment === cycle
        ? summary.cardTransactions.filter((tx) => {
            const txDay = tx.dateISO.slice(0, 10);
            return txDay >= startISO && txDay <= endISO;
          })
        : [];
    for (const tx of cycleCharges) {
      if (tx.isForSomeoneElse) {
        cardSpecificOthersGross += tx.amount;
        if (!tx.borrowerSettled) {
          cardSpecificOthersShare += tx.amount;
          cardCollectibles += tx.amount;
        }
      } else {
        cardSpecificMyShare += tx.amount;
      }
    }

    const postSoaUnbilled =
      summary.card.cutoffAssignment === cycle
        ? summary.cardTransactions
            .filter((tx) => !tx.isBilled && tx.dateISO.slice(0, 10) > endISO)
            .reduce((sum, tx) => sum + tx.amount, 0)
        : 0;

    // Card-linked unpaid recurring bills follow the card's cutoff assignment
    if (summary.card.cutoffAssignment === cycle) {
      const cardBillsForMonth = summary.cardRecurringBills
        .filter((b) => b.lastPaidMonth !== soaMonthKey)
        .reduce((sum, b) => sum + b.amount, 0);
      cardSpecificMyShare += cardBillsForMonth;
    }

    const paidAmount =
      summary.card.cutoffAssignment === cycle && summary.card.lastStatementPaidMonth === soaMonthKey
        ? summary.card.statementPaidAmount
        : 0;

    const grossTotal = cardSpecificMyShare + cardSpecificOthersGross;
    const remainingDue = Math.max(0, grossTotal - paidAmount);
    const myShareRemaining = Math.max(0, cardSpecificMyShare - paidAmount);

    if (summary.card.cutoffAssignment === cycle) {
      cardMyShare += myShareRemaining;
    } else {
      cardMyShare += cardSpecificMyShare;
    }

    if (summary.card.cutoffAssignment === cycle || grossTotal > 0) {
      cutoffCardItems.push({
        summary,
        cycleInfo,
        soaMonthKey,
        myShareGross: cardSpecificMyShare,
        othersShareDue: cardSpecificOthersShare,
        grossTotal,
        paidAmount,
        remainingDue,
        myShareRemaining,
        postSoaUnbilled,
        isPaid:
          summary.card.lastStatementPaidMonth === soaMonthKey &&
          (grossTotal > 0 ? remainingDue <= 0.01 : paidAmount > 0),
      });
    }
  }

  let shopMyShare = 0;
  let shopCollectibles = 0;
  const cutoffShopItems: CutoffShopItem[] = [];

  for (const summary of shopSummaries) {
    if (!summary.shop.hasSoaDue) continue;
    const soaMonthKey = getSoaMonthForCutoffPayday(currentMonthKey, cycle, summary.shop.soaDay);
    const cycleInfo = getCardBillingCycleForSoaMonth(summary.shop, soaMonthKey, cycle);

    let shopSpecificMyShare = 0;
    let shopSpecificOthersShare = 0;
    let shopSpecificOthersGross = 0;

    for (const inst of summary.activeInstallments) {
      if (getEffectiveInstallmentBillingOffset(inst, soaMonthKey, refMonth) === null) continue;
      const effectiveCycle =
        inst.cutoffOverride === 'card_default' ? summary.shop.cutoffAssignment : inst.cutoffOverride;
      if (effectiveCycle !== cycle) continue;
      if (inst.isBorrowed) {
        shopSpecificOthersGross += inst.monthlyAmortization;
        if (!inst.borrowerPaidCurrentMonth) {
          shopSpecificOthersShare += inst.monthlyAmortization;
          shopCollectibles += inst.monthlyAmortization;
        }
      } else {
        shopSpecificMyShare += inst.monthlyAmortization;
      }
    }

    const { startISO, endISO } = getSoaBillingWindow(soaMonthKey, summary.shop.soaDay);
    const cycleCharges =
      summary.shop.cutoffAssignment === cycle
        ? summary.shopBillingTransactions.filter((tx) => {
            const txDay = tx.dateISO.slice(0, 10);
            return txDay >= startISO && txDay <= endISO;
          })
        : [];
    for (const tx of cycleCharges) {
      if (tx.isForSomeoneElse) {
        shopSpecificOthersGross += tx.amount;
        if (!tx.borrowerSettled) {
          shopSpecificOthersShare += tx.amount;
          shopCollectibles += tx.amount;
        }
      } else {
        shopSpecificMyShare += tx.amount;
      }
    }

    const postSoaUnbilled =
      summary.shop.cutoffAssignment === cycle
        ? summary.shopBillingTransactions
            .filter((tx) => !tx.isBilled && tx.dateISO.slice(0, 10) > endISO)
            .reduce((sum, tx) => sum + tx.amount, 0)
        : 0;

    const paidAmount =
      summary.shop.cutoffAssignment === cycle && summary.shop.lastStatementPaidMonth === soaMonthKey
        ? summary.shop.statementPaidAmount
        : 0;

    const grossTotal = shopSpecificMyShare + shopSpecificOthersGross;
    const remainingDue = Math.max(0, grossTotal - paidAmount);
    const myShareRemaining = Math.max(0, shopSpecificMyShare - paidAmount);

    if (summary.shop.cutoffAssignment === cycle) {
      shopMyShare += myShareRemaining;
    } else {
      shopMyShare += shopSpecificMyShare;
    }

    if (summary.shop.cutoffAssignment === cycle || grossTotal > 0) {
      cutoffShopItems.push({
        summary,
        cycleInfo,
        soaMonthKey,
        myShareGross: shopSpecificMyShare,
        othersShareDue: shopSpecificOthersShare,
        grossTotal,
        paidAmount,
        remainingDue,
        myShareRemaining,
        postSoaUnbilled,
        isPaid:
          summary.shop.lastStatementPaidMonth === soaMonthKey &&
          (grossTotal > 0 ? remainingDue <= 0.01 : paidAmount > 0),
      });
    }
  }

  const assignedBills = bills.filter((b) => {
    if (!b.isActive) return false;
    const linkedToValidCard = b.paymentMethodType === 'credit_card' && !!b.defaultCardId && cardMap.has(b.defaultCardId);
    if (linkedToValidCard) return false;
    return b.cutoffCycle === cycle;
  });

  const cardLinkedBills: Array<{ bill: RecurringBill; cardLabel: string }> = [];
  for (const b of bills) {
    if (!b.isActive || b.paymentMethodType !== 'credit_card' || !b.defaultCardId) continue;
    const card = cardMap.get(b.defaultCardId);
    if (!card || card.cutoffAssignment !== cycle) continue;
    cardLinkedBills.push({ bill: b, cardLabel: `${card.bankName} ${card.cardName}` });
  }

  const unpaidBills = assignedBills.filter((b) => b.lastPaidMonth !== currentMonthKey);
  const paidBills = assignedBills.filter((b) => b.lastPaidMonth === currentMonthKey);
  const recurringBillsTotal = unpaidBills.reduce((sum, b) => sum + b.amount, 0);
  const paidBillsTotal = paidBills.reduce((sum, b) => sum + b.amount, 0);

  const totalMyCommitted = cardMyShare + shopMyShare + recurringBillsTotal;
  const remainingDisposable = budgetAllocation - totalMyCommitted;

  return {
    cycle,
    monthKey: currentMonthKey,
    plannedPayDateISO,
    budgetAllocation,
    cardMyShare,
    cardCollectibles,
    shopMyShare,
    shopCollectibles,
    recurringBillsTotal,
    paidBillsTotal,
    totalMyCommitted,
    remainingDisposable,
    assignedCards,
    cutoffCardItems,
    cutoffShopItems,
    assignedBills,
    cardLinkedBills,
  };
}

export function computeNetLiquidCash(accounts: Account[]): number {
  return accounts.reduce((sum, acc) => sum + acc.balance, 0);
}

export function computePautangTotals(pautangList: Pautang[], todayISO = getTodayISO()) {
  let outstanding = 0;
  let overdue = 0;
  let overdueCount = 0;

  for (const item of pautangList) {
    if (item.status === 'paid') continue;
    const rem = Math.max(0, item.amountLent - item.amountPaid);
    outstanding += rem;
    if (item.plannedPaymentDate < todayISO && rem > 0) {
      overdue += rem;
      overdueCount += 1;
    }
  }

  return { outstanding, overdue, overdueCount };
}

export function computeBorrowedDebtTotals(debts: BorrowedDebt[], todayISO = getTodayISO()) {
  let outstanding = 0;
  let overdue = 0;
  let overdueCount = 0;

  for (const item of debts) {
    if (item.status === 'paid') continue;
    const rem = Math.max(0, item.amountBorrowed - item.amountRepaid);
    outstanding += rem;
    if (item.dueDate < todayISO && rem > 0) {
      overdue += rem;
      overdueCount += 1;
    }
  }

  return { outstanding, overdue, overdueCount };
}

export interface StatementDueReminder {
  id: string;
  kind: 'credit_card' | 'shop';
  label: string;
  subLabel: string;
  dueDateISO: string;
  daysUntilDue: number;
  remainingDue: number;
  accentColor: string;
  sourceId: string;
}

export interface IncomingSalaryAlert {
  cycleKey: string;
  monthKey: string;
  cutoffCycle: CutoffCycle;
  payDateISO: string;
  daysUntil: number;
  expectedAmount: number;
  label: string;
  isMonthly: boolean;
}

export interface NotificationSummary {
  salaryAlerts: IncomingSalaryAlert[];
  overduePautang: Pautang[];
  upcomingPautang: Pautang[];
  overdueBorrowed: BorrowedDebt[];
  upcomingBorrowed: BorrowedDebt[];
  dueStatements: StatementDueReminder[];
  totalCount: number;
}

function diffDaysISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = new Date(fy, fm - 1, fd).getTime();
  const b = new Date(ty, tm - 1, td).getTime();
  return Math.round((b - a) / 86400000);
}

export function computeUpcomingSalaryAlerts(
  workspace: UserWorkspace | undefined,
  transactions: Transaction[] = [],
  dismissedCycleKeys: string[] = [],
  todayISO = getTodayISO()
): IncomingSalaryAlert[] {
  if (!workspace) return [];
  const curMonth = todayISO.slice(0, 7) || getCurrentMonthKey();
  const monthsToCheck = [shiftMonthKey(curMonth, -1), curMonth, shiftMonthKey(curMonth, 1)];
  const dismissedSet = new Set(dismissedCycleKeys);
  const alerts: IncomingSalaryAlert[] = [];

  const isCycleConfirmed = (cycleKey: string, monthKey: string, cutoffCycle: CutoffCycle) => {
    if (dismissedSet.has(cycleKey)) return true;
    const tag = `[SalaryCycle:${cycleKey}]`;
    return transactions.some(
      (tx) =>
        tx.type === 'income' &&
        (tx.notes.includes(tag) ||
          (tx.category === 'Salary' &&
            tx.cutoffCycle === cutoffCycle &&
            tx.dateISO.slice(0, 7) === monthKey))
    );
  };

  for (const monthKey of monthsToCheck) {
    if (workspace.salarySchedule === 'monthly') {
      if (workspace.monthlySalary > 0) {
        const payDateISO = clampDateISO(monthKey, 15);
        const cycleKey = `${monthKey}-15`;
        const daysUntil = diffDaysISO(todayISO, payDateISO);
        if (daysUntil <= 5 && daysUntil >= -7 && !isCycleConfirmed(cycleKey, monthKey, '15th')) {
          alerts.push({
            cycleKey,
            monthKey,
            cutoffCycle: '15th',
            payDateISO,
            daysUntil,
            expectedAmount: workspace.monthlySalary,
            label: 'Monthly Salary',
            isMonthly: true,
          });
        }
      }
    } else {
      if (workspace.cutoff15Allocation > 0) {
        const payDateISO = clampDateISO(monthKey, 15);
        const cycleKey = `${monthKey}-15`;
        const daysUntil = diffDaysISO(todayISO, payDateISO);
        if (daysUntil <= 5 && daysUntil >= -7 && !isCycleConfirmed(cycleKey, monthKey, '15th')) {
          alerts.push({
            cycleKey,
            monthKey,
            cutoffCycle: '15th',
            payDateISO,
            daysUntil,
            expectedAmount: workspace.cutoff15Allocation,
            label: '15th Cutoff Salary',
            isMonthly: false,
          });
        }
      }
      if (workspace.cutoff30Allocation > 0) {
        const payDateISO = clampDateISO(monthKey, 30);
        const cycleKey = `${monthKey}-30`;
        const daysUntil = diffDaysISO(todayISO, payDateISO);
        if (daysUntil <= 5 && daysUntil >= -7 && !isCycleConfirmed(cycleKey, monthKey, '30th')) {
          alerts.push({
            cycleKey,
            monthKey,
            cutoffCycle: '30th',
            payDateISO,
            daysUntil,
            expectedAmount: workspace.cutoff30Allocation,
            label: '30th Cutoff Salary',
            isMonthly: false,
          });
        }
      }
    }
  }

  return alerts.sort((a, b) => a.payDateISO.localeCompare(b.payDateISO));
}

export function getCardDueCountdown(
  cycleInfo: CardBillingCycleInfo,
  monthlyDueRemaining: number,
  todayISO = getTodayISO()
): { daysUntilDue: number; status: 'paid' | 'overdue' | 'due_soon' | 'upcoming' } {
  if (monthlyDueRemaining <= 0.01) {
    return { daysUntilDue: diffDaysISO(todayISO, cycleInfo.dueDateISO), status: 'paid' };
  }
  const days = diffDaysISO(todayISO, cycleInfo.dueDateISO);
  if (days < 0) return { daysUntilDue: days, status: 'overdue' };
  if (days <= 7) return { daysUntilDue: days, status: 'due_soon' };
  return { daysUntilDue: days, status: 'upcoming' };
}

export function computeNotificationSummary(
  pautangList: Pautang[],
  debts: BorrowedDebt[],
  cardSummaries: CardSummary[],
  shopSummaries: ShopBillingSummary[],
  todayISO = getTodayISO(),
  salaryOptions?: {
    workspace?: UserWorkspace;
    transactions?: Transaction[];
    dismissedSalaryCycles?: string[];
    snoozedNotifications?: Record<string, string>;
  }
): NotificationSummary {
  const snoozedMap = salaryOptions?.snoozedNotifications || {};
  const isSnoozedToday = (notifId: string) => snoozedMap[notifId] === todayISO;

  const salaryAlerts = computeUpcomingSalaryAlerts(
    salaryOptions?.workspace,
    salaryOptions?.transactions || [],
    salaryOptions?.dismissedSalaryCycles || [],
    todayISO
  ).filter((alert) => !isSnoozedToday(`salary-${alert.cycleKey}`));

  const overduePautang: Pautang[] = [];
  const upcomingPautang: Pautang[] = [];
  for (const p of pautangList) {
    if (p.status === 'paid') continue;
    if (isSnoozedToday(`pautang-${p.id}`)) continue;
    const rem = Math.max(0, p.amountLent - p.amountPaid);
    if (rem <= 0) continue;
    const days = diffDaysISO(todayISO, p.plannedPaymentDate);
    if (days < 0) overduePautang.push(p);
    else if (days <= 3) upcomingPautang.push(p);
  }

  const overdueBorrowed: BorrowedDebt[] = [];
  const upcomingBorrowed: BorrowedDebt[] = [];
  for (const d of debts) {
    if (d.status === 'paid') continue;
    if (isSnoozedToday(`debt-${d.id}`)) continue;
    const rem = Math.max(0, d.amountBorrowed - d.amountRepaid);
    if (rem <= 0) continue;
    const days = diffDaysISO(todayISO, d.dueDate);
    if (days < 0) overdueBorrowed.push(d);
    else if (days <= 3) upcomingBorrowed.push(d);
  }

  const dueStatements: StatementDueReminder[] = [];
  for (const cs of cardSummaries) {
    if (cs.monthlyDueRemaining <= 0.01) continue;
    if (isSnoozedToday(`cc-${cs.card.id}`)) continue;
    const days = diffDaysISO(todayISO, cs.cycleInfo.dueDateISO);
    if (days <= 7 && days >= -30) {
      dueStatements.push({
        id: `cc-${cs.card.id}`,
        kind: 'credit_card',
        label: `${cs.card.bankName} ${cs.card.cardName}`,
        subLabel: cs.card.last4 ? `•••• ${cs.card.last4} · ${cs.card.cutoffAssignment} cutoff` : `${cs.card.cutoffAssignment} cutoff`,
        dueDateISO: cs.cycleInfo.dueDateISO,
        daysUntilDue: days,
        remainingDue: cs.monthlyDueRemaining,
        accentColor: cs.card.accentColor || '#3F624D',
        sourceId: cs.card.id,
      });
    }
  }
  for (const ss of shopSummaries) {
    if (!ss.shop.hasSoaDue || ss.monthlyDueRemaining <= 0.01) continue;
    if (isSnoozedToday(`shop-${ss.shop.id}`)) continue;
    const days = diffDaysISO(todayISO, ss.cycleInfo.dueDateISO);
    if (days <= 7 && days >= -30) {
      dueStatements.push({
        id: `shop-${ss.shop.id}`,
        kind: 'shop',
        label: `${ss.shop.platformName} · ${ss.shop.billingLabel}`,
        subLabel: `${ss.shop.cutoffAssignment} cutoff`,
        dueDateISO: ss.cycleInfo.dueDateISO,
        daysUntilDue: days,
        remainingDue: ss.monthlyDueRemaining,
        accentColor: ss.shop.accentColor || '#3F624D',
        sourceId: ss.shop.id,
      });
    }
  }

  dueStatements.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const totalCount =
    salaryAlerts.length +
    overduePautang.length +
    upcomingPautang.length +
    overdueBorrowed.length +
    upcomingBorrowed.length +
    dueStatements.length;

  return {
    salaryAlerts,
    overduePautang,
    upcomingPautang,
    overdueBorrowed,
    upcomingBorrowed,
    dueStatements,
    totalCount,
  };
}

export const BG_PRESETS: Record<
  Exclude<BgPreset, 'custom'>,
  { label: string; lightHex: string; darkHex: string; accent: string; accentDark: string }
> = {
  sand: {
    label: 'Studio Green',
    lightHex: '#F5F9F6',
    darkHex: '#0D1310',
    accent: '#15803D',
    accentDark: '#16A34A',
  },
  sage: {
    label: 'Emerald Mint',
    lightHex: '#F3F7F5',
    darkHex: '#101714',
    accent: '#059669',
    accentDark: '#10B981',
  },
  lavender: {
    label: 'Forest Pine',
    lightHex: '#F2F7F4',
    darkHex: '#0E1612',
    accent: '#166534',
    accentDark: '#22C55E',
  },
  slate: {
    label: 'Royal Blue',
    lightHex: '#F2F6FC',
    darkHex: '#0D1321',
    accent: '#2563EB',
    accentDark: '#60A5FA',
  },
  classic: {
    label: 'Warm Sand',
    lightHex: '#FAF7F2',
    darkHex: '#161513',
    accent: '#3F624D',
    accentDark: '#6BA37F',
  },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [246, 247, 251];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [246, 247, 251];
  return [r, g, b];
}

function mixRgb(a: [number, number, number], b: [number, number, number], weightB: number): string {
  const wA = 1 - weightB;
  const r = Math.round(a[0] * wA + b[0] * weightB);
  const g = Math.round(a[1] * wA + b[1] * weightB);
  const bl = Math.round(a[2] * wA + b[2] * weightB);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function applyWorkspaceTheme(
  mode: ThemeMode,
  preset: BgPreset,
  customHex: string
): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  let bg: string;
  let surface: string;
  let surfaceMuted: string;
  let border: string;
  let accent: string;

  if (preset === 'custom') {
    const customRgb = hexToRgb(customHex);
    if (mode === 'dark') {
      bg = mixRgb([13, 15, 23], customRgb, 0.16);
      surface = mixRgb([22, 25, 37], customRgb, 0.12);
      surfaceMuted = mixRgb([31, 36, 51], customRgb, 0.14);
      border = mixRgb([44, 50, 70], customRgb, 0.15);
      accent = '#16A34A';
    } else {
      bg = mixRgb([248, 249, 253], customRgb, 0.18);
      surface = '#FFFFFF';
      surfaceMuted = mixRgb([239, 240, 246], customRgb, 0.16);
      border = mixRgb([225, 227, 236], customRgb, 0.22);
      accent = '#15803D';
    }
  } else {
    const p = BG_PRESETS[preset] ?? BG_PRESETS.sand;
    const baseHex = mode === 'dark' ? p.darkHex : p.lightHex;
    const baseRgb = hexToRgb(baseHex);
    bg = baseHex;
    if (mode === 'dark') {
      surface = mixRgb(baseRgb, [255, 255, 255], 0.045);
      surfaceMuted = mixRgb(baseRgb, [255, 255, 255], 0.085);
      border = mixRgb(baseRgb, [255, 255, 255], 0.14);
      accent = p.accentDark;
    } else {
      surface = '#FFFFFF';
      surfaceMuted = mixRgb(baseRgb, [17, 24, 39], 0.045);
      border = mixRgb(baseRgb, [17, 24, 39], 0.10);
      accent = p.accent;
    }
  }

  const [ar, ag, ab] = hexToRgb(accent);
  root.style.setProperty('--capy-bg', bg);
  root.style.setProperty('--capy-surface', surface);
  root.style.setProperty('--capy-surface-muted', surfaceMuted);
  root.style.setProperty('--capy-border', border);
  root.style.setProperty('--capy-accent', accent);
  root.style.setProperty(
    '--capy-accent-soft',
    `rgba(${ar}, ${ag}, ${ab}, ${mode === 'dark' ? 0.18 : 0.11})`
  );
}

export function exportTransactionsToCSV(transactions: Transaction[]): string {
  const headers = [
    'Date & Time',
    'Type',
    'Amount (PHP)',
    'Fee (PHP)',
    'Category',
    'Merchant',
    'Platform',
    'Payment Method',
    'Source',
    'Destination',
    'Cutoff Cycle',
    'For Someone Else',
    'Borrower',
    'Notes',
  ];
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = transactions.map((tx) =>
    [
      tx.dateISO,
      tx.type,
      tx.amount.toFixed(2),
      (tx.fee ?? 0).toFixed(2),
      tx.category,
      tx.merchant,
      tx.platform,
      tx.paymentMethod,
      tx.sourceLabel,
      tx.targetLabel ?? '',
      tx.cutoffCycle,
      tx.isForSomeoneElse ? 'Yes' : 'No',
      tx.borrowerName,
      tx.notes,
    ]
      .map(escape)
      .join(',')
  );
  return [headers.map(escape).join(','), ...rows].join('\n');
}
