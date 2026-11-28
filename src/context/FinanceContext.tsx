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
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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
  getTodayISO,
} from '../lib/financeMath';
import { buildSampleDataset } from '../lib/sampleData';
import {
  FIELD_LIMITS,
  type Account,
  type BgPreset,
  type BorrowedDebt,
  type CreditCard,
  type CutoffCycle,
  type Installment,
  type Pautang,
  type PautangStatus,
  type RecurringBill,
  type SalarySchedule,
  type ThemeMode,
  type Transaction,
  type UserWorkspace,
} from '../types/finance';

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
    monthlySalary: 65000,
    cutoff15Allocation: 32500,
    cutoff30Allocation: 32500,
    themeMode: cachedMode,
    bgPreset: cachedPreset,
    customBgHex: cachedHex,
    customPlatforms: [],
    hasSampleData: true,
  };
}

function buildGuestInitialSnapshot(): GuestSnapshot {
  const userId = 'guest-local';
  const sample = buildSampleDataset();
  return {
    workspace: defaultWorkspace(userId, 'guest@capypera.local', 'Demo Workspace'),
    accounts: sample.accounts.map((a) => ({ ...a, userId })),
    creditCards: sample.creditCards.map((c) => ({ ...c, userId })),
    installments: sample.installments.map((i) => ({ ...i, userId })),
    transactions: sample.transactions.map((t) => ({ ...t, userId })),
    recurringBills: sample.recurringBills.map((b) => ({ ...b, userId })),
    pautang: sample.pautang.map((p) => ({ ...p, userId })),
    borrowedDebts: sample.borrowedDebts.map((d) => ({ ...d, userId })),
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

  // Credit Cards & Installments
  saveCreditCard: (
    data: Omit<CreditCard, 'id' | 'userId' | 'statementPaidAmount' | 'lastStatementPaidMonth' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  updateCardCutoff: (cardId: string, cutoff: CutoffCycle) => Promise<void>;
  payCreditCardStatement: (cardId: string, amount: number, fromAccountId: string) => Promise<void>;
  deleteCreditCard: (id: string) => Promise<void>;

  saveInstallment: (
    data: Omit<Installment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  advanceInstallmentTerm: (installmentId: string) => Promise<void>;
  toggleInstallmentBorrowerPaid: (installmentId: string) => Promise<void>;
  deleteInstallment: (id: string) => Promise<void>;

  // Transactions
  addTransaction: (
    data: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    options?: { alsoCreatePautang?: boolean }
  ) => Promise<void>;
  toggleTransactionBorrowerSettled: (txId: string) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  // Recurring Bills
  saveRecurringBill: (
    data: Omit<RecurringBill, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  markBillPaid: (billId: string, accountId: string, finalAmount?: number) => Promise<void>;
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

  // Sample Data Controls
  clearSampleData: () => Promise<void>;
  loadSampleData: () => Promise<void>;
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
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>([]);
  const [pautang, setPautang] = useState<Pautang[]>([]);
  const [borrowedDebts, setBorrowedDebts] = useState<BorrowedDebt[]>([]);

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
    setInstallments(snap.installments);
    setTransactions(snap.transactions);
    setRecurringBills(snap.recurringBills);
    setPautang(snap.pautang);
    setBorrowedDebts(snap.borrowedDebts || []);
    setAuthMode('guest');
  }, [loadGuestSnapshot]);

  // Seed Firestore sample data for a brand-new verified user
  const seedFirestoreSampleData = useCallback(async (uid: string) => {
    const sample = buildSampleDataset();
    // Batch 1: accounts + creditCards (parent /users/{uid} already exists)
    const batch1 = writeBatch(db);
    for (const acc of sample.accounts) {
      batch1.set(doc(db, 'users', uid, 'accounts', acc.id), {
        userId: uid,
        name: acc.name,
        type: acc.type,
        institution: acc.institution,
        balance: acc.balance,
        accountNumberLast4: acc.accountNumberLast4,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const card of sample.creditCards) {
      batch1.set(doc(db, 'users', uid, 'creditCards', card.id), {
        userId: uid,
        bankName: card.bankName,
        cardName: card.cardName,
        last4: card.last4,
        totalLimit: card.totalLimit,
        soaDay: card.soaDay,
        dueDay: card.dueDay,
        cutoffAssignment: card.cutoffAssignment,
        statementPaidAmount: card.statementPaidAmount,
        lastStatementPaidMonth: card.lastStatementPaidMonth,
        accentColor: card.accentColor,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    // Batch 2: installments (depends on cardExists) + transactions + bills + pautang
    const batch2 = writeBatch(db);
    for (const inst of sample.installments) {
      batch2.set(doc(db, 'users', uid, 'installments', inst.id), {
        userId: uid,
        cardId: inst.cardId,
        itemName: inst.itemName,
        merchant: inst.merchant,
        totalAmount: inst.totalAmount,
        monthlyAmortization: inst.monthlyAmortization,
        startDate: inst.startDate,
        totalTerms: inst.totalTerms,
        paidTerms: inst.paidTerms,
        isBorrowed: inst.isBorrowed,
        borrowerName: inst.borrowerName,
        borrowerPaidCurrentMonth: inst.borrowerPaidCurrentMonth,
        cutoffOverride: inst.cutoffOverride,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const tx of sample.transactions) {
      batch2.set(doc(db, 'users', uid, 'transactions', tx.id), {
        userId: uid,
        type: tx.type,
        amount: tx.amount,
        category: tx.category,
        merchant: tx.merchant,
        platform: tx.platform,
        paymentMethod: tx.paymentMethod,
        sourceId: tx.sourceId,
        sourceLabel: tx.sourceLabel,
        dateISO: tx.dateISO,
        notes: tx.notes,
        isForSomeoneElse: tx.isForSomeoneElse,
        borrowerName: tx.borrowerName,
        borrowerSettled: tx.borrowerSettled,
        cutoffCycle: tx.cutoffCycle,
        isBilled: tx.isBilled,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const bill of sample.recurringBills) {
      batch2.set(doc(db, 'users', uid, 'recurringBills', bill.id), {
        userId: uid,
        name: bill.name,
        category: bill.category,
        amount: bill.amount,
        dueDay: bill.dueDay,
        cutoffCycle: bill.cutoffCycle,
        lastPaidMonth: bill.lastPaidMonth,
        defaultAccountId: bill.defaultAccountId,
        notes: bill.notes,
        isActive: bill.isActive,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const p of sample.pautang) {
      batch2.set(doc(db, 'users', uid, 'pautang', p.id), {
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
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const debt of sample.borrowedDebts) {
      batch2.set(doc(db, 'users', uid, 'borrowedDebts', debt.id), {
        userId: uid,
        lenderName: debt.lenderName,
        amountBorrowed: debt.amountBorrowed,
        amountRepaid: debt.amountRepaid,
        dateBorrowed: debt.dateBorrowed,
        dueDate: debt.dueDate,
        depositAccountId: debt.depositAccountId,
        depositLabel: debt.depositLabel,
        notes: debt.notes,
        status: debt.status,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch2.commit();
  }, []);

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
          await seedFirestoreSampleData(uid);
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
  }, [authMode, firebaseUser, seedFirestoreSampleData]);

  // Helper to sync guest state
  const updateGuestState = useCallback(
    (updater: (prev: GuestSnapshot) => GuestSnapshot) => {
      const next = updater({
        workspace,
        accounts,
        creditCards,
        installments,
        transactions,
        recurringBills,
        pautang,
        borrowedDebts,
      });
      setWorkspace(next.workspace);
      setAccounts(next.accounts);
      setCreditCards(next.creditCards);
      setInstallments(next.installments);
      setTransactions(next.transactions);
      setRecurringBills(next.recurringBills);
      setPautang(next.pautang);
      setBorrowedDebts(next.borrowedDebts);
      persistGuest(next);
    },
    [workspace, accounts, creditCards, installments, transactions, recurringBills, pautang, borrowedDebts, persistGuest]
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

  // Credit Cards
  const saveCreditCard = useCallback<FinanceContextValue['saveCreditCard']>(
    async (data, existingId) => {
      const clean = {
        bankName: clampStr(data.bankName, FIELD_LIMITS.bankName) || 'Bank',
        cardName: clampStr(data.cardName, FIELD_LIMITS.cardName) || 'Card',
        last4: clampStr(data.last4, FIELD_LIMITS.last4),
        totalLimit: clampNum(data.totalLimit),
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
    async (cardId, amount, fromAccountId) => {
      const card = creditCards.find((c) => c.id === cardId);
      const account = accounts.find((a) => a.id === fromAccountId);
      if (!card || amount <= 0) return;
      const curMonth = getCurrentMonthKey();
      const prevPaid = card.lastStatementPaidMonth === curMonth ? card.statementPaidAmount : 0;
      const nextPaid = clampNum(prevPaid + amount);
      const txId = generateId('tx');
      const nowISO = `${getTodayISO()}T12:00`;

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          creditCards: prev.creditCards.map((c) =>
            c.id === cardId
              ? { ...c, statementPaidAmount: nextPaid, lastStatementPaidMonth: curMonth }
              : c
          ),
          accounts: prev.accounts.map((a) =>
            a.id === fromAccountId ? { ...a, balance: clampNum(a.balance - amount, -100000000, 1000000000) } : a
          ),
          transactions: [
            {
              id: txId,
              userId: uid,
              type: 'payment',
              amount: clampNum(amount, 0.01),
              category: 'Credit Card Payment',
              merchant: `${card.bankName} ${card.cardName}`,
              platform: 'In-Store',
              paymentMethod: account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
              sourceId: fromAccountId,
              sourceLabel: account?.name || 'Account',
              dateISO: nowISO,
              notes: `Card statement payment from ${account?.name || 'account'}`,
              isForSomeoneElse: false,
              borrowerName: '',
              borrowerSettled: false,
              cutoffCycle: card.cutoffAssignment,
              isBilled: true,
              isSample: false,
            },
            ...prev.transactions,
          ],
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'creditCards', cardId), {
          statementPaidAmount: nextPaid,
          lastStatementPaidMonth: curMonth,
          updatedAt: serverTimestamp(),
        });
        if (account) {
          batch.update(doc(db, 'users', uid, 'accounts', fromAccountId), {
            balance: clampNum(account.balance - amount, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          userId: uid,
          type: 'payment',
          amount: clampNum(amount, 0.01),
          category: 'Credit Card Payment',
          merchant: clampStr(`${card.bankName} ${card.cardName}`, FIELD_LIMITS.merchant),
          platform: 'In-Store',
          paymentMethod: account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
          sourceId: fromAccountId,
          sourceLabel: clampStr(account?.name || 'Account', 60),
          dateISO: nowISO,
          notes: clampStr(`Card statement payment from ${account?.name || 'account'}`, FIELD_LIMITS.notes),
          isForSomeoneElse: false,
          borrowerName: '',
          borrowerSettled: false,
          cutoffCycle: card.cutoffAssignment,
          isBilled: true,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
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

  // Installments
  const saveInstallment = useCallback<FinanceContextValue['saveInstallment']>(
    async (data, existingId) => {
      const totalTerms = Math.min(60, Math.max(1, Math.round(data.totalTerms)));
      const paidTerms = Math.min(totalTerms, Math.max(0, Math.round(data.paidTerms)));
      const clean = {
        cardId: data.cardId,
        itemName: clampStr(data.itemName, FIELD_LIMITS.itemName) || 'Installment Item',
        merchant: clampStr(data.merchant, 60) || 'Merchant',
        totalAmount: clampNum(data.totalAmount),
        monthlyAmortization: clampNum(data.monthlyAmortization),
        startDate: clampStr(data.startDate, 10) || getTodayISO(),
        totalTerms,
        paidTerms,
        isBorrowed: Boolean(data.isBorrowed),
        borrowerName: data.isBorrowed ? clampStr(data.borrowerName, FIELD_LIMITS.borrowerName) : '',
        borrowerPaidCurrentMonth: Boolean(data.borrowerPaidCurrentMonth),
        cutoffOverride: data.cutoffOverride,
      };
      if (!isCloud) {
        updateGuestState((prev) => {
          if (existingId) {
            return {
              ...prev,
              installments: prev.installments.map((i) => (i.id === existingId ? { ...i, ...clean } : i)),
            };
          }
          const created: Installment = {
            id: generateId('inst'),
            userId: uid,
            ...clean,
            isSample: false,
          };
          return { ...prev, installments: [...prev.installments, created] };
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
            itemName: clean.itemName,
            merchant: clean.merchant,
            startDate: clean.startDate,
            totalAmount: clean.totalAmount,
            monthlyAmortization: clean.monthlyAmortization,
            totalTerms: clean.totalTerms,
            paidTerms: clean.paidTerms,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'installments', id), {
            userId: uid,
            ...clean,
            isSample: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `users/${uid}/installments/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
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
      const clean = {
        type: data.type,
        amount,
        category: clampStr(data.category, FIELD_LIMITS.category) || 'Other',
        merchant: clampStr(data.merchant, FIELD_LIMITS.merchant) || 'Merchant',
        platform: clampStr(data.platform, FIELD_LIMITS.platform) || 'In-Store',
        paymentMethod: data.paymentMethod,
        sourceId: clampStr(data.sourceId, 128),
        sourceLabel: clampStr(data.sourceLabel, 60),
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

  const deleteTransaction = useCallback<FinanceContextValue['deleteTransaction']>(
    async (id) => {
      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', uid, 'transactions', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/transactions/${id}`);
      }
    },
    [isCloud, uid, updateGuestState]
  );

  // Recurring Bills
  const saveRecurringBill = useCallback<FinanceContextValue['saveRecurringBill']>(
    async (data, existingId) => {
      const clean = {
        name: clampStr(data.name, FIELD_LIMITS.billName) || 'Recurring Bill',
        category: data.category,
        amount: clampNum(data.amount),
        dueDay: Math.min(31, Math.max(1, Math.round(data.dueDay))),
        cutoffCycle: data.cutoffCycle,
        lastPaidMonth: clampStr(data.lastPaidMonth, 7),
        defaultAccountId: clampStr(data.defaultAccountId, 128),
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
    async (billId, accountId, finalAmount) => {
      const bill = recurringBills.find((b) => b.id === billId);
      const account = accounts.find((a) => a.id === accountId);
      if (!bill) return;
      const effectiveAmount = clampNum(
        typeof finalAmount === 'number' && Number.isFinite(finalAmount) ? finalAmount : bill.amount
      );
      const curMonth = getCurrentMonthKey();
      const txId = generateId('tx');
      const nowISO = `${getTodayISO()}T10:00`;

      if (!isCloud) {
        updateGuestState((prev) => ({
          ...prev,
          recurringBills: prev.recurringBills.map((b) =>
            b.id === billId ? { ...b, amount: effectiveAmount, lastPaidMonth: curMonth } : b
          ),
          accounts: account
            ? prev.accounts.map((a) =>
                a.id === accountId
                  ? { ...a, balance: clampNum(a.balance - effectiveAmount, -100000000, 1000000000) }
                  : a
              )
            : prev.accounts,
          transactions:
            effectiveAmount > 0
              ? [
                  {
                    id: txId,
                    userId: uid,
                    type: 'expense',
                    amount: effectiveAmount,
                    category: bill.category === 'government' ? 'Government' : 'Bills & Utilities',
                    merchant: bill.name,
                    platform: 'In-Store',
                    paymentMethod:
                      account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
                    sourceId: accountId,
                    sourceLabel: account?.name || 'Account',
                    dateISO: nowISO,
                    notes: `Paid recurring bill (${bill.cutoffCycle} cutoff)`,
                    isForSomeoneElse: false,
                    borrowerName: '',
                    borrowerSettled: false,
                    cutoffCycle: bill.cutoffCycle,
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
        batch.update(doc(db, 'users', uid, 'recurringBills', billId), {
          amount: effectiveAmount,
          lastPaidMonth: curMonth,
          updatedAt: serverTimestamp(),
        });
        if (account && effectiveAmount > 0) {
          batch.update(doc(db, 'users', uid, 'accounts', accountId), {
            balance: clampNum(account.balance - effectiveAmount, -100000000, 1000000000),
            updatedAt: serverTimestamp(),
          });
        }
        if (effectiveAmount > 0) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            userId: uid,
            type: 'expense',
            amount: effectiveAmount,
            category: bill.category === 'government' ? 'Government' : 'Bills & Utilities',
            merchant: clampStr(bill.name, FIELD_LIMITS.merchant),
            platform: 'In-Store',
            paymentMethod:
              account?.type === 'ewallet' ? 'ewallet' : account?.type === 'cash' ? 'cash' : 'bank',
            sourceId: accountId,
            sourceLabel: clampStr(account?.name || 'Account', 60),
            dateISO: nowISO,
            notes: clampStr(`Paid recurring bill (${bill.cutoffCycle} cutoff)`, FIELD_LIMITS.notes),
            isForSomeoneElse: false,
            borrowerName: '',
            borrowerSettled: false,
            cutoffCycle: bill.cutoffCycle,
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
    [recurringBills, accounts, isCloud, uid, updateGuestState]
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

  // Sample Data Controls
  const clearSampleData = useCallback(async () => {
    if (!isCloud) {
      updateGuestState((prev) => ({
        workspace: { ...prev.workspace, hasSampleData: false },
        accounts: prev.accounts.filter((a) => !a.isSample),
        creditCards: prev.creditCards.filter((c) => !c.isSample),
        installments: prev.installments.filter((i) => !i.isSample),
        transactions: prev.transactions.filter((t) => !t.isSample),
        recurringBills: prev.recurringBills.filter((b) => !b.isSample),
        pautang: prev.pautang.filter((p) => !p.isSample),
        borrowedDebts: prev.borrowedDebts.filter((d) => !d.isSample),
      }));
      return;
    }

    try {
      const batch = writeBatch(db);
      accounts.filter((a) => a.isSample).forEach((a) => batch.delete(doc(db, 'users', uid, 'accounts', a.id)));
      creditCards.filter((c) => c.isSample).forEach((c) => batch.delete(doc(db, 'users', uid, 'creditCards', c.id)));
      installments.filter((i) => i.isSample).forEach((i) => batch.delete(doc(db, 'users', uid, 'installments', i.id)));
      transactions.filter((t) => t.isSample).forEach((t) => batch.delete(doc(db, 'users', uid, 'transactions', t.id)));
      recurringBills.filter((b) => b.isSample).forEach((b) => batch.delete(doc(db, 'users', uid, 'recurringBills', b.id)));
      pautang.filter((p) => p.isSample).forEach((p) => batch.delete(doc(db, 'users', uid, 'pautang', p.id)));
      borrowedDebts.filter((d) => d.isSample).forEach((d) => batch.delete(doc(db, 'users', uid, 'borrowedDebts', d.id)));
      batch.update(doc(db, 'users', uid), { hasSampleData: false, updatedAt: serverTimestamp() });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }, [isCloud, uid, accounts, creditCards, installments, transactions, recurringBills, pautang, borrowedDebts, updateGuestState]);

  const loadSampleData = useCallback(async () => {
    const sample = buildSampleDataset();
    if (!isCloud) {
      updateGuestState((prev) => ({
        workspace: { ...prev.workspace, hasSampleData: true },
        accounts: [
          ...prev.accounts.filter((a) => !a.isSample),
          ...sample.accounts.map((a) => ({ ...a, userId: uid })),
        ],
        creditCards: [
          ...prev.creditCards.filter((c) => !c.isSample),
          ...sample.creditCards.map((c) => ({ ...c, userId: uid })),
        ],
        installments: [
          ...prev.installments.filter((i) => !i.isSample),
          ...sample.installments.map((i) => ({ ...i, userId: uid })),
        ],
        transactions: [
          ...prev.transactions.filter((t) => !t.isSample),
          ...sample.transactions.map((t) => ({ ...t, userId: uid })),
        ],
        recurringBills: [
          ...prev.recurringBills.filter((b) => !b.isSample),
          ...sample.recurringBills.map((b) => ({ ...b, userId: uid })),
        ],
        pautang: [
          ...prev.pautang.filter((p) => !p.isSample),
          ...sample.pautang.map((p) => ({ ...p, userId: uid })),
        ],
        borrowedDebts: [
          ...prev.borrowedDebts.filter((d) => !d.isSample),
          ...sample.borrowedDebts.map((d) => ({ ...d, userId: uid })),
        ],
      }));
      return;
    }

    try {
      await seedFirestoreSampleData(uid);
      await updateDoc(doc(db, 'users', uid), { hasSampleData: true, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }, [isCloud, uid, seedFirestoreSampleData, updateGuestState]);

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
      saveCreditCard,
      updateCardCutoff,
      payCreditCardStatement,
      deleteCreditCard,
      saveInstallment,
      advanceInstallmentTerm,
      toggleInstallmentBorrowerPaid,
      deleteInstallment,
      addTransaction,
      toggleTransactionBorrowerSettled,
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
      clearSampleData,
      loadSampleData,
    }),
    [
      authMode,
      firebaseUser,
      authError,
      clearAuthError,
      workspace,
      accounts,
      creditCards,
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
      saveCreditCard,
      updateCardCutoff,
      payCreditCardStatement,
      deleteCreditCard,
      saveInstallment,
      advanceInstallmentTerm,
      toggleInstallmentBorrowerPaid,
      deleteInstallment,
      addTransaction,
      toggleTransactionBorrowerSettled,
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
      clearSampleData,
      loadSampleData,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider');
  return ctx;
}
