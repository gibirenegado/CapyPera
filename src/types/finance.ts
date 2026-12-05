export type SalarySchedule = 'bimonthly' | 'monthly';
export type ThemeMode = 'light' | 'dark';
export type BgPreset = 'sand' | 'sage' | 'lavender' | 'slate' | 'classic' | 'custom';
export type CutoffCycle = '15th' | '30th';
export type AccountType = 'cash' | 'ewallet' | 'bank';
export type TransactionType = 'expense' | 'income' | 'card_charge' | 'payment' | 'transfer';
export type PaymentMethod = 'cash' | 'ewallet' | 'bank' | 'credit_card' | 'spaylater' | 'lazpaylater' | 'shop_paylater' | 'cod';
export type BillCategory = 'utility' | 'housing' | 'government' | 'subscription' | 'other';
export type PautangStatus = 'unpaid' | 'partial' | 'paid';
export type InstallmentKind = 'purchase' | 'cash_advance';
export type BillingSourceType = 'card' | 'shop';
export type BillPaymentMethodType = 'account' | 'credit_card';
export type LimitScope = 'regular' | 'madness';
export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'jcb' | 'unionpay' | 'discover' | 'other';

export const CARD_NETWORKS: Array<{ value: CardNetwork; label: string; short: string }> = [
  { value: 'visa', label: 'Visa', short: 'VISA' },
  { value: 'mastercard', label: 'Mastercard', short: 'MC' },
  { value: 'amex', label: 'American Express (AMEX)', short: 'AMEX' },
  { value: 'jcb', label: 'JCB', short: 'JCB' },
  { value: 'unionpay', label: 'UnionPay', short: 'UPI' },
  { value: 'discover', label: 'Discover', short: 'DISC' },
  { value: 'other', label: 'Other / Store Card', short: 'CARD' },
];

export const INSTALLMENT_TERM_PRESETS = [3, 6, 9, 12, 18, 24, 36, 48, 60] as const;
export const BNPL_TERM_PRESETS = [1, 3, 6, 9, 12] as const;

export interface UserWorkspace {
  userId: string;
  email: string;
  displayName: string;
  salarySchedule: SalarySchedule;
  monthlySalary: number;
  cutoff15Allocation: number;
  cutoff30Allocation: number;
  themeMode: ThemeMode;
  bgPreset: BgPreset;
  customBgHex: string;
  customPlatforms: string[];
  hasSampleData: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Account {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  institution: string;
  balance: number;
  accountNumberLast4: string;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditCard {
  id: string;
  userId: string;
  bankName: string;
  cardName: string;
  cardNetwork?: CardNetwork;
  last4: string;
  totalLimit: number;
  hasMadnessLimit?: boolean;
  madnessLimit?: number;
  soaDay: number;
  dueDay: number;
  cutoffAssignment: CutoffCycle;
  statementPaidAmount: number;
  lastStatementPaidMonth: string;
  accentColor: string;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopBillingAccount {
  id: string;
  userId: string;
  platformName: string;
  hasSoaDue: boolean;
  installmentEnabled?: boolean;
  allowedInstallmentTerms?: number[];
  billingLabel: string;
  totalLimit: number;
  soaDay: number;
  dueDay: number;
  cutoffAssignment: CutoffCycle;
  statementPaidAmount: number;
  lastStatementPaidMonth: string;
  accentColor: string;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Installment {
  id: string;
  userId: string;
  cardId: string;
  billingSourceType?: BillingSourceType;
  itemName: string;
  merchant: string;
  totalAmount: number;
  monthlyAmortization: number;
  startDate: string;
  firstPaymentDate?: string;
  totalTerms: number;
  paidTerms: number;
  isBorrowed: boolean;
  borrowerName: string;
  borrowerPaidCurrentMonth: boolean;
  cutoffOverride: 'card_default' | CutoffCycle;
  installmentKind?: InstallmentKind;
  limitScope?: LimitScope;
  depositAccountId?: string;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  fee?: number;
  category: string;
  merchant: string;
  platform: string;
  paymentMethod: PaymentMethod;
  sourceId: string;
  sourceLabel: string;
  targetLabel?: string;
  limitScope?: LimitScope;
  dateISO: string;
  notes: string;
  isForSomeoneElse: boolean;
  borrowerName: string;
  borrowerSettled: boolean;
  cutoffCycle: CutoffCycle | 'none';
  isBilled: boolean;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecurringBill {
  id: string;
  userId: string;
  name: string;
  category: BillCategory;
  amount: number;
  dueDay: number;
  cutoffCycle: CutoffCycle;
  lastPaidMonth: string;
  lastPaidDate?: string;
  defaultAccountId: string;
  paymentMethodType?: BillPaymentMethodType;
  defaultCardId?: string;
  notes: string;
  isActive: boolean;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Pautang {
  id: string;
  userId: string;
  borrowerName: string;
  amountLent: number;
  amountPaid: number;
  dateLent: string;
  plannedPaymentDate: string;
  sourceAccountId: string;
  sourceLabel: string;
  notes: string;
  status: PautangStatus;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BorrowedDebt {
  id: string;
  userId: string;
  lenderName: string;
  amountBorrowed: number;
  amountRepaid: number;
  dateBorrowed: string;
  dueDate: string;
  depositAccountId: string;
  depositLabel: string;
  notes: string;
  status: PautangStatus;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExpensesSubTab = 'spend' | 'bills' | 'pautang' | 'borrowed';
export type ActiveTab = 'dashboard' | 'wallets' | 'expenses' | 'calendar' | 'settings';

export interface SplitBillParticipant {
  id: string;
  name: string;
  amount: number;
  isMe: boolean;
}

export interface SplitBillSummary {
  mode: 'equal' | 'custom';
  totalAmount: number;
  splitCount: number;
  myShare: number;
  othersShare: number;
  participants: SplitBillParticipant[];
  trackInReceivables: boolean;
}

export const DEPOSIT_SOURCES = [
  'Salary',
  'Allowance',
  'Freelance',
  'Business',
  'Bonus / 13th Month',
  'Gift',
  'Refund',
  'Other',
] as const;

export const DEFAULT_SHOPPING_PLATFORMS = [
  'TikTok Shop',
  'Shopee',
  'Lazada',
  'Pinduoduo',
  'In-Store',
] as const;

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Online Shopping',
  'Bills & Utilities',
  'Transport',
  'Health & Wellness',
  'Leisure',
  'Family & Gift',
  'Government',
  'Other',
] as const;

export const PH_EWALLETS = ['GCash', 'Maya', 'ShopeePay', 'GrabPay', 'Coins.ph', 'DiskarTech'] as const;
export const PH_BANKS = [
  'BPI',
  'BDO',
  'UnionBank',
  'SeaBank',
  'MariBank',
  'GoTyme',
  'Tonik',
  'CIMB',
  'UNO Digital Bank',
  'Metrobank',
  'RCBC',
  'Security Bank',
  'EastWest',
  'Landbank',
  'PNB',
  'Chinabank',
  'Bank of Commerce',
  'Maybank',
  'AUB',
] as const;

export const FIELD_LIMITS = {
  displayName: 80,
  accountName: 60,
  institution: 60,
  bankName: 60,
  cardName: 60,
  itemName: 100,
  merchant: 80,
  platform: 40,
  category: 40,
  notes: 240,
  borrowerName: 60,
  lenderName: 60,
  targetLabel: 80,
  billName: 80,
  billNotes: 160,
  last4: 4,
  hexPattern: /^#[0-9A-Fa-f]{6}$/,
} as const;
