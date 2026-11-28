import type {
  Account,
  BgPreset,
  BorrowedDebt,
  CreditCard,
  CutoffCycle,
  Installment,
  Pautang,
  RecurringBill,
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

export interface CardSummary {
  card: CreditCard;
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
  cardTransactions: Transaction[];
}

export function computeCardSummaries(
  cards: CreditCard[],
  installments: Installment[],
  transactions: Transaction[],
  currentMonthKey = getCurrentMonthKey()
): CardSummary[] {
  return cards.map((card) => {
    const activeInstallments = installments.filter(
      (inst) => inst.cardId === card.id && inst.paidTerms < inst.totalTerms
    );

    const remainingInstallmentPrincipal = activeInstallments.reduce((sum, inst) => {
      const remainingTerms = Math.max(0, inst.totalTerms - inst.paidTerms);
      return sum + remainingTerms * inst.monthlyAmortization;
    }, 0);

    const cardTransactions = transactions.filter(
      (tx) => tx.type === 'card_charge' && tx.sourceId === card.id
    );

    const unbilledChargesTotal = cardTransactions
      .filter((tx) => !tx.isBilled)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const currentCycleCharges = cardTransactions.filter(
      (tx) => tx.dateISO.slice(0, 7) === currentMonthKey
    );

    const installmentMyShare = activeInstallments
      .filter((inst) => !inst.isBorrowed)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersShare = activeInstallments
      .filter((inst) => inst.isBorrowed && !inst.borrowerPaidCurrentMonth)
      .reduce((sum, inst) => sum + inst.monthlyAmortization, 0);

    const installmentOthersGross = activeInstallments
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
      installmentMyShare + installmentOthersGross + chargesMyShare + chargesOthersGross;

    const monthlyDueRemaining = Math.max(0, monthlyDueGross - paidThisMonth);

    const totalUsed = Math.max(
      0,
      remainingInstallmentPrincipal + unbilledChargesTotal - paidThisMonth
    );
    const availableCredit = Math.max(0, card.totalLimit - totalUsed);
    const utilizationPct = card.totalLimit > 0 ? Math.min(100, (totalUsed / card.totalLimit) * 100) : 0;

    // Proportional reduction if partially paid toward statement
    const paymentRatio = monthlyDueGross > 0 ? monthlyDueRemaining / monthlyDueGross : 0;
    const myShareDue = Math.max(0, (installmentMyShare + chargesMyShare) * paymentRatio);
    const othersShareDue = installmentOthersShare + chargesOthersShare;

    return {
      card,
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
      cardTransactions,
    };
  });
}

export interface CutoffBreakdown {
  cycle: CutoffCycle;
  budgetAllocation: number;
  cardMyShare: number;
  cardCollectibles: number;
  recurringBillsTotal: number;
  totalMyCommitted: number;
  remainingDisposable: number;
  assignedCards: CardSummary[];
  assignedBills: RecurringBill[];
}

export function computeCutoffBreakdown(
  cycle: CutoffCycle,
  workspace: UserWorkspace,
  cardSummaries: CardSummary[],
  bills: RecurringBill[],
  currentMonthKey = getCurrentMonthKey()
): CutoffBreakdown {
  const budgetAllocation =
    workspace.salarySchedule === 'monthly'
      ? cycle === '15th'
        ? workspace.monthlySalary
        : 0
      : cycle === '15th'
        ? workspace.cutoff15Allocation
        : workspace.cutoff30Allocation;

  const assignedCards = cardSummaries.filter((c) => c.card.cutoffAssignment === cycle);

  // Also respect installment-level cutoff overrides across all cards
  let cardMyShare = 0;
  let cardCollectibles = 0;

  for (const summary of cardSummaries) {
    for (const inst of summary.activeInstallments) {
      const effectiveCycle =
        inst.cutoffOverride === 'card_default' ? summary.card.cutoffAssignment : inst.cutoffOverride;
      if (effectiveCycle !== cycle) continue;
      if (inst.isBorrowed) {
        if (!inst.borrowerPaidCurrentMonth) {
          cardCollectibles += inst.monthlyAmortization;
        }
      } else {
        cardMyShare += inst.monthlyAmortization;
      }
    }

    const cycleCharges = summary.cardTransactions.filter(
      (tx) => tx.dateISO.slice(0, 7) === currentMonthKey
    );
    for (const tx of cycleCharges) {
      const effectiveCycle = tx.cutoffCycle === 'none' ? summary.card.cutoffAssignment : tx.cutoffCycle;
      if (effectiveCycle !== cycle) continue;
      if (tx.isForSomeoneElse) {
        if (!tx.borrowerSettled) {
          cardCollectibles += tx.amount;
        }
      } else {
        cardMyShare += tx.amount;
      }
    }

    // Subtract card statement payment if card is assigned to this cycle
    if (
      summary.card.cutoffAssignment === cycle &&
      summary.card.lastStatementPaidMonth === currentMonthKey
    ) {
      cardMyShare = Math.max(0, cardMyShare - summary.card.statementPaidAmount);
    }
  }

  const assignedBills = bills.filter((b) => b.isActive && b.cutoffCycle === cycle);
  const unpaidBills = assignedBills.filter((b) => b.lastPaidMonth !== currentMonthKey);
  const recurringBillsTotal = unpaidBills.reduce((sum, b) => sum + b.amount, 0);

  const totalMyCommitted = cardMyShare + recurringBillsTotal;
  const remainingDisposable = budgetAllocation - totalMyCommitted;

  return {
    cycle,
    budgetAllocation,
    cardMyShare,
    cardCollectibles,
    recurringBillsTotal,
    totalMyCommitted,
    remainingDisposable,
    assignedCards,
    assignedBills,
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

export const BG_PRESETS: Record<
  Exclude<BgPreset, 'custom'>,
  { label: string; lightHex: string; darkHex: string; accent: string; accentDark: string }
> = {
  sand: {
    label: 'Warm Capybara Sand',
    lightHex: '#FAF7F2',
    darkHex: '#161513',
    accent: '#3F624D',
    accentDark: '#6BA37F',
  },
  sage: {
    label: 'Sage Green',
    lightHex: '#F3F7F4',
    darkHex: '#121814',
    accent: '#35604A',
    accentDark: '#6EB58A',
  },
  lavender: {
    label: 'Soft Lavender',
    lightHex: '#F6F4FA',
    darkHex: '#17141E',
    accent: '#5C4D82',
    accentDark: '#9D8CD6',
  },
  slate: {
    label: 'Midnight Slate',
    lightHex: '#F3F6FA',
    darkHex: '#0F172A',
    accent: '#2B5B84',
    accentDark: '#60A5FA',
  },
  classic: {
    label: 'Classic Neutral',
    lightHex: '#FFFFFF',
    darkHex: '#0B0C0E',
    accent: '#27302A',
    accentDark: '#7FB38E',
  },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [250, 247, 242];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [250, 247, 242];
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
      bg = mixRgb([18, 19, 22], customRgb, 0.16);
      surface = mixRgb([28, 29, 34], customRgb, 0.12);
      surfaceMuted = mixRgb([38, 39, 45], customRgb, 0.14);
      border = mixRgb([54, 56, 64], customRgb, 0.15);
      accent = '#6BA37F';
    } else {
      bg = mixRgb([252, 252, 252], customRgb, 0.18);
      surface = '#FFFFFF';
      surfaceMuted = mixRgb([244, 244, 246], customRgb, 0.16);
      border = mixRgb([224, 224, 228], customRgb, 0.22);
      accent = '#3F624D';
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
      surface = preset === 'classic' ? '#FAFAFB' : '#FFFFFF';
      surfaceMuted = mixRgb(baseRgb, [0, 0, 0], 0.04);
      border = mixRgb(baseRgb, [0, 0, 0], 0.10);
      accent = p.accent;
    }
  }

  root.style.setProperty('--capy-bg', bg);
  root.style.setProperty('--capy-surface', surface);
  root.style.setProperty('--capy-surface-muted', surfaceMuted);
  root.style.setProperty('--capy-border', border);
  root.style.setProperty('--capy-accent', accent);
  root.style.setProperty(
    '--capy-accent-soft',
    mode === 'dark' ? 'rgba(107, 163, 127, 0.16)' : 'rgba(63, 98, 77, 0.10)'
  );
}

export function exportTransactionsToCSV(transactions: Transaction[]): string {
  const headers = [
    'Date & Time',
    'Type',
    'Amount (PHP)',
    'Category',
    'Merchant',
    'Platform',
    'Payment Method',
    'Source',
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
      tx.category,
      tx.merchant,
      tx.platform,
      tx.paymentMethod,
      tx.sourceLabel,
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
