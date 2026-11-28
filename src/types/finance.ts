export type SalarySchedule = 'bimonthly' | 'monthly';
export type ThemeMode = 'light' | 'dark';
export type BgPreset = 'sand' | 'sage' | 'lavender' | 'slate' | 'classic' | 'custom';
export type CutoffCycle = '15th' | '30th';
export type AccountType = 'cash' | 'ewallet' | 'bank';
export type TransactionType = 'expense' | 'income' | 'card_charge' | 'payment';
export type PaymentMethod = 'cash' | 'ewallet' | 'bank' | 'credit_card' | 'spaylater' | 'lazpaylater' | 'cod';
export type BillCategory = 'utility' | 'housing' | 'government' | 'subscription' | 'other';
export type PautangStatus = 'unpaid' | 'partial' | 'paid';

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
  last4: string;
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
  itemName: string;
  merchant: string;
  totalAmount: number;
  monthlyAmortization: number;
  startDate: string;
  totalTerms: number;
  paidTerms: number;
  isBorrowed: boolean;
  borrowerName: string;
  borrowerPaidCurrentMonth: boolean;
  cutoffOverride: 'card_default' | CutoffCycle;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: string;
  merchant: string;
  platform: string;
  paymentMethod: PaymentMethod;
  sourceId: string;
  sourceLabel: string;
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
  defaultAccountId: string;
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

export type ActiveTab = 'dashboard' | 'accounts' | 'cards' | 'calendar' | 'bills' | 'settings';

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

export const PH_EWALLETS = ['GCash', 'Maya', 'ShopeePay', 'GrabPay', 'Coins.ph'] as const;
export const PH_BANKS = ['BPI', 'BDO', 'UnionBank', 'SeaBank', 'GoTyme', 'Metrobank', 'RCBC', 'Security Bank', 'Landbank'] as const;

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
  billName: 80,
  billNotes: 160,
  last4: 4,
  hexPattern: /^#[0-9A-Fa-f]{6}$/,
} as const;
