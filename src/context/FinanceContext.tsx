import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import {
  auth,
  db,
  firebaseWebClientId,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  applyWorkspaceTheme,
  getCurrentMonthKey,
  getDefaultShopBillingPreset,
  getNowDateTimeLocal,
  getTodayISO,
} from '../lib/financeMath';
import {
  BNPL_TERM_PRESETS,
  FIELD_LIMITS,
  type Account,
  type AccountType,
  type BgPreset,
  type BillingSourceType,
  type BillPaymentMethodType,
  type BorrowedDebt,
  type CardNetwork,
  type CreditCard,
  type CutoffCycle,
  type Installment,
  type InstallmentKind,
  type LimitScope,
  type Pautang,
  type PautangStatus,
  type PaymentMethod,
  type RecurringBill,
  type SalarySchedule,
  type ShopBillingAccount,
  type SplitBillSummary,
  type ThemeMode,
  type Transaction,
  type TransactionType,
  type UserWorkspace,
} from '../types/finance';

export interface MarkBillPaidOptions {
  paymentMethodType?: BillPaymentMethodType;
  paidForMonth?: string;
  paidDateISO?: string;
  splitBill?: {
    payerName: string;
    theirShareAmount: number;
    alsoCreatePautang: boolean;
  };
}

const GUEST_STORAGE_KEY = 'capypera_guest_workspace_v1';
const THEME_CACHE_KEY = 'capypera_theme_cache_v1';

let socialLoginInitPromise: Promise<void> | null = null;

async function ensureNativeGoogleInit(): Promise<void> {
  if (!socialLoginInitPromise) {
    socialLoginInitPromise = SocialLogin.initialize({
      google: {
        webClientId: firebaseWebClientId,
        mode: 'online',
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    }).catch((err) => {
      socialLoginInitPromise = null;
      throw err;
    });
  }
  return socialLoginInitPromise;
}

interface GuestSnapshot {
  workspace: UserWorkspace;
  accounts: Account[];
  creditCards: CreditCard[];
  shopAccounts: ShopBillingAccount[];
  installments: Installment[];
  transactions: Transaction[];
  recurringBills: RecurringBill[];
  pautang: Pautang[];
  borrowedDebts: BorrowedDebt[];
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: number, min = 0, max = 100000000): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val * 100) / 100));
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function defaultWorkspace(userId: string, email: string, displayName: string): UserWorkspace {
  let cachedMode: ThemeMode = 'light';
  let cachedPreset: BgPreset = 'sand';
  let cachedHex = '#FAF7F2';
  try {
    const raw = localStorage.getItem(THEME_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.themeMode === 'dark' || parsed.themeMode === 'light') cachedMode = parsed.themeMode;
      if (parsed.bgPreset) cachedPreset = parsed.bgPreset;
      if (parsed.customBgHex && FIELD_LIMITS.hexPattern.test(parsed.customBgHex)) {
        cachedHex = parsed.customBgHex;
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    userId,
    email: clampStr(email, 256),
    displayName: clampStr(displayName || 'CapyPera User', FIELD_LIMITS.displayName) || 'CapyPera User',
    salarySchedule: 'bimonthly',
    monthlySalary: 0,
    cutoff15Allocation: 0,
    cutoff30Allocation: 0,
    themeMode: cachedMode,
    bgPreset: cachedPreset,
    customBgHex: cachedHex,
    customPlatforms: [],
    hasSampleData: false,
  };
}

function buildGuestInitialSnapshot(): GuestSnapshot {
  const userId = 'guest-local';
  return {
    workspace: defaultWorkspace(userId, 'guest@capypera.local', 'Local Workspace'),
    accounts: [],
    creditCards: [],
    shopAccounts: [],
    installments: [],
    transactions: [],
    recurringBills: [],
    pautang: [],
    borrowedDebts: [],
  };
}

export type AuthModeState = 'loading' | 'unauthenticated' | 'needs_verification' | 'authenticated' | 'guest';

interface FinanceContextValue {
  authMode: AuthModeState;
  firebaseUser: User | null;
  authError: string | null;
  clearAuthError: () => void;
  workspace: UserWorkspace;
  accounts: Account[];
  creditCards: CreditCard[];
  shopAccounts: ShopBillingAccount[];
  installments: Installment[];
  transactions: Transaction[];
  recurringBills: RecurringBill[];
  pautang: Pautang[];
  borrowedDebts: BorrowedDebt[];
  isLoadingData: boolean;

  // Auth actions
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerification: () => Promise<boolean>;
  refreshVerification: () => Promise<boolean>;
  enterGuestMode: () => void;
  logout: () => Promise<void>;

  // Workspace settings
  updateSalarySchedule: (payload: {
    salarySchedule: SalarySchedule;
    monthlySalary: number;
    cutoff15Allocation: number;
    cutoff30Allocation: number;
  }) => Promise<void>;
  updateThemeSettings: (payload: {
    themeMode: ThemeMode;
    bgPreset: BgPreset;
    customBgHex: string;
  }) => Promise<void>;
  addCustomPlatform: (platformName: string) => Promise<void>;
  removeCustomPlatform: (platformName: string) => Promise<void>;

  // Accounts
  saveAccount: (
    data: Omit<Account, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  withdrawToCashOnHand: (payload: {
    fromAccountId: string;
    toCashAccountId?: string;
    amount: number;
    fee?: number;
    notes?: string;
    dateISO?: string;
  }) => Promise<void>;
  depositMoney: (payload: {
    destinationType: AccountType;
    toAccountId?: string;
    amount: number;
    sourceOfMoney: string;
    notes?: string;
    dateISO?: string;
  }) => Promise<void>;
  confirmIncomingSalary: (payload: {
    cycleKey: string;
    cutoffCycle: CutoffCycle;
    finalAmount: number;
    toAccountId: string;
    label: string;
    notes?: string;
    dateISO?: string;
  }) => Promise<void>;
  dismissedSalaryCycles: string[];
  dismissSalaryCycle: (cycleKey: string) => void;
  snoozedNotifications: Record<string, string>;
  snoozeNotification: (notifId: string) => void;
  transferFunds: (payload: {
    fromAccountId: string;
    destinationType: 'bank' | 'ewallet' | 'external';
    toAccountId?: string;
    externalRecipient?: string;
    amount: number;
    fee?: number;
    notes?: string;
    dateISO?: string;
  }) => Promise<void>;

  // Credit Cards, Shop PayLater & Installments
  saveCreditCard: (
    data: Omit<CreditCard, 'id' | 'userId' | 'statementPaidAmount' | 'lastStatementPaidMonth' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  updateCardCutoff: (cardId: string, cutoff: CutoffCycle) => Promise<void>;
  payCreditCardStatement: (
    cardId: string,
    amount: number,
    fromAccountId: string,
    targetStatementMonth?: string
  ) => Promise<void>;
  deleteCreditCard: (id: string) => Promise<void>;

  saveShopBillingAccount: (
    data: Omit<ShopBillingAccount, 'id' | 'userId' | 'statementPaidAmount' | 'lastStatementPaidMonth' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<ShopBillingAccount>;
  ensureShopBillingAccount: (
    platformName: string,
    billingLabelOverride?: string
  ) => Promise<ShopBillingAccount>;
  updateShopCutoff: (shopId: string, cutoff: CutoffCycle) => Promise<void>;
  payShopStatement: (
    shopId: string,
    amount: number,
    fromAccountId: string,
    targetStatementMonth?: string
  ) => Promise<void>;
  deleteShopBillingAccount: (id: string) => Promise<void>;

  saveInstallment: (
    data: Omit<Installment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    options?: {
      addCashAdvanceDeposit?: boolean;
      depositAmount?: number;
      depositAccountId?: string;
    }
  ) => Promise<void>;
  advanceInstallmentTerm: (installmentId: string) => Promise<void>;
  toggleInstallmentBorrowerPaid: (installmentId: string) => Promise<void>;
  deleteInstallment: (id: string) => Promise<void>;

  // Transactions
  addTransaction: (
    data: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    options?: { alsoCreatePautang?: boolean }
  ) => Promise<void>;
  recordSplitExpense: (payload: {
    baseData: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
    split: SplitBillSummary;
  }) => Promise<void>;
  toggleTransactionBorrowerSettled: (txId: string) => Promise<void>;
  updateTransaction: (
    txId: string,
    updates: Partial<
      Pick<
        Transaction,
        | 'type'
        | 'amount'
        | 'fee'
        | 'category'
        | 'merchant'
        | 'platform'
        | 'paymentMethod'
        | 'sourceId'
        | 'sourceLabel'
        | 'targetLabel'
        | 'limitScope'
        | 'dateISO'
        | 'notes'
        | 'isForSomeoneElse'
        | 'borrowerName'
        | 'borrowerSettled'
        | 'cutoffCycle'
        | 'isBilled'
      >
    >
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  // Recurring Bills
  saveRecurringBill: (
    data: Omit<RecurringBill, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  markBillPaid: (
    billId: string,
    sourceId: string,
    finalAmount?: number,
    options?: MarkBillPaidOptions
  ) => Promise<void>;
  deleteRecurringBill: (id: string) => Promise<void>;

  // Pautang
  addPautang: (
    data: Omit<Pautang, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    deductFromAccount: boolean
  ) => Promise<void>;
  recordPautangPayment: (pautangId: string, paymentAmount: number, toAccountId: string) => Promise<void>;
  deletePautang: (id: string) => Promise<void>;

  // Borrowed Money (Utang Payable)
  addBorrowedDebt: (
    data: Omit<BorrowedDebt, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    addToAccount: boolean
  ) => Promise<void>;
  recordBorrowedRepayment: (debtId: string, repaymentAmount: number, fromAccountId: string) => Promise<void>;
  deleteBorrowedDebt: (id: string) => Promise<void>;

  // Full Reset Control
  resetAllData: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authMode, setAuthMode] = useState<AuthModeState>('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const [workspace, setWorkspace] = useState<UserWorkspace>(() =>
    defaultWorkspace('guest-local', '', 'CapyPera')
  );
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [shopAccounts, setShopAccounts] = useState<ShopBillingAccount[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>([]);
  const [pautang, setPautang] = useState<Pautang[]>([]);
  const [borrowedDebts, setBorrowedDebts] = useState<BorrowedDebt[]>([]);
  const [dismissedSalaryCycles, setDismissedSalaryCycles] = useState<string[]>([]);
  const [snoozedNotifications, setSnoozedNotifications] = useState<Record<string, string>>({});

  // Apply theme whenever workspace theme settings change
  useEffect(() => {
    applyWorkspaceTheme(workspace.themeMode, workspace.bgPreset, workspace.customBgHex);
    try {
      localStorage.setItem(
        THEME_CACHE_KEY,
        JSON.stringify({
          themeMode: workspace.themeMode,
          bgPreset: workspace.bgPreset,
          customBgHex: workspace.customBgHex,
        })
      );
    } catch {
      // ignore
    }
  }, [workspace.themeMode, workspace.bgPreset, workspace.customBgHex]);

  // Persist guest snapshot whenever guest mode mutates
  const persistGuest = useCallback((next: GuestSnapshot) => {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const loadGuestSnapshot = useCallback((): GuestSnapshot => {
    try {
      const raw = localStorage.getItem(GUEST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GuestSnapshot;
        if (parsed && parsed.workspace && Array.isArray(parsed.accounts)) {
          return {
            ...parsed,
            shopAccounts: Array.isArray(parsed.shopAccounts) ? parsed.shopAccounts : [],
            borrowedDebts: Array.isArray(parsed.borrowedDebts) ? parsed.borrowedDebts : [],
          };
        }
      }
    } catch {
      // fallback to fresh sample
    }
    const fresh = buildGuestInitialSnapshot();
    persistGuest(fresh);
    return fresh;
  }, [persistGuest]);

  const enterGuestMode = useCallback(() => {
    setAuthError(null);
    const snap = loadGuestSnapshot();
    setWorkspace(snap.workspace);
    setAccounts(snap.accounts);
    setCreditCards(snap.creditCards);
    setShopAccounts(snap.shopAccounts || []);
    setInstallments(snap.installments);
    setTransactions(snap.transactions);
    setRecurringBills(snap.recurringBills);
    setPautang(snap.pautang);
    setBorrowedDebts(snap.borrowedDebts || []);
    setAuthMode('guest');
  }, [loadGuestSnapshot]);

  // Listen to Firebase Auth state
  useEffect(() => {
    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAuthMode((prev) => (prev === 'guest' ? 'guest' : 'unauthenticated'));
        return;
      }
      if (!user.emailVerified) {
        setAuthMode('needs_verification');
        return;
      }
      setAuthMode('authenticated');
    });
    return () => unsub();
  }, []);

  // Attach Firestore real-time listeners when authenticated
  useEffect(() => {
    if (authMode !== 'authenticated' || !firebaseUser) return;

    const uid = firebaseUser.uid;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const initAndSubscribe = async () => {
      setIsLoadingData(true);
      const userRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const initial = defaultWorkspace(
            uid,
            firebaseUser.email || '',
            firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'CapyPera User'
          );
          await setDoc(userRef, {
            ...initial,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }

      if (cancelled) return;

      unsubs.push(
        onSnapshot(
          userRef,
          (docSnap) => {
            if (docSnap.exists()) {
              setWorkspace(docSnap.data() as UserWorkspace);
            }
            setIsLoadingData(false);
          },
          (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'accounts'), where('userId', '==', uid)),
          (snap) => {
            setAccounts(snap.docs.map((d) => ({ ...(d.data() as Omit<Account, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/accounts`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'creditCards'), where('userId', '==', uid)),
          (snap) => {
            setCreditCards(snap.docs.map((d) => ({ ...(d.data() as Omit<CreditCard, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/creditCards`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'shopAccounts'), where('userId', '==', uid)),
          (snap) => {
            setShopAccounts(snap.docs.map((d) => ({ ...(d.data() as Omit<ShopBillingAccount, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/shopAccounts`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'installments'), where('userId', '==', uid)),
          (snap) => {
            setInstallments(snap.docs.map((d) => ({ ...(d.data() as Omit<Installment, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/installments`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid)),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Transaction, 'id'>), id: d.id }));
            list.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
            setTransactions(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'recurringBills'), where('userId', '==', uid)),
          (snap) => {
            setRecurringBills(snap.docs.map((d) => ({ ...(d.data() as Omit<RecurringBill, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/recurringBills`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'pautang'), where('userId', '==', uid)),
          (snap) => {
            setPautang(snap.docs.map((d) => ({ ...(d.data() as Omit<Pautang, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/pautang`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'borrowedDebts'), where('userId', '==', uid)),
          (snap) => {
            setBorrowedDebts(snap.docs.map((d) => ({ ...(d.data() as Omit<BorrowedDebt, 'id'>), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/borrowedDebts`)
        )
      );
    };

    initAndSubscribe();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [authMode, firebaseUser]);

  // Helper to sync guest state
  const updateGuestState = useCallback(
    (updater: (prev: GuestSnapshot) => GuestSnapshot) => {
      const next = updater({
        workspace,
        accounts,
        creditCards,
        shopAccounts,
        installments,
        transactions,
        recurringBills,
        pautang,
        borrowedDebts,
      });
      setWorkspace(next.workspace);
      setAccounts(next.accounts);
      setCreditCards(next.creditCards);
      setShopAccounts(next.shopAccounts);
      setInstallments(next.installments);
      setTransactions(next.transactions);
      setRecurringBills(next.recurringBills);
      setPautang(next.pautang);
      setBorrowedDebts(next.borrowedDebts);
      persistGuest(next);
    },
    [
      workspace,
      accounts,
      creditCards,
      shopAccounts,
      installments,
      transactions,
      recurringBills,
      pautang,
      borrowedDebts,
      persistGuest,
    ]
  );

  // Auth methods
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      if (Capacitor.isNativePlatform()) {
        await ensureNativeGoogleInit();
        const res = await SocialLogin.login({
          provider: 'google',
          options: {
            style: 'bottom',
            filterByAuthorizedAccounts: false,
          },
        });
        const idToken = res.result && 'idToken' in res.result ? res.result.idToken : null;
        if (!idToken) {
          throw new Error('Google One-Tap did not return an ID token. Please try again.');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
        return;
      }

      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';

      if (code === 'USER_CANCELLED' || /cancell?ed|dismissed|12501/i.test(msg)) {
        return;
      }

      if (msg.includes('28444') || /developer console is not set up correctly/i.test(msg)) {
        setAuthError(
          'Google One-Tap needs your Android app (com.capypera.app) and APK SHA-1 fingerprint added in Firebase Console → Project Settings.'
        );
        return;
      }

      setAuthError(msg);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or Guest Preview for now.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
      }
    }
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: clampStr(displayName, FIELD_LIMITS.displayName) });
      }
      await sendEmailVerification(cred.user);
      setAuthMode('needs_verification');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setAuthError(
          'Email/Password sign-up is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or Guest Preview for now.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Account creation failed.');
      }
    }
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not resend verification email.');
      return false;
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        setFirebaseUser({ ...auth.currentUser });
        setAuthMode('authenticated');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    if (authMode === 'guest') {
      setAuthMode('unauthenticated');
      return;
    }
    await signOut(auth);
    if (Capacitor.isNativePlatform()) {
      await ensureNativeGoogleInit()
        .then(() => SocialLogin.logout({ provider: 'google' }))
        .catch(() => {});
    }
    setAccounts([]);
    setCreditCards([]);
    setShopAccounts([]);
    setInstallments([]);
    setTransactions([]);
    setRecurringBills([]);
    setPautang([]);
    setBorrowedDebts([]);
    setAuthMode('unauthenticated');
  }, [authMode]);

  const isCloud = authMode === 'authenticated' && !!firebaseUser;
  const uid = isCloud && firebaseUser ? firebaseUser.uid : 'guest-local';

  // Workspace Settings
  const updateSalarySchedule = useCallback<FinanceContextValue['updateSalarySchedule']>(
    async (payload) => {
      const clean = {
        salarySchedule: payload.salarySchedule,
        monthlySalary: clampNum(payload.monthlySalary),
        cutoff15Allocation: clampNum(payload.cutoff15Allocation),
        cutoff30Allocation: clampNum(payload.cutoff30Allocation),
      };
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          workspace: { ...prev.workspace, ...clean },
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), { ...clean, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const updateThemeSettings = useCallback<FinanceContextValue['updateThemeSettings']>(
    async (payload) => {
      const safeHex = FIELD_LIMITS.hexPattern.test(payload.customBgHex)
        ? payload.customBgHex
        : '#FAF7F2';
      const clean = {
        themeMode: payload.themeMode,
        bgPreset: payload.bgPreset,
        customBgHex: safeHex,
      };
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          workspace: { ...prev.workspace, ...clean },
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), { ...clean, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const addCustomPlatform = useCallback<FinanceContextValue['addCustomPlatform']>(
    async (platformName) => {
      const clean = clampStr(platformName, FIELD_LIMITS.platform);
      if (!clean) return;
      const existing = workspace.customPlatforms || [];
      if (existing.includes(clean) || existing.length >= 10) return;
      const next = [...existing, clean];
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          workspace: { ...prev.workspace, customPlatforms: next },
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), { customPlatforms: next, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [isCloud, uid, workspace.customPlatforms, updateGuestState]
  );

  const removeCustomPlatform = useCallback<FinanceContextValue['removeCustomPlatform']>(
    async (platformName) => {
      const next = (workspace.customPlatforms || []).filter((p) => p !== platformName);
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          workspace: { ...prev.workspace, customPlatforms: next },
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), { customPlatforms: next, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [isCloud, uid, workspace.customPlatforms, updateGuestState]
  );

  // Accounts
  const saveAccount = useCallback<FinanceContextValue['saveAccount']>(
    async (data, existingId) => {
      const clean = {
        name: clampStr(data.name, FIELD_LIMITS.accountName) || 'Account',
        type: data.type,
        institution: clampStr(data.institution, FIELD_LIMITS.institution),
        balance: clampNum(data.balance, -100000000, 1000000000),
        accountNumberLast4: clampStr(data.accountNumberLast4, FIELD_LIMITS.last4),
      };
      if (!isCloud) {
        updateGuestState((prev) => {
          if (existingId) {
            return {
              ...prev,
              accounts: prev.accounts.map((a) => (a.id === existingId ? { ...a, ...clean } : a)),
            };
          }
          const created: Account = {
            id: generateId('acc'),
            userId: uid,
            ...clean,
            isSample: false,
          };
          return { ...prev, accounts: [...prev.accounts, created] };
        });
        return;
      }
      const id = existingId || generateId('acc');
      const path = `users/${uid}/accounts/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'accounts', id), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'accounts', id), {
            userId: uid,
            ...clean,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const deleteAccount = useCallback<FinanceContextValue['deleteAccount']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'accounts', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/accounts/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const withdrawToCashOnHand = useCallback<FinanceContextValue['withdrawToCashOnHand']>(
    async ({ fromAccountId, toCashAccountId, amount, fee, notes, dateISO }) => {
      const fromAcc = accounts.find(
        (a) => a.id === fromAccountId && (a.type === 'ewallet' || a.type === 'bank')
      );
      const safeAmt = clampNum(amount, 0.01);
      const safeFee = clampNum(fee ?? 0, 0);
      const totalDeducted = clampNum(safeAmt + safeFee, 0.01);
      if (!fromAcc || !Number.isFinite(amount) || amount <= 0) return;

      const existingCash =
        (toCashAccountId
          ? accounts.find((a) => a.id === toCashAccountId && a.type === 'cash')
          : undefined) || accounts.find((a) => a.type === 'cash');

      const cashAccId = existingCash ? existingCash.id : generateId('acc');
      const cashLabel = existingCash ? existingCash.name : 'Cash on Hand';
      const cleanDateISO = clampStr(dateISO, 25) || getNowDateTimeLocal();
      const feeSuffix = safeFee > 0 ? ` (ATM/Transfer fee ₱${safeFee.toFixed(2)})` : '';
      const cleanNotes = clampStr(
        notes?.trim()
          ? `${notes.trim()}${safeFee > 0 ? ` · Fee ₱${safeFee.toFixed(2)}` : ''}`
          : `Withdrawn from ${fromAcc.name} to ${cashLabel}${feeSuffix}`,
        FIELD_LIMITS.notes
      );
      const txId = generateId('tx');

      if (!isCloud) {
        updateGuestState((prev) => {
          const updatedAccounts = prev.accounts.map((a) => {
            if (a.id === fromAcc.id) {
              return { ...a, balance: clampNum(a.balance - totalDeducted, -100000000, 1000000000) };
            }
            if (existingCash && a.id === existingCash.id) {
              return { ...a, balance: clampNum(a.balance + safeAmt, -100000000, 1000000000) };
            }
            return a;
          });

          const nextAccounts = existingCash
            ? updatedAccounts
            : [
                ...updatedAccounts,
                {
                  id: cashAccId,
                  userId: uid,
                  name: 'Cash on Hand',
                  type: 'cash' as const,
                  institution: 'Physical Cash',
                  balance: safeAmt,
                  accountNumberLast4: '',
                  isSample: false,
                },
              ];

          const createdTx: Transaction = {
            id: txId,
            userId: uid,
            type: 'payment',
            amount: safeAmt,
            ...(safeFee > 0 ? { fee: safeFee } : {}),
            category: 'Cash Withdrawal',
            merchant: clampStr(`Withdraw to ${cashLabel}`, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod: fromAcc.type === 'ewallet' ? 'ewallet' : 'bank',
            sourceId: fromAcc.id,
            sourceLabel: clampStr(fromAcc.name, 60),
            targetLabel: clampStr(cashLabel, FIELD_LIMITS.targetLabel),
            dateISO: cleanDateISO,
            notes: cleanNotes,
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: 'none',
            isBilled: false,
            isSample: false,
          };

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [createdTx, ...prev.transactions].sort((a, b) =>
              b.dateISO.localeCompare(a.dateISO)
            ),
          };
        });
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'accounts', fromAcc.id), {
          balance: clampNum(fromAcc.balance - totalDeducted, -100000000, 1000000000),
          updatedAt: serverTimestamp(),
        });

        if (existingCash) {
          batch.update(doc(db, 'users', uid, 'accounts', existingCash.id), {
            balance: clampNum(existingCash.balance + safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'users', uid, 'accounts', cashAccId), {
            userId: uid,
            name: 'Cash on Hand',
            type: 'cash',
            institution: 'Physical Cash',
            balance: safeAmt,
            accountNumberLast4: '',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'payment',
          amount: safeAmt,
          ...(safeFee > 0 ? { fee: safeFee } : {}),
          category: 'Cash Withdrawal',
          merchant: clampStr(`Withdraw to ${cashLabel}`, FIELD_LIMITS.merchant),
          platform: 'In-Store',
          paymentMethod: fromAcc.type === 'ewallet' ? 'ewallet' : 'bank',
          sourceId: fromAcc.id,
          sourceLabel: clampStr(fromAcc.name, 60),
          targetLabel: clampStr(cashLabel, FIELD_LIMITS.targetLabel),
          dateISO: cleanDateISO,
          notes: cleanNotes,
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle: 'none',
          isBilled: false,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts/${fromAcc.id}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const depositMoney = useCallback<FinanceContextValue['depositMoney']>(
    async ({ destinationType, toAccountId, amount, sourceOfMoney, notes, dateISO }) => {
      const safeAmt = clampNum(amount, 0.01);
      if (!Number.isFinite(amount) || amount <= 0) return;

      const matchedAcc =
        (toAccountId ? accounts.find((a) => a.id === toAccountId) : undefined) ||
        accounts.find((a) => a.type === destinationType);

      if (!matchedAcc && destinationType !== 'cash') return;

      const targetId = matchedAcc ? matchedAcc.id : generateId('acc');
      const targetLabel = matchedAcc ? matchedAcc.name : 'Cash on Hand';
      const cleanSource = clampStr(sourceOfMoney, FIELD_LIMITS.merchant) || 'Deposit';
      const cleanDateISO = clampStr(dateISO, 25) || getNowDateTimeLocal();
      const cleanNotes = clampStr(
        notes?.trim() ? notes : `Deposited from ${cleanSource} to ${targetLabel}`,
        FIELD_LIMITS.notes
      );
      const txId = generateId('tx');

      if (!isCloud) {
        updateGuestState((prev) => {
          const nextAccounts = matchedAcc
            ? prev.accounts.map((a) =>
                a.id === matchedAcc.id
                  ? { ...a, balance: clampNum(a.balance + safeAmt, -100000000, 1000000000) }
                  : a
              )
            : [
                ...prev.accounts,
                {
                  id: targetId,
                  userId: uid,
                  name: 'Cash on Hand',
                  type: 'cash' as const,
                  institution: 'Physical Cash',
                  balance: safeAmt,
                  accountNumberLast4: '',
                  isSample: false,
                },
              ];

          const createdTx: Transaction = {
            id: txId,
            userId: uid,
            type: 'income',
            amount: safeAmt,
            category: 'Deposit',
            merchant: cleanSource,
            platform: 'In-Store',
            paymentMethod: destinationType,
            sourceId: targetId,
            sourceLabel: clampStr(targetLabel, 60),
            dateISO: cleanDateISO,
            notes: cleanNotes,
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: 'none',
            isBilled: false,
            isSample: false,
          };

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [createdTx, ...prev.transactions].sort((a, b) =>
              b.dateISO.localeCompare(a.dateISO)
            ),
          };
        });
        return;
      }

      try {
        const batch = writeBatch(db);
        if (matchedAcc) {
          batch.update(doc(db, 'users', uid, 'accounts', matchedAcc.id), {
            balance: clampNum(matchedAcc.balance + safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'users', uid, 'accounts', targetId), {
            userId: uid,
            name: 'Cash on Hand',
            type: 'cash',
            institution: 'Physical Cash',
            balance: safeAmt,
            accountNumberLast4: '',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'income',
          amount: safeAmt,
          category: 'Deposit',
          merchant: cleanSource,
          platform: 'In-Store',
          paymentMethod: destinationType,
          sourceId: targetId,
          sourceLabel: clampStr(targetLabel, 60),
          dateISO: cleanDateISO,
          notes: cleanNotes,
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle: 'none',
          isBilled: false,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts/${targetId}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const dismissSalaryCycle = useCallback(
    (cycleKey: string) => {
      setDismissedSalaryCycles((prev) => {
        if (prev.includes(cycleKey)) return prev;
        const next = [...prev, cycleKey].slice(-24);
        try {
          localStorage.setItem(`capypera_dismissed_salary_${uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [uid]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`capypera_dismissed_salary_${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedSalaryCycles(parsed.filter((v): v is string => typeof v === 'string'));
          return;
        }
      }
    } catch {
      // ignore
    }
    setDismissedSalaryCycles([]);
  }, [uid]);

  const snoozeNotification = useCallback(
    (notifId: string) => {
      const today = getTodayISO();
      setSnoozedNotifications((prev) => {
        const next: Record<string, string> = {};
        for (const [key, day] of Object.entries(prev)) {
          if (day === today) next[key] = day;
        }
        next[notifId] = today;
        try {
          localStorage.setItem(`capypera_snoozed_notifs_${uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [uid]
  );

  useEffect(() => {
    const syncSnoozedForToday = () => {
      const today = getTodayISO();
      try {
        const raw = localStorage.getItem(`capypera_snoozed_notifs_${uid}`);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            const activeToday: Record<string, string> = {};
            for (const [k, v] of Object.entries(parsed)) {
              if (v === today) activeToday[k] = today;
            }
            setSnoozedNotifications(activeToday);
            if (Object.keys(activeToday).length !== Object.keys(parsed).length) {
              localStorage.setItem(`capypera_snoozed_notifs_${uid}`, JSON.stringify(activeToday));
            }
            return;
          }
        }
      } catch {
        // ignore
      }
      setSnoozedNotifications({});
    };

    syncSnoozedForToday();
    const onFocus = () => syncSnoozedForToday();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncSnoozedForToday();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [uid]);

  const confirmIncomingSalary = useCallback<FinanceContextValue['confirmIncomingSalary']>(
    async ({ cycleKey, cutoffCycle, finalAmount, toAccountId, label, notes, dateISO }) => {
      const safeAmt = clampNum(finalAmount, 0.01);
      if (!Number.isFinite(finalAmount) || finalAmount <= 0) return;

      const matchedAcc =
        (toAccountId ? accounts.find((a) => a.id === toAccountId) : undefined) || accounts[0];
      const targetId = matchedAcc ? matchedAcc.id : generateId('acc');
      const targetLabel = matchedAcc ? matchedAcc.name : 'Cash on Hand';
      const destinationType: AccountType = matchedAcc ? matchedAcc.type : 'cash';
      const cleanDateISO = clampStr(dateISO, 25) || getNowDateTimeLocal();
      const tag = `[SalaryCycle:${cycleKey}]`;
      const userNote = notes?.trim() ? `${notes.trim()} · ` : '';
      const cleanNotes = clampStr(`${userNote}${label} confirmed ${tag}`, FIELD_LIMITS.notes);
      const txId = generateId('tx');

      if (!isCloud) {
        updateGuestState((prev) => {
          const nextAccounts = matchedAcc
            ? prev.accounts.map((a) =>
                a.id === matchedAcc.id
                  ? { ...a, balance: clampNum(a.balance + safeAmt, -100000000, 1000000000) }
                  : a
              )
            : [
                ...prev.accounts,
                {
                  id: targetId,
                  userId: uid,
                  name: 'Cash on Hand',
                  type: 'cash' as const,
                  institution: 'Physical Cash',
                  balance: safeAmt,
                  accountNumberLast4: '',
                  isSample: false,
                },
              ];

          const createdTx: Transaction = {
            id: txId,
            userId: uid,
            type: 'income',
            amount: safeAmt,
            category: 'Salary',
            merchant: clampStr(label, FIELD_LIMITS.merchant) || 'Salary',
            platform: 'Salary Confirmation',
            paymentMethod: destinationType,
            sourceId: targetId,
            sourceLabel: clampStr(targetLabel, 60),
            dateISO: cleanDateISO,
            notes: cleanNotes,
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle,
            isBilled: false,
            isSample: false,
          };

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [createdTx, ...prev.transactions].sort((a, b) =>
              b.dateISO.localeCompare(a.dateISO)
            ),
          };
        });
        return;
      }

      try {
        const batch = writeBatch(db);
        if (matchedAcc) {
          batch.update(doc(db, 'users', uid, 'accounts', matchedAcc.id), {
            balance: clampNum(matchedAcc.balance + safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'users', uid, 'accounts', targetId), {
            userId: uid,
            name: 'Cash on Hand',
            type: 'cash',
            institution: 'Physical Cash',
            balance: safeAmt,
            accountNumberLast4: '',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'income',
          amount: safeAmt,
          category: 'Salary',
          merchant: clampStr(label, FIELD_LIMITS.merchant) || 'Salary',
          platform: 'Salary Confirmation',
          paymentMethod: destinationType,
          sourceId: targetId,
          sourceLabel: clampStr(targetLabel, 60),
          dateISO: cleanDateISO,
          notes: cleanNotes,
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle,
          isBilled: false,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts/${targetId}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const transferFunds = useCallback<FinanceContextValue['transferFunds']>(
    async ({ fromAccountId, destinationType, toAccountId, externalRecipient, amount, fee, notes, dateISO }) => {
      const fromAcc = accounts.find((a) => a.id === fromAccountId);
      const safeAmt = clampNum(amount, 0.01);
      const safeFee = clampNum(fee ?? 0, 0);
      const totalDeducted = clampNum(safeAmt + safeFee, 0.01);
      if (!fromAcc || !Number.isFinite(amount) || amount <= 0) return;

      const toAcc =
        destinationType !== 'external' && toAccountId
          ? accounts.find((a) => a.id === toAccountId && a.id !== fromAcc.id)
          : undefined;
      if (destinationType !== 'external' && !toAcc) return;

      const recipientLabel =
        destinationType === 'external'
          ? clampStr(externalRecipient, FIELD_LIMITS.targetLabel) || 'External Recipient'
          : clampStr(toAcc!.name, FIELD_LIMITS.targetLabel);

      const cleanDateISO = clampStr(dateISO, 25) || getNowDateTimeLocal();
      const feePart = safeFee > 0 ? ` · Fee ₱${safeFee.toFixed(2)}` : '';
      const cleanNotes = clampStr(
        notes?.trim()
          ? `${notes.trim()}${feePart}`
          : `Transfer from ${fromAcc.name} to ${recipientLabel}${feePart}`,
        FIELD_LIMITS.notes
      );
      const txId = generateId('tx');

      if (!isCloud) {
        updateGuestState((prev) => {
          const nextAccounts = prev.accounts.map((a) => {
            if (a.id === fromAcc.id) {
              return { ...a, balance: clampNum(a.balance - totalDeducted, -100000000, 1000000000) };
            }
            if (toAcc && a.id === toAcc.id) {
              return { ...a, balance: clampNum(a.balance + safeAmt, -100000000, 1000000000) };
            }
            return a;
          });

          const createdTx: Transaction = {
            id: txId,
            userId: uid,
            type: 'transfer',
            amount: safeAmt,
            ...(safeFee > 0 ? { fee: safeFee } : {}),
            category: 'Fund Transfer',
            merchant: clampStr(recipientLabel, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod: fromAcc.type,
            sourceId: fromAcc.id,
            sourceLabel: clampStr(fromAcc.name, 60),
            targetLabel: recipientLabel,
            dateISO: cleanDateISO,
            notes: cleanNotes,
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: 'none',
            isBilled: false,
            isSample: false,
          };

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [createdTx, ...prev.transactions].sort((a, b) =>
              b.dateISO.localeCompare(a.dateISO)
            ),
          };
        });
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'accounts', fromAcc.id), {
          balance: clampNum(fromAcc.balance - totalDeducted, -100000000, 1000000000),
          updatedAt: serverTimestamp(),
        });
        if (toAcc) {
          batch.update(doc(db, 'users', uid, 'accounts', toAcc.id), {
            balance: clampNum(toAcc.balance + safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'transfer',
          amount: safeAmt,
          ...(safeFee > 0 ? { fee: safeFee } : {}),
          category: 'Fund Transfer',
          merchant: clampStr(recipientLabel, FIELD_LIMITS.merchant),
          platform: 'In-Store',
          paymentMethod: fromAcc.type,
          sourceId: fromAcc.id,
          sourceLabel: clampStr(fromAcc.name, 60),
          targetLabel: recipientLabel,
          dateISO: cleanDateISO,
          notes: cleanNotes,
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle: 'none',
          isBilled: false,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts/${fromAcc.id}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  // Credit Cards
  const saveCreditCard = useCallback<FinanceContextValue['saveCreditCard']>(
    async (data, existingId) => {
      const hasMadness = Boolean(data.hasMadnessLimit);
      const madnessLimit = hasMadness ? clampNum(data.madnessLimit ?? 0) : 0;
      const allowedNetworks: CardNetwork[] = ['visa', 'mastercard', 'amex', 'jcb', 'unionpay', 'discover', 'other'];
      const cardNetwork: CardNetwork =
        data.cardNetwork && allowedNetworks.includes(data.cardNetwork) ? data.cardNetwork : 'visa';
      const clean = {
        bankName: clampStr(data.bankName, FIELD_LIMITS.bankName) || 'Bank',
        cardName: clampStr(data.cardName, FIELD_LIMITS.cardName) || 'Card',
        cardNetwork,
        last4: clampStr(data.last4, FIELD_LIMITS.last4),
        totalLimit: clampNum(data.totalLimit),
        hasMadnessLimit: hasMadness,
        madnessLimit,
        soaDay: Math.min(31, Math.max(1, Math.round(data.soaDay))),
        dueDay: Math.min(31, Math.max(1, Math.round(data.dueDay))),
        cutoffAssignment: data.cutoffAssignment,
        accentColor: clampStr(data.accentColor || '#3F624D', 20) || '#3F624D',
      };
      if (!isCloud) {
        updateGuestState((prev) => {
          if (existingId) {
            return {
              ...prev,
              creditCards: prev.creditCards.map((c) => (c.id === existingId ? { ...c, ...clean } : c)),
            };
          }
          const created: CreditCard = {
            id: generateId('cc'),
            userId: uid,
            ...clean,
            statementPaidAmount: 0,
            lastStatementPaidMonth: '',
            isSample: false,
          };
          return { ...prev, creditCards: [...prev.creditCards, created] };
        });
        return;
      }
      const id = existingId || generateId('cc');
      const path = `users/${uid}/creditCards/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'creditCards', id), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'creditCards', id), {
            userId: uid,
            ...clean,
            statementPaidAmount: 0,
            lastStatementPaidMonth: '',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const updateCardCutoff = useCallback<FinanceContextValue['updateCardCutoff']>(
    async (cardId, cutoff) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          creditCards: prev.creditCards.map((c) =>
            c.id === cardId ? { ...c, cutoffAssignment: cutoff } : c
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid, 'creditCards', cardId), {
          cutoffAssignment: cutoff,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/creditCards/${cardId}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const payCreditCardStatement = useCallback<FinanceContextValue['payCreditCardStatement']>(
    async (cardId, amount, fromAccountId, targetStatementMonth) => {
      const card = creditCards.find((c) => c.id === cardId);
      const account = fromAccountId ? accounts.find((a) => a.id === fromAccountId) : undefined;
      if (!card || amount < 0) return;
      const statementMonth = clampStr(targetStatementMonth, 7) || getCurrentMonthKey();
      const prevPaid = card.lastStatementPaidMonth === statementMonth ? card.statementPaidAmount : 0;
      const safeAmt = clampNum(amount);
      const nextPaid = clampNum(prevPaid + safeAmt);
      const txId = generateId('tx');
      const nowISO = `${getTodayISO()}T12:00`;
      const sourceLabel = account?.name || 'Marked Paid (External)';

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          creditCards: prev.creditCards.map((c) =>
            c.id === cardId
              ? { ...c, statementPaidAmount: nextPaid, lastStatementPaidMonth: statementMonth }
              : c
          ),
          accounts:
            account && safeAmt > 0
              ? prev.accounts.map((a) =>
                  a.id === account.id
                    ? { ...a, balance: clampNum(a.balance - safeAmt, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          transactions:
            safeAmt >= 0.01
              ? [
                  {
                    id: txId,
                    userId: uid,
                    type: 'payment',
                    amount: safeAmt,
                    category: 'Credit Card Payment',
                    merchant: `${card.bankName} ${card.cardName}`,
                    platform: 'In-Store',
                    paymentMethod:
                      account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
                    sourceId: account?.id || '',
                    sourceLabel,
                    dateISO: nowISO,
                    notes: `Card statement payment (${statementMonth} SOA) from ${sourceLabel}`,
                    isForSomeoneElse: false,
                    borrowerName: '',
                    borrowerSettled: false,
                    cutoffCycle: card.cutoffAssignment,
                    isBilled: true,
                    isSample: false,
                  },
                  ...prev.transactions,
                ]
              : prev.transactions,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'creditCards', cardId), {
          statementPaidAmount: nextPaid,
          lastStatementPaidMonth: statementMonth,
          updatedAt: serverTimestamp(),
        });
        if (account && safeAmt > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', account.id), {
            balance: clampNum(account.balance - safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (safeAmt >= 0.01) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            userId: uid,
            type: 'payment',
            amount: safeAmt,
            category: 'Credit Card Payment',
            merchant: clampStr(`${card.bankName} ${card.cardName}`, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod:
              account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
            sourceId: account?.id || '',
            sourceLabel: clampStr(sourceLabel, 60),
            dateISO: nowISO,
            notes: clampStr(`Card statement payment (${statementMonth} SOA) from ${sourceLabel}`, FIELD_LIMITS.notes),
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: card.cutoffAssignment,
            isBilled: true,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/creditCards/${cardId}`);
      }
    },
    [creditCards, accounts, isCloud, uid, updateGuestState]
  );

  const deleteCreditCard = useCallback<FinanceContextValue['deleteCreditCard']>(
    async (id) => {
      const linkedInstallments = installments.filter((i) => i.cardId === id);
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          creditCards: prev.creditCards.filter((c) => c.id !== id),
          installments: prev.installments.filter((i) => i.cardId !== id),
        }));
        return;
      }
      try {
        const batch = writeBatch(db);
        for (const inst of linkedInstallments) {
          batch.delete(doc(db, 'users', uid, 'installments', inst.id));
        }
        batch.delete(doc(db, 'users', uid, 'creditCards', id));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/creditCards/${id}`);
      }
    },
    [installments, isCloud, uid, updateGuestState]
  );

  // Online Shop Billing (SPayLater / LazPayLater / TikTok PayLater / Custom Shop SOA)
  const saveShopBillingAccount = useCallback<FinanceContextValue['saveShopBillingAccount']>(
    async (data, existingId) => {
      const cleanPlatform = clampStr(data.platformName, FIELD_LIMITS.platform) || 'Shop';
      const preset = getDefaultShopBillingPreset(cleanPlatform);
      const installmentEnabled = Boolean(data.installmentEnabled);
      const rawTerms = Array.isArray(data.allowedInstallmentTerms)
        ? data.allowedInstallmentTerms
            .map((t) => Math.round(Number(t)))
            .filter((t) => Number.isFinite(t) && t >= 1 && t <= 60)
        : [];
      const uniqueTerms = Array.from(new Set(rawTerms)).sort((a, b) => a - b).slice(0, 10);
      const allowedInstallmentTerms = installmentEnabled
        ? uniqueTerms.length > 0
          ? uniqueTerms
          : [...BNPL_TERM_PRESETS]
        : [];
      const clean = {
        platformName: cleanPlatform,
        hasSoaDue: Boolean(data.hasSoaDue),
        installmentEnabled,
        allowedInstallmentTerms,
        billingLabel: clampStr(data.billingLabel, FIELD_LIMITS.platform) || preset.billingLabel,
        totalLimit: clampNum(data.totalLimit),
        soaDay: Math.min(31, Math.max(1, Math.round(data.soaDay))),
        dueDay: Math.min(31, Math.max(1, Math.round(data.dueDay))),
        cutoffAssignment: data.cutoffAssignment,
        accentColor: clampStr(data.accentColor || preset.accentColor, 20) || preset.accentColor,
      };
      const existing = existingId
        ? shopAccounts.find((s) => s.id === existingId)
        : shopAccounts.find((s) => s.platformName.trim().toLowerCase() === cleanPlatform.toLowerCase());
      const id = existing?.id || existingId || generateId('shop');
      const resultObj: ShopBillingAccount = {
        id,
        userId: uid,
        ...clean,
        statementPaidAmount: existing?.statementPaidAmount ?? 0,
        lastStatementPaidMonth: existing?.lastStatementPaidMonth ?? '',
        isSample: existing?.isSample ?? false,
      };

      if (!isCloud) {
        updateGuestState((prev) => {
          const existsInPrev = prev.shopAccounts.some((s) => s.id === id);
          return {
            ...prev,
            shopAccounts: existsInPrev
              ? prev.shopAccounts.map((s) => (s.id === id ? { ...s, ...clean } : s))
              : [...prev.shopAccounts, resultObj],
          };
        });
        return resultObj;
      }

      const path = `users/${uid}/shopAccounts/${id}`;
      try {
        if (existing) {
          await updateDoc(doc(db, 'users', uid, 'shopAccounts', id), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'shopAccounts', id), {
            userId: uid,
            ...clean,
            statementPaidAmount: 0,
            lastStatementPaidMonth: '',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
      return resultObj;
    },
    [shopAccounts, isCloud, uid, updateGuestState]
  );

  const ensureShopBillingAccount = useCallback<FinanceContextValue['ensureShopBillingAccount']>(
    async (platformName, billingLabelOverride) => {
      const cleanPlatform = clampStr(platformName, FIELD_LIMITS.platform) || 'Shop';
      const existing = shopAccounts.find(
        (s) => s.platformName.trim().toLowerCase() === cleanPlatform.toLowerCase()
      );
      if (existing) {
        if (!existing.hasSoaDue) {
          return saveShopBillingAccount(
            {
              platformName: existing.platformName,
              hasSoaDue: true,
              installmentEnabled: existing.installmentEnabled ?? true,
              allowedInstallmentTerms:
                existing.allowedInstallmentTerms && existing.allowedInstallmentTerms.length > 0
                  ? existing.allowedInstallmentTerms
                  : [...BNPL_TERM_PRESETS],
              billingLabel: billingLabelOverride || existing.billingLabel,
              totalLimit: existing.totalLimit,
              soaDay: existing.soaDay,
              dueDay: existing.dueDay,
              cutoffAssignment: existing.cutoffAssignment,
              accentColor: existing.accentColor,
              isSample: existing.isSample,
            },
            existing.id
          );
        }
        return existing;
      }
      const preset = getDefaultShopBillingPreset(cleanPlatform);
      return saveShopBillingAccount({
        platformName: cleanPlatform,
        hasSoaDue: true,
        installmentEnabled: true,
        allowedInstallmentTerms: [...BNPL_TERM_PRESETS],
        billingLabel: billingLabelOverride || preset.billingLabel,
        totalLimit: preset.totalLimit,
        soaDay: preset.soaDay,
        dueDay: preset.dueDay,
        cutoffAssignment: preset.cutoffAssignment,
        accentColor: preset.accentColor,
        isSample: false,
      });
    },
    [shopAccounts, saveShopBillingAccount]
  );

  const updateShopCutoff = useCallback<FinanceContextValue['updateShopCutoff']>(
    async (shopId, cutoff) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          shopAccounts: prev.shopAccounts.map((s) =>
            s.id === shopId ? { ...s, cutoffAssignment: cutoff } : s
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid, 'shopAccounts', shopId), {
          cutoffAssignment: cutoff,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/shopAccounts/${shopId}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const payShopStatement = useCallback<FinanceContextValue['payShopStatement']>(
    async (shopId, amount, fromAccountId, targetStatementMonth) => {
      const shop = shopAccounts.find((s) => s.id === shopId);
      const account = fromAccountId ? accounts.find((a) => a.id === fromAccountId) : undefined;
      if (!shop || amount < 0) return;
      const statementMonth = clampStr(targetStatementMonth, 7) || getCurrentMonthKey();
      const prevPaid = shop.lastStatementPaidMonth === statementMonth ? shop.statementPaidAmount : 0;
      const safeAmt = clampNum(amount);
      const nextPaid = clampNum(prevPaid + safeAmt);
      const txId = generateId('tx');
      const nowISO = `${getTodayISO()}T12:00`;
      const sourceLabel = account?.name || 'Marked Paid (External)';

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          shopAccounts: prev.shopAccounts.map((s) =>
            s.id === shopId
              ? { ...s, statementPaidAmount: nextPaid, lastStatementPaidMonth: statementMonth }
              : s
          ),
          accounts:
            account && safeAmt > 0
              ? prev.accounts.map((a) =>
                  a.id === account.id
                    ? { ...a, balance: clampNum(a.balance - safeAmt, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          transactions:
            safeAmt >= 0.01
              ? [
                  {
                    id: txId,
                    userId: uid,
                    type: 'payment',
                    amount: safeAmt,
                    category: 'Shop PayLater Payment',
                    merchant: clampStr(`${shop.platformName} (${shop.billingLabel})`, FIELD_LIMITS.merchant),
                    platform: shop.platformName,
                    paymentMethod:
                      account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
                    sourceId: account?.id || '',
                    sourceLabel,
                    dateISO: nowISO,
                    notes: clampStr(`Shop PayLater payment (${statementMonth} SOA) from ${sourceLabel}`, FIELD_LIMITS.notes),
                    isForSomeoneElse: false,
                    borrowerName: '',
                    borrowerSettled: false,
                    cutoffCycle: shop.cutoffAssignment,
                    isBilled: true,
                    isSample: false,
                  },
                  ...prev.transactions,
                ]
              : prev.transactions,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'shopAccounts', shopId), {
          statementPaidAmount: nextPaid,
          lastStatementPaidMonth: statementMonth,
          updatedAt: serverTimestamp(),
        });
        if (account && safeAmt > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', account.id), {
            balance: clampNum(account.balance - safeAmt, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (safeAmt >= 0.01) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            userId: uid,
            type: 'payment',
            amount: safeAmt,
            category: 'Shop PayLater Payment',
            merchant: clampStr(`${shop.platformName} (${shop.billingLabel})`, FIELD_LIMITS.merchant),
            platform: clampStr(shop.platformName, FIELD_LIMITS.platform),
            paymentMethod:
              account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
            sourceId: account?.id || '',
            sourceLabel: clampStr(sourceLabel, 60),
            dateISO: nowISO,
            notes: clampStr(`Shop PayLater payment (${statementMonth} SOA) from ${sourceLabel}`, FIELD_LIMITS.notes),
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: shop.cutoffAssignment,
            isBilled: true,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/shopAccounts/${shopId}`);
      }
    },
    [shopAccounts, accounts, isCloud, uid, updateGuestState]
  );

  const deleteShopBillingAccount = useCallback<FinanceContextValue['deleteShopBillingAccount']>(
    async (id) => {
      const linkedInstallments = installments.filter((i) => i.cardId === id);
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          shopAccounts: prev.shopAccounts.filter((s) => s.id !== id),
          installments: prev.installments.filter((i) => i.cardId !== id),
        }));
        return;
      }
      try {
        const batch = writeBatch(db);
        for (const inst of linkedInstallments) {
          batch.delete(doc(db, 'users', uid, 'installments', inst.id));
        }
        batch.delete(doc(db, 'users', uid, 'shopAccounts', id));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/shopAccounts/${id}`);
      }
    },
    [installments, isCloud, uid, updateGuestState]
  );

  // Installments (Purchases & Credit Cash Advances up to 60 months)
  const saveInstallment = useCallback<FinanceContextValue['saveInstallment']>(
    async (data, existingId, options) => {
      const totalTerms = Math.min(60, Math.max(1, Math.round(data.totalTerms)));
      const paidTerms = Math.min(totalTerms, Math.max(0, Math.round(data.paidTerms)));
      const installmentKind: InstallmentKind =
        data.installmentKind === 'cash_advance' ? 'cash_advance' : 'purchase';
      const billingSourceType: BillingSourceType =
        data.billingSourceType === 'shop' ? 'shop' : 'card';
      const limitScope: LimitScope = data.limitScope === 'madness' ? 'madness' : 'regular';
      const depositAccountId =
        installmentKind === 'cash_advance'
          ? clampStr(options?.depositAccountId ?? data.depositAccountId, 128)
          : '';
      const cleanStartDate = clampStr(data.startDate, 10) || getTodayISO();
      const cleanFirstPaymentDate = clampStr(data.firstPaymentDate, 10) || cleanStartDate;
      const clean = {
        cardId: data.cardId,
        billingSourceType,
        itemName: clampStr(data.itemName, FIELD_LIMITS.itemName) || 'Installment Item',
        merchant: clampStr(data.merchant, 60) || 'Merchant',
        totalAmount: clampNum(data.totalAmount),
        monthlyAmortization: clampNum(data.monthlyAmortization),
        startDate: cleanStartDate,
        firstPaymentDate: cleanFirstPaymentDate,
        totalTerms,
        paidTerms,
        isBorrowed: Boolean(data.isBorrowed),
        borrowerName: data.isBorrowed ? clampStr(data.borrowerName, FIELD_LIMITS.borrowerName) : '',
        borrowerPaidCurrentMonth: Boolean(data.borrowerPaidCurrentMonth),
        cutoffOverride: data.cutoffOverride,
        installmentKind,
        limitScope,
        depositAccountId,
      };
      const shouldDeposit =
        !existingId &&
        installmentKind === 'cash_advance' &&
        Boolean(options?.addCashAdvanceDeposit) &&
        Boolean(depositAccountId);
      const depositAcc = shouldDeposit ? accounts.find((a) => a.id === depositAccountId) : undefined;
      const depositAmt = clampNum(options?.depositAmount ?? clean.totalAmount);

      if (!isCloud) {
        updateGuestState((prev) => {
          const nextAccounts =
            depositAcc && depositAmt > 0
              ? prev.accounts.map((a) =>
                  a.id === depositAcc.id
                    ? { ...a, balance: clampNum(a.balance + depositAmt, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts;
          if (existingId) {
            return {
              ...prev,
              accounts: nextAccounts,
              installments: prev.installments.map((i) => (i.id === existingId ? { ...i, ...clean } : i)),
            };
          }
          const created: Installment = {
            id: generateId('inst'),
            userId: uid,
            ...clean,
            isSample: false,
          };
          return { ...prev, accounts: nextAccounts, installments: [...prev.installments, created] };
        });
        return;
      }
      const id = existingId || generateId('inst');
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'installments', id), {
            isBorrowed: clean.isBorrowed,
            borrowerName: clean.borrowerName,
            borrowerPaidCurrentMonth: clean.borrowerPaidCurrentMonth,
            cutoffOverride: clean.cutoffOverride,
            installmentKind: clean.installmentKind,
            limitScope: clean.limitScope,
            depositAccountId: clean.depositAccountId,
            itemName: clean.itemName,
            merchant: clean.merchant,
            startDate: clean.startDate,
            firstPaymentDate: clean.firstPaymentDate,
            totalAmount: clean.totalAmount,
            monthlyAmortization: clean.monthlyAmortization,
            totalTerms: clean.totalTerms,
            paidTerms: clean.paidTerms,
            updatedAt: serverTimestamp(),
          });
        } else {
          const batch = writeBatch(db);
          batch.set(doc(db, 'users', uid, 'installments', id), {
            userId: uid,
            ...clean,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (depositAcc && depositAmt > 0) {
            batch.update(doc(db, 'users', uid, 'accounts', depositAcc.id), {
              balance: clampNum(depositAcc.balance + depositAmt, -100000000, 1000000000),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `users/${uid}/installments/${id}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const advanceInstallmentTerm = useCallback<FinanceContextValue['advanceInstallmentTerm']>(
    async (installmentId) => {
      const target = installments.find((i) => i.id === installmentId);
      if (!target || target.paidTerms >= target.totalTerms) return;
      const nextPaid = target.paidTerms + 1;
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          installments: prev.installments.map((i) =>
            i.id === installmentId
              ? { ...i, paidTerms: nextPaid, borrowerPaidCurrentMonth: false }
              : i
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid, 'installments', installmentId), {
          paidTerms: nextPaid,
          borrowerPaidCurrentMonth: false,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/installments/${installmentId}`);
      }
    },
    [installments, isCloud, uid, updateGuestState]
  );

  const toggleInstallmentBorrowerPaid = useCallback<FinanceContextValue['toggleInstallmentBorrowerPaid']>(
    async (installmentId) => {
      const target = installments.find((i) => i.id === installmentId);
      if (!target) return;
      const nextVal = !target.borrowerPaidCurrentMonth;
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          installments: prev.installments.map((i) =>
            i.id === installmentId ? { ...i, borrowerPaidCurrentMonth: nextVal } : i
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid, 'installments', installmentId), {
          borrowerPaidCurrentMonth: nextVal,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/installments/${installmentId}`);
      }
    },
    [installments, isCloud, uid, updateGuestState]
  );

  const deleteInstallment = useCallback<FinanceContextValue['deleteInstallment']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          installments: prev.installments.filter((i) => i.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'installments', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/installments/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  // Transactions
  const addTransaction = useCallback<FinanceContextValue['addTransaction']>(
    async (data, options) => {
      const txId = generateId('tx');
      const amount = clampNum(data.amount, 0.01);
      const safeFee = data.fee !== undefined ? clampNum(data.fee, 0) : 0;
      const clean = {
        type: data.type,
        amount,
        ...(safeFee > 0 ? { fee: safeFee } : {}),
        category: clampStr(data.category, FIELD_LIMITS.category) || 'Other',
        merchant: clampStr(data.merchant, FIELD_LIMITS.merchant) || 'Merchant',
        platform: clampStr(data.platform, FIELD_LIMITS.platform) || 'In-Store',
        paymentMethod: data.paymentMethod,
        sourceId: clampStr(data.sourceId, 128),
        sourceLabel: clampStr(data.sourceLabel, 60),
        ...(data.targetLabel ? { targetLabel: clampStr(data.targetLabel, FIELD_LIMITS.targetLabel) } : {}),
        ...(data.limitScope === 'madness' || data.limitScope === 'regular' ? { limitScope: data.limitScope } : {}),
        dateISO: clampStr(data.dateISO, 25) || getTodayISO(),
        notes: clampStr(data.notes, FIELD_LIMITS.notes),
        isForSomeoneElse: Boolean(data.isForSomeoneElse),
        borrowerName: data.isForSomeoneElse ? clampStr(data.borrowerName, FIELD_LIMITS.borrowerName) : '',
        borrowerSettled: Boolean(data.borrowerSettled),
        cutoffCycle: data.cutoffCycle,
        isBilled: Boolean(data.isBilled),
      };

      const targetAccount = accounts.find((a) => a.id === clean.sourceId);
      const balanceDelta =
        clean.type === 'income' ? amount : clean.type === 'expense' ? -amount : 0;

      const shouldAddPautang =
        Boolean(options?.alsoCreatePautang) && clean.isForSomeoneElse && !!clean.borrowerName;
      const pautangId = generateId('pau');

      if (!isCloud) {
        updateGuestState((prev) => {
          const nextAccounts =
            targetAccount && balanceDelta !== 0
              ? prev.accounts.map((a) =>
                  a.id === targetAccount.id
                    ? { ...a, balance: clampNum(a.balance + balanceDelta, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts;

          const nextPautang = shouldAddPautang
            ? [
                {
                  id: pautangId,
                  userId: uid,
                  borrowerName: clean.borrowerName,
                  amountLent: amount,
                  amountPaid: 0,
                  dateLent: clean.dateISO.slice(0, 10),
                  plannedPaymentDate: clean.dateISO.slice(0, 10),
                  sourceAccountId: clean.sourceId,
                  sourceLabel: clean.sourceLabel,
                  notes: `${clean.merchant} (${clean.platform})`,
                  status: 'unpaid' as PautangStatus,
                  isSample: false,
                },
                ...prev.pautang,
              ]
            : prev.pautang;

          const createdTx: Transaction = {
            id: txId,
            userId: uid,
            ...clean,
            isSample: false,
          };

          const nextTx = [createdTx, ...prev.transactions].sort((a, b) =>
            b.dateISO.localeCompare(a.dateISO)
          );

          return {
            ...prev,
            accounts: nextAccounts,
            pautang: nextPautang,
            transactions: nextTx,
          };
        });
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          ...clean,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (targetAccount && balanceDelta !== 0) {
          batch.update(doc(db, 'users', uid, 'accounts', targetAccount.id), {
            balance: clampNum(targetAccount.balance + balanceDelta, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (shouldAddPautang) {
          batch.set(doc(db, 'users', uid, 'pautang', pautangId), {
            userId: uid,
            borrowerName: clean.borrowerName,
            amountLent: amount,
            amountPaid: 0,
            dateLent: clean.dateISO.slice(0, 10),
            plannedPaymentDate: clean.dateISO.slice(0, 10),
            sourceAccountId: clean.sourceId,
            sourceLabel: clean.sourceLabel,
            notes: clampStr(`${clean.merchant} (${clean.platform})`, FIELD_LIMITS.notes),
            status: 'unpaid',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const recordSplitExpense = useCallback<FinanceContextValue['recordSplitExpense']>(
    async ({ baseData, split }) => {
      const totalAmount = clampNum(split.totalAmount, 0.01);
      const isCard =
        baseData.paymentMethod === 'credit_card' ||
        baseData.paymentMethod === 'spaylater' ||
        baseData.paymentMethod === 'lazpaylater' ||
        baseData.paymentMethod === 'shop_paylater';
      const targetAccount = !isCard ? accounts.find((a) => a.id === baseData.sourceId) : undefined;
      const cleanDateISO = clampStr(baseData.dateISO, 25) || getNowDateTimeLocal();
      const baseMerchant = clampStr(baseData.merchant, FIELD_LIMITS.merchant) || 'Split Expense';
      const baseCategory = clampStr(baseData.category, FIELD_LIMITS.category) || 'Food & Dining';
      const basePlatform = clampStr(baseData.platform, FIELD_LIMITS.platform) || 'In-Store';
      const baseSourceId = clampStr(baseData.sourceId, 128);
      const baseSourceLabel = clampStr(baseData.sourceLabel, 60);

      const othersParticipants = split.participants.filter((p) => !p.isMe && p.amount >= 0.01);
      const myShareAmt = clampNum(split.myShare, 0);

      const txPayloads: Array<Omit<Transaction, 'userId' | 'createdAt' | 'updatedAt'>> = [];
      const pautangPayloads: Array<Omit<Pautang, 'userId' | 'createdAt' | 'updatedAt'>> = [];

      if (isCard) {
        const cleanLimitScope = baseData.limitScope === 'madness' ? 'madness' : 'regular';
        // Card split: record my share (if > 0) + each other share as card_charge so card due = total and collectibles = others' share
        if (myShareAmt >= 0.01) {
          txPayloads.push({
            id: generateId('tx'),
            type: 'card_charge',
            amount: myShareAmt,
            category: baseCategory,
            merchant: clampStr(`${baseMerchant} (My Share)`, FIELD_LIMITS.merchant),
            platform: basePlatform,
            paymentMethod: baseData.paymentMethod,
            sourceId: baseSourceId,
            sourceLabel: baseSourceLabel,
            ...(baseData.paymentMethod === 'credit_card' ? { limitScope: cleanLimitScope } : {}),
            dateISO: cleanDateISO,
            notes: clampStr(
              `Split ${split.splitCount} ways (Total ₱${totalAmount.toFixed(2)})${baseData.notes ? ` · ${baseData.notes}` : ''}`,
              FIELD_LIMITS.notes
            ),
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: baseData.cutoffCycle,
            isBilled: false,
            isSample: false,
          });
        }
        for (const p of othersParticipants) {
          const share = clampNum(p.amount, 0.01);
          const cleanName = clampStr(p.name, FIELD_LIMITS.borrowerName) || 'Split Friend';
          txPayloads.push({
            id: generateId('tx'),
            type: 'card_charge',
            amount: share,
            category: baseCategory,
            merchant: clampStr(`${baseMerchant} (Split · ${cleanName})`, FIELD_LIMITS.merchant),
            platform: basePlatform,
            paymentMethod: baseData.paymentMethod,
            sourceId: baseSourceId,
            sourceLabel: baseSourceLabel,
            ...(baseData.paymentMethod === 'credit_card' ? { limitScope: cleanLimitScope } : {}),
            dateISO: cleanDateISO,
            notes: clampStr(
              `Split share of ₱${totalAmount.toFixed(2)}${baseData.notes ? ` · ${baseData.notes}` : ''}`,
              FIELD_LIMITS.notes
            ),
            isForSomeoneElse: true,
            borrowerName: cleanName,
            borrowerSettled: false,
            cutoffCycle: baseData.cutoffCycle,
            isBilled: false,
            isSample: false,
          });
        }
      } else {
        // Cash/E-Wallet/Bank split: full amount left the wallet once; create Pautang receivables for others' shares
        const splitSummaryNote = `Split ${split.splitCount} ways · My share ₱${myShareAmt.toFixed(2)} · To collect ₱${clampNum(split.othersShare, 0).toFixed(2)}${baseData.notes ? ` · ${baseData.notes}` : ''}`;
        txPayloads.push({
          id: generateId('tx'),
          type: 'expense',
          amount: totalAmount,
          category: baseCategory,
          merchant: baseMerchant,
          platform: basePlatform,
          paymentMethod: baseData.paymentMethod,
          sourceId: baseSourceId,
          sourceLabel: baseSourceLabel,
          dateISO: cleanDateISO,
          notes: clampStr(splitSummaryNote, FIELD_LIMITS.notes),
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle: baseData.cutoffCycle,
          isBilled: false,
          isSample: false,
        });

        if (split.trackInReceivables) {
          for (const p of othersParticipants) {
            const share = clampNum(p.amount, 0.01);
            const cleanName = clampStr(p.name, FIELD_LIMITS.borrowerName) || 'Split Friend';
            pautangPayloads.push({
              id: generateId('pau'),
              borrowerName: cleanName,
              amountLent: share,
              amountPaid: 0,
              dateLent: cleanDateISO.slice(0, 10) || getTodayISO(),
              plannedPaymentDate: cleanDateISO.slice(0, 10) || getTodayISO(),
              sourceAccountId: baseSourceId,
              sourceLabel: baseSourceLabel,
              notes: clampStr(`Split bill: ${baseMerchant} (Total ₱${totalAmount.toFixed(2)})`, FIELD_LIMITS.notes),
              status: 'unpaid',
              isSample: false,
            });
          }
        }
      }

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          accounts:
            targetAccount && !isCard
              ? prev.accounts.map((a) =>
                  a.id === targetAccount.id
                    ? { ...a, balance: clampNum(a.balance - totalAmount, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          transactions: [
            ...txPayloads.map((t) => ({ ...t, userId: uid })),
            ...prev.transactions,
          ].sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
          pautang: [
            ...pautangPayloads.map((p) => ({ ...p, userId: uid })),
            ...prev.pautang,
          ],
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        if (targetAccount && !isCard) {
          batch.update(doc(db, 'users', uid, 'accounts', targetAccount.id), {
            balance: clampNum(targetAccount.balance - totalAmount, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        for (const t of txPayloads) {
          batch.set(doc(db, 'users', uid, 'transactions', t.id), {
            userId: uid,
            type: t.type,
            amount: t.amount,
            category: t.category,
            merchant: t.merchant,
            platform: t.platform,
            paymentMethod: t.paymentMethod,
            sourceId: t.sourceId,
            sourceLabel: t.sourceLabel,
            ...(t.limitScope ? { limitScope: t.limitScope } : {}),
            dateISO: t.dateISO,
            notes: t.notes,
            isForSomeoneElse: t.isForSomeoneElse,
            borrowerName: t.borrowerName,
            borrowerSettled: t.borrowerSettled,
            cutoffCycle: t.cutoffCycle,
            isBilled: t.isBilled,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const p of pautangPayloads) {
          batch.set(doc(db, 'users', uid, 'pautang', p.id), {
            userId: uid,
            borrowerName: p.borrowerName,
            amountLent: p.amountLent,
            amountPaid: p.amountPaid,
            dateLent: p.dateLent,
            plannedPaymentDate: p.plannedPaymentDate,
            sourceAccountId: p.sourceAccountId,
            sourceLabel: p.sourceLabel,
            notes: p.notes,
            status: p.status,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const toggleTransactionBorrowerSettled = useCallback<FinanceContextValue['toggleTransactionBorrowerSettled']>(
    async (txId) => {
      const target = transactions.find((t) => t.id === txId);
      if (!target) return;
      const next = !target.borrowerSettled;
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === txId ? { ...t, borrowerSettled: next } : t
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
          borrowerSettled: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/transactions/${txId}`);
      }
    },
    [transactions, isCloud, uid, updateGuestState]
  );

  const updateTransaction = useCallback<FinanceContextValue['updateTransaction']>(
    async (txId, updates) => {
      const oldTx = transactions.find((t) => t.id === txId);
      if (!oldTx) return;

      const nextType = updates.type ?? oldTx.type;
      const nextAmount =
        updates.amount !== undefined ? clampNum(updates.amount, 0.01) : oldTx.amount;
      const nextFee =
        updates.fee !== undefined ? clampNum(updates.fee, 0) : oldTx.fee;
      const nextCategory =
        updates.category !== undefined
          ? clampStr(updates.category, FIELD_LIMITS.category) || 'Other'
          : oldTx.category;
      const nextMerchant =
        updates.merchant !== undefined
          ? clampStr(updates.merchant, FIELD_LIMITS.merchant) || 'Merchant'
          : oldTx.merchant;
      const nextPlatform =
        updates.platform !== undefined
          ? clampStr(updates.platform, FIELD_LIMITS.platform) || 'In-Store'
          : oldTx.platform;
      const nextPaymentMethod = updates.paymentMethod ?? oldTx.paymentMethod;
      const nextSourceId =
        updates.sourceId !== undefined ? clampStr(updates.sourceId, 128) : oldTx.sourceId;
      const nextSourceLabel =
        updates.sourceLabel !== undefined
          ? clampStr(updates.sourceLabel, 60)
          : oldTx.sourceLabel;
      const nextDateISO =
        updates.dateISO !== undefined
          ? clampStr(updates.dateISO, 25) || getTodayISO()
          : oldTx.dateISO;
      const nextNotes =
        updates.notes !== undefined ? clampStr(updates.notes, FIELD_LIMITS.notes) : oldTx.notes;
      const nextIsForSomeoneElse =
        updates.isForSomeoneElse !== undefined
          ? Boolean(updates.isForSomeoneElse)
          : oldTx.isForSomeoneElse;
      const nextBorrowerName = nextIsForSomeoneElse
        ? clampStr(
            updates.borrowerName !== undefined ? updates.borrowerName : oldTx.borrowerName,
            FIELD_LIMITS.borrowerName
          )
        : '';
      const nextBorrowerSettled =
        updates.borrowerSettled !== undefined
          ? Boolean(updates.borrowerSettled)
          : oldTx.borrowerSettled;
      const nextCutoffCycle = updates.cutoffCycle ?? oldTx.cutoffCycle;
      const nextIsBilled =
        updates.isBilled !== undefined ? Boolean(updates.isBilled) : oldTx.isBilled;
      const nextLimitScope: LimitScope | undefined =
        nextPaymentMethod === 'credit_card'
          ? updates.limitScope ?? oldTx.limitScope ?? 'regular'
          : oldTx.limitScope;

      const nextTx: Transaction = {
        ...oldTx,
        type: nextType,
        amount: nextAmount,
        ...(nextFee !== undefined ? { fee: nextFee } : {}),
        category: nextCategory,
        merchant: nextMerchant,
        platform: nextPlatform,
        paymentMethod: nextPaymentMethod,
        sourceId: nextSourceId,
        sourceLabel: nextSourceLabel,
        ...(updates.targetLabel !== undefined
          ? { targetLabel: clampStr(updates.targetLabel, FIELD_LIMITS.targetLabel) }
          : {}),
        ...(nextLimitScope === 'regular' || nextLimitScope === 'madness'
          ? { limitScope: nextLimitScope }
          : {}),
        dateISO: nextDateISO,
        notes: nextNotes,
        isForSomeoneElse: nextIsForSomeoneElse,
        borrowerName: nextBorrowerName,
        borrowerSettled: nextBorrowerSettled,
        cutoffCycle: nextCutoffCycle,
        isBilled: nextIsBilled,
      };

      const accountDeltaMap = new Map<string, number>();
      const addAccountDelta = (accId: string, delta: number) => {
        if (!accId || delta === 0) return;
        accountDeltaMap.set(accId, (accountDeltaMap.get(accId) || 0) + delta);
      };

      const getBalanceEffect = (tx: Pick<Transaction, 'type' | 'amount' | 'fee' | 'sourceId'>) => {
        if (!tx.sourceId || !accounts.some((a) => a.id === tx.sourceId)) return 0;
        if (tx.type === 'income') return tx.amount;
        if (tx.type === 'expense') return -(tx.amount + (tx.fee || 0));
        return 0;
      };

      const oldEffect = getBalanceEffect(oldTx);
      const newEffect = getBalanceEffect(nextTx);
      if (oldEffect !== 0) addAccountDelta(oldTx.sourceId, -oldEffect);
      if (newEffect !== 0) addAccountDelta(nextTx.sourceId, newEffect);

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => {
            const delta = accountDeltaMap.get(a.id) || 0;
            return delta !== 0
              ? { ...a, balance: clampNum(a.balance + delta, -100000000, 1000000000) }
              : a;
          }),
          transactions: prev.transactions
            .map((t) => (t.id === txId ? nextTx : t))
            .sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        const firestorePayload: Record<string, unknown> = {
          type: nextTx.type,
          amount: nextTx.amount,
          category: nextTx.category,
          merchant: nextTx.merchant,
          platform: nextTx.platform,
          paymentMethod: nextTx.paymentMethod,
          sourceId: nextTx.sourceId,
          sourceLabel: nextTx.sourceLabel,
          dateISO: nextTx.dateISO,
          notes: nextTx.notes,
          isForSomeoneElse: nextTx.isForSomeoneElse,
          borrowerName: nextTx.borrowerName,
          borrowerSettled: nextTx.borrowerSettled,
          cutoffCycle: nextTx.cutoffCycle,
          isBilled: nextTx.isBilled,
          updatedAt: serverTimestamp(),
        };
        if (nextFee !== undefined && nextFee > 0) {
          firestorePayload.fee = nextFee;
        }
        if (updates.targetLabel !== undefined) {
          firestorePayload.targetLabel = clampStr(updates.targetLabel, FIELD_LIMITS.targetLabel);
        }
        if (nextLimitScope === 'regular' || nextLimitScope === 'madness') {
          firestorePayload.limitScope = nextLimitScope;
        }

        batch.update(doc(db, 'users', uid, 'transactions', txId), firestorePayload);

        for (const [accId, delta] of accountDeltaMap.entries()) {
          if (delta === 0) continue;
          const acc = accounts.find((a) => a.id === accId);
          if (!acc) continue;
          batch.update(doc(db, 'users', uid, 'accounts', accId), {
            balance: clampNum(acc.balance + delta, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/transactions/${txId}`);
      }
    },
    [transactions, accounts, isCloud, uid, updateGuestState]
  );

  const deleteTransaction = useCallback<FinanceContextValue['deleteTransaction']>(
    async (id) => {
      const target = transactions.find((t) => t.id === id);
      const linkedAcc =
        target &&
        target.sourceId &&
        target.category !== 'Cash Withdrawal' &&
        (target.type === 'expense' || target.type === 'income')
          ? accounts.find((a) => a.id === target.sourceId)
          : undefined;
      const reverseDelta =
        target && linkedAcc
          ? target.type === 'expense'
            ? target.amount + (target.fee || 0)
            : target.type === 'income'
              ? -target.amount
              : 0
          : 0;

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          accounts:
            linkedAcc && reverseDelta !== 0
              ? prev.accounts.map((a) =>
                  a.id === linkedAcc.id
                    ? { ...a, balance: clampNum(a.balance + reverseDelta, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
        return;
      }
      try {
        if (linkedAcc && reverseDelta !== 0) {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'users', uid, 'transactions', id));
          batch.update(doc(db, 'users', uid, 'accounts', linkedAcc.id), {
            balance: clampNum(linkedAcc.balance + reverseDelta, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          await deleteDoc(doc(db, 'users', uid, 'transactions', id));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/transactions/${id}`);
      }
    },
    [transactions, accounts, isCloud, uid, updateGuestState]
  );

  // Recurring Bills
  const saveRecurringBill = useCallback<FinanceContextValue['saveRecurringBill']>(
    async (data, existingId) => {
      const paymentMethodType: BillPaymentMethodType =
        data.paymentMethodType === 'credit_card' ? 'credit_card' : 'account';
      const clean = {
        name: clampStr(data.name, FIELD_LIMITS.billName) || 'Recurring Bill',
        category: data.category,
        amount: clampNum(data.amount),
        dueDay: Math.min(31, Math.max(1, Math.round(data.dueDay))),
        cutoffCycle: data.cutoffCycle,
        lastPaidMonth: clampStr(data.lastPaidMonth, 7),
        lastPaidDate: clampStr(data.lastPaidDate, 10),
        defaultAccountId: clampStr(data.defaultAccountId, 128),
        paymentMethodType,
        defaultCardId: paymentMethodType === 'credit_card' ? clampStr(data.defaultCardId, 128) : '',
        notes: clampStr(data.notes, FIELD_LIMITS.billNotes),
        isActive: Boolean(data.isActive),
      };
      if (!isCloud) {
        updateGuestState((prev) => {
          if (existingId) {
            return {
              ...prev,
              recurringBills: prev.recurringBills.map((b) =>
                b.id === existingId ? { ...b, ...clean } : b
              ),
            };
          }
          return {
            ...prev,
            recurringBills: [
              ...prev.recurringBills,
              { id: generateId('bill'), userId: uid, ...clean, isSample: false },
            ],
          };
        });
        return;
      }
      const id = existingId || generateId('bill');
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'recurringBills', id), {
            name: clean.name,
            category: clean.category,
            amount: clean.amount,
            dueDay: clean.dueDay,
            cutoffCycle: clean.cutoffCycle,
            defaultAccountId: clean.defaultAccountId,
            paymentMethodType: clean.paymentMethodType,
            defaultCardId: clean.defaultCardId,
            notes: clean.notes,
            isActive: clean.isActive,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'recurringBills', id), {
            userId: uid,
            ...clean,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `users/${uid}/recurringBills/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const markBillPaid = useCallback<FinanceContextValue['markBillPaid']>(
    async (billId, sourceId, finalAmount, options) => {
      const bill = recurringBills.find((b) => b.id === billId);
      if (!bill) return;

      const methodType: BillPaymentMethodType =
        options?.paymentMethodType || bill.paymentMethodType || 'account';
      const account = methodType === 'account' ? accounts.find((a) => a.id === sourceId) : undefined;
      const card =
        methodType === 'credit_card'
          ? creditCards.find((c) => c.id === sourceId) ||
            creditCards.find((c) => c.id === bill.defaultCardId)
          : undefined;

      const effectiveAmount = clampNum(
        typeof finalAmount === 'number' && Number.isFinite(finalAmount) ? finalAmount : bill.amount
      );
      const paidForMonth =
        clampStr(options?.paidForMonth, 7) || getCurrentMonthKey();
      const paidDateISO =
        clampStr(options?.paidDateISO, 10) || getTodayISO();
      const txId = generateId('tx');
      const nowISO = `${paidDateISO}T10:00`;

      const split = options?.splitBill;
      const hasSplit =
        Boolean(split) &&
        Boolean(split?.payerName?.trim()) &&
        (split?.theirShareAmount ?? 0) > 0 &&
        effectiveAmount > 0;
      const splitShare = hasSplit
        ? clampNum(Math.min(effectiveAmount, split!.theirShareAmount), 0.01)
        : 0;
      const splitPayer = hasSplit ? clampStr(split!.payerName, FIELD_LIMITS.borrowerName) : '';
      const shouldAddSplitPautang = hasSplit && Boolean(split!.alsoCreatePautang) && splitShare > 0;
      const pautangId = generateId('pau');

      const resolvedSourceId =
        methodType === 'credit_card' ? card?.id || sourceId : account?.id || sourceId;
      const resolvedSourceLabel =
        methodType === 'credit_card'
          ? card
            ? `${card.bankName} ${card.cardName}`
            : 'Credit Card'
          : account?.name || 'Account';
      const resolvedPaymentMethod: PaymentMethod =
        methodType === 'credit_card'
          ? 'credit_card'
          : account?.type === 'ewallet'
            ? 'ewallet'
            : account?.type === 'cash'
              ? 'cash'
              : 'bank';
      const resolvedTxType: TransactionType =
        methodType === 'credit_card' ? 'card_charge' : 'expense';
      const resolvedCutoff: CutoffCycle =
        methodType === 'credit_card' && card ? card.cutoffAssignment : bill.cutoffCycle;

      const advanceText =
        paidDateISO.slice(0, 7) === paidForMonth && Number(paidDateISO.slice(8, 10)) < bill.dueDay
          ? ` (paid early on ${paidDateISO}, due ${bill.dueDay}th)`
          : paidDateISO.slice(0, 7) !== paidForMonth
            ? ` (advance payment on ${paidDateISO})`
            : '';
      const splitNote = hasSplit
        ? ` · Split with ${splitPayer} (share ₱${splitShare.toFixed(2)})`
        : '';
      const txNotes = clampStr(
        `Bill for ${paidForMonth}${advanceText} · ${resolvedCutoff} cutoff${splitNote}`,
        FIELD_LIMITS.notes
      );

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          recurringBills: prev.recurringBills.map((b) =>
            b.id === billId
              ? { ...b, amount: effectiveAmount, lastPaidMonth: paidForMonth, lastPaidDate: paidDateISO }
              : b
          ),
          accounts:
            methodType === 'account' && account && effectiveAmount > 0
              ? prev.accounts.map((a) =>
                  a.id === account.id
                    ? { ...a, balance: clampNum(a.balance - effectiveAmount, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          pautang: shouldAddSplitPautang
            ? [
                {
                  id: pautangId,
                  userId: uid,
                  borrowerName: splitPayer,
                  amountLent: splitShare,
                  amountPaid: 0,
                  dateLent: paidDateISO,
                  plannedPaymentDate: paidDateISO,
                  sourceAccountId: resolvedSourceId,
                  sourceLabel: resolvedSourceLabel,
                  notes: clampStr(`Split bill: ${bill.name} (${paidForMonth})`, FIELD_LIMITS.notes),
                  status: 'unpaid' as PautangStatus,
                  isSample: false,
                },
                ...prev.pautang,
              ]
            : prev.pautang,
          transactions:
            effectiveAmount > 0
              ? [
                  {
                    id: txId,
                    userId: uid,
                    type: resolvedTxType,
                    amount: effectiveAmount,
                    category: bill.category === 'government' ? 'Government' : 'Bills & Utilities',
                    merchant: bill.name,
                    platform: 'In-Store',
                    paymentMethod: resolvedPaymentMethod,
                    sourceId: resolvedSourceId,
                    sourceLabel: resolvedSourceLabel,
                    dateISO: nowISO,
                    notes: txNotes,
                    isForSomeoneElse: false,
                    borrowerName: splitPayer,
                    borrowerSettled: false,
                    cutoffCycle: resolvedCutoff,
                    isBilled: false,
                    isSample: false,
                  },
                  ...prev.transactions,
                ].sort((a, b) => b.dateISO.localeCompare(a.dateISO))
              : prev.transactions,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'recurringBills', billId), {
          amount: effectiveAmount,
          lastPaidMonth: paidForMonth,
          lastPaidDate: paidDateISO,
          updatedAt: serverTimestamp(),
        });
        if (methodType === 'account' && account && effectiveAmount > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', account.id), {
            balance: clampNum(account.balance - effectiveAmount, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (shouldAddSplitPautang) {
          batch.set(doc(db, 'users', uid, 'pautang', pautangId), {
            userId: uid,
            borrowerName: splitPayer,
            amountLent: splitShare,
            amountPaid: 0,
            dateLent: paidDateISO,
            plannedPaymentDate: paidDateISO,
            sourceAccountId: resolvedSourceId,
            sourceLabel: clampStr(resolvedSourceLabel, 60),
            notes: clampStr(`Split bill: ${bill.name} (${paidForMonth})`, FIELD_LIMITS.notes),
            status: 'unpaid',
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (effectiveAmount > 0) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            userId: uid,
            type: methodType === 'credit_card' ? 'card_charge' : 'expense',
            amount: effectiveAmount,
            category: bill.category === 'government' ? 'Government' : 'Bills & Utilities',
            merchant: clampStr(bill.name, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod: resolvedPaymentMethod,
            sourceId: resolvedSourceId,
            sourceLabel: clampStr(resolvedSourceLabel, 60),
            dateISO: nowISO,
            notes: txNotes,
            isForSomeoneElse: false,
            borrowerName: splitPayer,
            borrowerSettled: false,
            cutoffCycle: resolvedCutoff,
            isBilled: false,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/recurringBills/${billId}`);
      }
    },
    [recurringBills, accounts, creditCards, isCloud, uid, updateGuestState]
  );

  const deleteRecurringBill = useCallback<FinanceContextValue['deleteRecurringBill']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          recurringBills: prev.recurringBills.filter((b) => b.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'recurringBills', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/recurringBills/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  // Pautang
  const addPautang = useCallback<FinanceContextValue['addPautang']>(
    async (data, deductFromAccount) => {
      const id = generateId('pau');
      const amountLent = clampNum(data.amountLent, 0.01);
      const amountPaid = clampNum(data.amountPaid, 0, amountLent);
      const status: PautangStatus =
        amountPaid >= amountLent ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid';
      const clean = {
        borrowerName: clampStr(data.borrowerName, FIELD_LIMITS.borrowerName) || 'Borrower',
        amountLent,
        amountPaid,
        dateLent: clampStr(data.dateLent, 10) || getTodayISO(),
        plannedPaymentDate: clampStr(data.plannedPaymentDate, 10) || getTodayISO(),
        sourceAccountId: clampStr(data.sourceAccountId, 128),
        sourceLabel: clampStr(data.sourceLabel, 60),
        notes: clampStr(data.notes, FIELD_LIMITS.notes),
        status,
      };
      const account = accounts.find((a) => a.id === clean.sourceAccountId);

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          pautang: [{ id, userId: uid, ...clean, isSample: false }, ...prev.pautang],
          accounts:
            deductFromAccount && account
              ? prev.accounts.map((a) =>
                  a.id === account.id
                    ? { ...a, balance: clampNum(a.balance - amountLent, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'pautang', id), {
          userId: uid,
          ...clean,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (deductFromAccount && account) {
          batch.update(doc(db, 'users', uid, 'accounts', account.id), {
            balance: clampNum(account.balance - amountLent, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/pautang/${id}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const recordPautangPayment = useCallback<FinanceContextValue['recordPautangPayment']>(
    async (pautangId, paymentAmount, toAccountId) => {
      const target = pautang.find((p) => p.id === pautangId);
      if (!target || target.status === 'paid' || paymentAmount <= 0) return;
      const nextPaid = clampNum(Math.min(target.amountLent, target.amountPaid + paymentAmount));
      const nextStatus: PautangStatus = nextPaid >= target.amountLent ? 'paid' : 'partial';
      const account = accounts.find((a) => a.id === toAccountId);
      const actualAdded = nextPaid - target.amountPaid;

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          pautang: prev.pautang.map((p) =>
            p.id === pautangId ? { ...p, amountPaid: nextPaid, status: nextStatus } : p
          ),
          accounts:
            account && actualAdded > 0
              ? prev.accounts.map((a) =>
                  a.id === toAccountId
                    ? { ...a, balance: clampNum(a.balance + actualAdded, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'pautang', pautangId), {
          amountPaid: nextPaid,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        if (account && actualAdded > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', toAccountId), {
            balance: clampNum(account.balance + actualAdded, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/pautang/${pautangId}`);
      }
    },
    [pautang, accounts, isCloud, uid, updateGuestState]
  );

  const deletePautang = useCallback<FinanceContextValue['deletePautang']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          pautang: prev.pautang.filter((p) => p.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'pautang', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/pautang/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  // Borrowed Money (Utang Payable)
  const addBorrowedDebt = useCallback<FinanceContextValue['addBorrowedDebt']>(
    async (data, addToAccount) => {
      const id = generateId('debt');
      const amountBorrowed = clampNum(data.amountBorrowed, 0.01);
      const amountRepaid = clampNum(data.amountRepaid, 0, amountBorrowed);
      const status: PautangStatus =
        amountRepaid >= amountBorrowed ? 'paid' : amountRepaid > 0 ? 'partial' : 'unpaid';
      const clean = {
        lenderName: clampStr(data.lenderName, FIELD_LIMITS.lenderName) || 'Lender',
        amountBorrowed,
        amountRepaid,
        dateBorrowed: clampStr(data.dateBorrowed, 10) || getTodayISO(),
        dueDate: clampStr(data.dueDate, 10) || getTodayISO(),
        depositAccountId: clampStr(data.depositAccountId, 128),
        depositLabel: clampStr(data.depositLabel, 60),
        notes: clampStr(data.notes, FIELD_LIMITS.notes),
        status,
      };
      const account = accounts.find((a) => a.id === clean.depositAccountId);

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          borrowedDebts: [{ id, userId: uid, ...clean, isSample: false }, ...prev.borrowedDebts],
          accounts:
            addToAccount && account
              ? prev.accounts.map((a) =>
                  a.id === account.id
                    ? { ...a, balance: clampNum(a.balance + amountBorrowed, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'borrowedDebts', id), {
          userId: uid,
          ...clean,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (addToAccount && account) {
          batch.update(doc(db, 'users', uid, 'accounts', account.id), {
            balance: clampNum(account.balance + amountBorrowed, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/borrowedDebts/${id}`);
      }
    },
    [accounts, isCloud, uid, updateGuestState]
  );

  const recordBorrowedRepayment = useCallback<FinanceContextValue['recordBorrowedRepayment']>(
    async (debtId, repaymentAmount, fromAccountId) => {
      const target = borrowedDebts.find((d) => d.id === debtId);
      if (!target || target.status === 'paid' || repaymentAmount <= 0) return;
      const nextRepaid = clampNum(Math.min(target.amountBorrowed, target.amountRepaid + repaymentAmount));
      const nextStatus: PautangStatus = nextRepaid >= target.amountBorrowed ? 'paid' : 'partial';
      const account = accounts.find((a) => a.id === fromAccountId);
      const actualPaid = nextRepaid - target.amountRepaid;
      const txId = generateId('tx');
      const nowISO = `${getTodayISO()}T12:00`;

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          borrowedDebts: prev.borrowedDebts.map((d) =>
            d.id === debtId ? { ...d, amountRepaid: nextRepaid, status: nextStatus } : d
          ),
          accounts:
            account && actualPaid > 0
              ? prev.accounts.map((a) =>
                  a.id === fromAccountId
                    ? { ...a, balance: clampNum(a.balance - actualPaid, -100000000, 1000000000) }
                    : a
                )
              : prev.accounts,
          transactions:
            actualPaid > 0
              ? [
                  {
                    id: txId,
                    userId: uid,
                    type: 'payment',
                    amount: actualPaid,
                    category: 'Debt Repayment',
                    merchant: `Repaid ${target.lenderName}`,
                    platform: 'In-Store',
                    paymentMethod:
                      account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
                    sourceId: fromAccountId,
                    sourceLabel: account?.name || 'Account',
                    dateISO: nowISO,
                    notes: target.notes || `Repayment for borrowed money (${target.dateBorrowed})`,
                    isForSomeoneElse: false,
                    borrowerName: '',
                    borrowerSettled: false,
                    cutoffCycle: 'none',
                    isBilled: false,
                    isSample: false,
                  },
                  ...prev.transactions,
                ]
              : prev.transactions,
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'borrowedDebts', debtId), {
          amountRepaid: nextRepaid,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        if (account && actualPaid > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', fromAccountId), {
            balance: clampNum(account.balance - actualPaid, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (actualPaid > 0) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            userId: uid,
            type: 'payment',
            amount: actualPaid,
            category: 'Debt Repayment',
            merchant: clampStr(`Repaid ${target.lenderName}`, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod:
              account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
            sourceId: fromAccountId,
            sourceLabel: clampStr(account?.name || 'Account', 60),
            dateISO: nowISO,
            notes: clampStr(target.notes || `Repayment for borrowed money (${target.dateBorrowed})`, FIELD_LIMITS.notes),
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: 'none',
            isBilled: false,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/borrowedDebts/${debtId}`);
      }
    },
    [borrowedDebts, accounts, isCloud, uid, updateGuestState]
  );

  const deleteBorrowedDebt = useCallback<FinanceContextValue['deleteBorrowedDebt']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          borrowedDebts: prev.borrowedDebts.filter((d) => d.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'borrowedDebts', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/borrowedDebts/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  const resetAllData = useCallback(async () => {
    try {
      localStorage.removeItem(`capypera_dismissed_salary_${uid}`);
      localStorage.removeItem(`capypera_snoozed_notifs_${uid}`);
    } catch {
      // ignore
    }
    setDismissedSalaryCycles([]);
    setSnoozedNotifications({});

    if (!isCloud) {
      updateGuestState((prev) => ({
        workspace: {
          ...prev.workspace,
          salarySchedule: 'bimonthly',
          monthlySalary: 0,
          cutoff15Allocation: 0,
          cutoff30Allocation: 0,
          customPlatforms: [],
          hasSampleData: false,
        },
        accounts: [],
        creditCards: [],
        shopAccounts: [],
        installments: [],
        transactions: [],
        recurringBills: [],
        pautang: [],
        borrowedDebts: [],
      }));
      return;
    }

    try {
      const subcollections = [
        'installments',
        'transactions',
        'recurringBills',
        'pautang',
        'borrowedDebts',
        'creditCards',
        'shopAccounts',
        'accounts',
      ] as const;

      const refsByPath = new Map<string, DocumentReference>();
      const stateBuckets: Record<(typeof subcollections)[number], string[]> = {
        installments: installments.map((i) => i.id),
        transactions: transactions.map((t) => t.id),
        recurringBills: recurringBills.map((b) => b.id),
        pautang: pautang.map((p) => p.id),
        borrowedDebts: borrowedDebts.map((d) => d.id),
        creditCards: creditCards.map((c) => c.id),
        shopAccounts: shopAccounts.map((s) => s.id),
        accounts: accounts.map((a) => a.id),
      };

      for (const sub of subcollections) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, sub), where('userId', '==', uid))
        );
        snap.docs.forEach((d) => {
          refsByPath.set(d.ref.path, d.ref);
        });
        for (const id of stateBuckets[sub]) {
          const ref = doc(db, 'users', uid, sub, id);
          refsByPath.set(ref.path, ref);
        }
      }

      const allRefs = Array.from(refsByPath.values());
      const CHUNK_SIZE = 450;
      for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        for (const ref of allRefs.slice(i, i + CHUNK_SIZE)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      const userRef = doc(db, 'users', uid);
      await updateDoc(userRef, {
        salarySchedule: 'bimonthly',
        monthlySalary: 0,
        cutoff15Allocation: 0,
        cutoff30Allocation: 0,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(userRef, {
        customPlatforms: [],
        updatedAt: serverTimestamp(),
      });
      await updateDoc(userRef, {
        hasSampleData: false,
        displayName: workspace.displayName,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }, [
    isCloud,
    uid,
    workspace.displayName,
    accounts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
    pautang,
    borrowedDebts,
    updateGuestState,
  ]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<FinanceContextValue>(
    () => ({
      authMode,
      firebaseUser,
      authError,
      clearAuthError,
      workspace,
      accounts,
      creditCards,
      shopAccounts,
      installments,
      transactions,
      recurringBills,
      pautang,
      borrowedDebts,
      isLoadingData,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerification,
      refreshVerification,
      enterGuestMode,
      logout,
      updateSalarySchedule,
      updateThemeSettings,
      addCustomPlatform,
      removeCustomPlatform,
      saveAccount,
      deleteAccount,
      withdrawToCashOnHand,
      depositMoney,
      confirmIncomingSalary,
      dismissedSalaryCycles,
      dismissSalaryCycle,
      snoozedNotifications,
      snoozeNotification,
      transferFunds,
      saveCreditCard,
      updateCardCutoff,
      payCreditCardStatement,
      deleteCreditCard,
      saveShopBillingAccount,
      ensureShopBillingAccount,
      updateShopCutoff,
      payShopStatement,
      deleteShopBillingAccount,
      saveInstallment,
      advanceInstallmentTerm,
      toggleInstallmentBorrowerPaid,
      deleteInstallment,
      addTransaction,
      recordSplitExpense,
      toggleTransactionBorrowerSettled,
      updateTransaction,
      deleteTransaction,
      saveRecurringBill,
      markBillPaid,
      deleteRecurringBill,
      addPautang,
      recordPautangPayment,
      deletePautang,
      addBorrowedDebt,
      recordBorrowedRepayment,
      deleteBorrowedDebt,
      resetAllData,
    }),
    [
      authMode,
      firebaseUser,
      authError,
      clearAuthError,
      workspace,
      accounts,
      creditCards,
      shopAccounts,
      installments,
      transactions,
      recurringBills,
      pautang,
      borrowedDebts,
      isLoadingData,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerification,
      refreshVerification,
      enterGuestMode,
      logout,
      updateSalarySchedule,
      updateThemeSettings,
      addCustomPlatform,
      removeCustomPlatform,
      saveAccount,
      deleteAccount,
      withdrawToCashOnHand,
      depositMoney,
      confirmIncomingSalary,
      dismissedSalaryCycles,
      dismissSalaryCycle,
      snoozedNotifications,
      snoozeNotification,
      transferFunds,
      saveCreditCard,
      updateCardCutoff,
      payCreditCardStatement,
      deleteCreditCard,
      saveShopBillingAccount,
      ensureShopBillingAccount,
      updateShopCutoff,
      payShopStatement,
      deleteShopBillingAccount,
      saveInstallment,
      advanceInstallmentTerm,
      toggleInstallmentBorrowerPaid,
      deleteInstallment,
      addTransaction,
      recordSplitExpense,
      toggleTransactionBorrowerSettled,
      updateTransaction,
      deleteTransaction,
      saveRecurringBill,
      markBillPaid,
      deleteRecurringBill,
      addPautang,
      recordPautangPayment,
      deletePautang,
      addBorrowedDebt,
      recordBorrowedRepayment,
      deleteBorrowedDebt,
      resetAllData,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider');
  return ctx;
}
