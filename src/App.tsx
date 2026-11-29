import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  LayoutDashboard,
  Moon,
  Plus,
  Settings,
  ShoppingBag,
  Sun,
  Wallet,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { AccountsView } from './components/AccountsView';
import { CalendarView } from './components/CalendarView';
import { CapybaraCoinLogo } from './components/CapybaraCoinLogo';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { NotificationsModal } from './components/NotificationsModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickAddModal, type QuickAddEntryMode } from './components/QuickAddModal';
import { SettingsView } from './components/SettingsView';
import { TransferModal } from './components/TransferModal';
import { WithdrawToCashModal } from './components/WithdrawToCashModal';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import {
  computeCardSummaries,
  computeNotificationSummary,
  computeShopBillingSummaries,
  getCurrentMonthKey,
} from './lib/financeMath';
import type { AccountType, ActiveTab, ExpensesSubTab, PaymentMethod } from './types/finance';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'wallets', label: 'Wallets & Cards', shortLabel: 'Wallets', icon: Wallet },
  { id: 'expenses', label: 'Expenses', shortLabel: 'Expenses', icon: ShoppingBag },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
];

const CapyPeraShell: React.FC = () => {
  const {
    authMode,
    workspace,
    isLoadingData,
    updateThemeSettings,
    pautang,
    borrowedDebts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [expensesSubTab, setExpensesSubTab] = useState<ExpensesSubTab>('spend');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<QuickAddEntryMode>('chooser');
  const [quickAddCardId, setQuickAddCardId] = useState<string | undefined>(undefined);
  const [quickAddPaymentMethod, setQuickAddPaymentMethod] = useState<PaymentMethod | undefined>(undefined);
  const [quickAddAccountId, setQuickAddAccountId] = useState<string | undefined>(undefined);
  const [quickAddDestType, setQuickAddDestType] = useState<AccountType | undefined>(undefined);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferFromId, setTransferFromId] = useState<string | undefined>(undefined);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const notificationCount = useMemo(() => {
    const monthKey = getCurrentMonthKey();
    const cardSummaries = computeCardSummaries(creditCards, installments, transactions, monthKey, recurringBills);
    const shopSummaries = computeShopBillingSummaries(shopAccounts, installments, transactions, monthKey);
    return computeNotificationSummary(pautang, borrowedDebts, cardSummaries, shopSummaries).totalCount;
  }, [pautang, borrowedDebts, creditCards, shopAccounts, installments, transactions, recurringBills]);

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--capy-bg)] text-[var(--capy-text)]">
        <CapybaraCoinLogo size="md" />
        <p className="text-sm font-medium text-[var(--capy-text-muted)]">Loading CapyPera...</p>
      </div>
    );
  }

  if (authMode === 'unauthenticated' || authMode === 'needs_verification') {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  const openQuickAdd = (
    mode: QuickAddEntryMode = 'chooser',
    opts?: {
      cardId?: string;
      paymentMethod?: PaymentMethod;
      accountId?: string;
      destType?: AccountType;
    }
  ) => {
    setQuickAddMode(mode);
    setQuickAddCardId(opts?.cardId);
    setQuickAddPaymentMethod(opts?.paymentMethod);
    setQuickAddAccountId(opts?.accountId);
    setQuickAddDestType(opts?.destType);
    setQuickAddOpen(true);
  };

  const openTransfer = (fromAccountId?: string) => {
    setTransferFromId(fromAccountId);
    setTransferOpen(true);
  };

  const navigateTo = (tab: ActiveTab, subTab?: ExpensesSubTab) => {
    if (tab === 'expenses' && subTab) {
      setExpensesSubTab(subTab);
    }
    setActiveTab(tab);
  };

  const toggleDayNight = () => {
    updateThemeSettings({
      themeMode: workspace.themeMode === 'dark' ? 'light' : 'dark',
      bgPreset: workspace.bgPreset,
      customBgHex: workspace.customBgHex,
    });
  };

  return (
    <div className="min-h-screen bg-[var(--capy-bg)] text-[var(--capy-text)] flex flex-col md:flex-row">
      {/* Desktop Glassmorphic Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col justify-between border-r border-[var(--capy-border)] glass-nav p-5 sticky top-0 h-screen">
        <div className="space-y-6">
          {/* Brand + Notification Bell */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <CapybaraCoinLogo size="sm" />
              <div className="min-w-0">
                <span className="font-display text-lg font-bold tracking-tight block leading-none">
                  CapyPera
                </span>
                <span className="text-[11px] text-[var(--capy-text-muted)] block mt-1 truncate">
                  Chill lang, basta may pera.
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications and due alerts"
              className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)]/80 hover:bg-[var(--capy-surface-muted)] shrink-0"
            >
              <Bell className="w-4 h-4" />
              {notificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {notificationCount > 9 ? '9+' : notificationCount}
                </span>
              )}
            </button>
          </div>

          {/* Primary Quick Add Button */}
          <button
            type="button"
            onClick={() => openQuickAdd('chooser')}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--capy-accent)] text-white text-sm font-semibold hover:opacity-90 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Quick Add Entry</span>
          </button>

          {/* Navigation */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-medium whitespace-nowrap ${
                    active
                      ? 'bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] font-semibold'
                      : 'text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]/70 hover:text-[var(--capy-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-medium whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-[var(--capy-accent-soft)] text-[var(--capy-accent)] font-semibold'
                  : 'text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]/70 hover:text-[var(--capy-text)]'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Settings &amp; Theme</span>
            </button>
          </nav>
        </div>

        {/* Bottom Workspace Controls */}
        <div className="pt-4 border-t border-[var(--capy-border)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{workspace.displayName}</p>
            <p className="text-[11px] text-[var(--capy-text-muted)] truncate">
              {authMode === 'authenticated' ? 'Cloud Sync' : 'Local Preview'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleDayNight}
            aria-label="Toggle day or night mode"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]"
          >
            {workspace.themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Glass Mobile Header (52px + safe area inset) */}
        <header className="md:hidden sticky top-0 z-30 pt-safe border-b border-[var(--capy-border)] glass-nav">
          <div className="h-13 px-4 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <CapybaraCoinLogo size="sm" />
              </div>
              <span className="font-display text-base font-bold tracking-tight">CapyPera</span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label="Open notifications and due alerts"
                className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]"
              >
                <Bell className="w-4 h-4" />
                {notificationCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold font-mono-num flex items-center justify-center">
                    {notificationCount > 9 ? '9+' : notificationCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={toggleDayNight}
                aria-label="Toggle theme"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]"
              >
                {workspace.themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-label="Open settings"
                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl ${
                  activeTab === 'settings'
                    ? 'bg-[var(--capy-accent-soft)] text-[var(--capy-accent)]'
                    : 'text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-40 md:pb-12">
          {isLoadingData ? (
            <div className="space-y-4">
              <div className="h-36 rounded-3xl glass-surface animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-44 rounded-3xl glass-surface animate-pulse" />
                <div className="h-44 rounded-3xl glass-surface animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  onNavigate={navigateTo}
                  onQuickAdd={() => openQuickAdd('chooser')}
                  onOpenDeposit={(accountId) => openQuickAdd('deposit', { accountId })}
                  onOpenTransfer={(fromId) => openTransfer(fromId)}
                />
              )}
              {activeTab === 'wallets' && (
                <AccountsView
                  onOpenDeposit={(opts) => openQuickAdd('deposit', opts)}
                  onOpenTransfer={(fromId) => openTransfer(fromId)}
                  onOpenCardExpenseModal={(cardId) =>
                    openQuickAdd('expense', { cardId, paymentMethod: 'credit_card' })
                  }
                />
              )}
              {activeTab === 'expenses' && (
                <ExpensesView
                  activeSubTab={expensesSubTab}
                  onSubTabChange={setExpensesSubTab}
                />
              )}
              {activeTab === 'calendar' && <CalendarView />}
              {activeTab === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Prominent Floating Action Button (FAB) */}
      <button
        type="button"
        onClick={() => openQuickAdd('chooser')}
        aria-label="Quick add entry"
        className="fixed right-4 bottom-20 md:right-7 md:bottom-7 z-40 h-14 w-14 rounded-2xl bg-[var(--capy-accent)] text-white shadow-lg flex items-center justify-center hover:opacity-95 active:scale-95"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Mobile Persistent Glass Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 h-16 pb-safe border-t border-[var(--capy-border)] glass-nav shadow-xl grid grid-cols-4 items-center">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 px-1 ${
                active ? 'text-[var(--capy-accent)] font-bold' : 'text-[var(--capy-text-muted)] font-medium'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] tracking-tight truncate max-w-full">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Quick Add Entry Modal */}
      {quickAddOpen && (
        <QuickAddModal
          open={quickAddOpen}
          initialMode={quickAddMode}
          initialCardId={quickAddCardId}
          initialPaymentMethod={quickAddPaymentMethod}
          initialAccountId={quickAddAccountId}
          initialDestType={quickAddDestType}
          onChooseWithdraw={() => {
            setQuickAddOpen(false);
            setWithdrawOpen(true);
          }}
          onChooseTransfer={() => {
            setQuickAddOpen(false);
            openTransfer();
          }}
          onClose={() => {
            setQuickAddOpen(false);
            setQuickAddCardId(undefined);
            setQuickAddPaymentMethod(undefined);
            setQuickAddAccountId(undefined);
            setQuickAddDestType(undefined);
          }}
        />
      )}

      <WithdrawToCashModal open={withdrawOpen} onClose={() => setWithdrawOpen(false)} />

      <TransferModal
        open={transferOpen}
        initialFromAccountId={transferFromId}
        onClose={() => {
          setTransferOpen(false);
          setTransferFromId(undefined);
        }}
      />

      <NotificationsModal
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onNavigate={navigateTo}
      />

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <CapyPeraShell />
      </FinanceProvider>
    </ErrorBoundary>
  );
}
