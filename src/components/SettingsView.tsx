import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LogOut,
  Moon,
  Palette,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { BG_PRESETS, exportTransactionsToCSV } from '../lib/financeMath';
import type { BgPreset, ThemeMode } from '../types/finance';
import { CapybaraCoinLogo } from './CapybaraCoinLogo';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    authMode,
    firebaseUser,
    workspace,
    accounts,
    creditCards,
    shopAccounts,
    installments,
    transactions,
    recurringBills,
    pautang,
    borrowedDebts,
    updateThemeSettings,
    resetAllData,
    logout,
  } = useFinance();

  // Multi-Step Reset All Data Modal State
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2 | 3>(1);
  const [ackWipeLedger, setAckWipeLedger] = useState(false);
  const [ackResetSalary, setAckResetSalary] = useState(false);
  const [typedConfirm, setTypedConfirm] = useState('');
  const [countdownSec, setCountdownSec] = useState(3);
  const [resettingAll, setResettingAll] = useState(false);
  const [resetDoneBanner, setResetDoneBanner] = useState(false);

  useEffect(() => {
    if (!resetModalOpen || resetStep !== 3) return;
    setCountdownSec(3);
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetModalOpen, resetStep]);

  const openResetModal = () => {
    setResetStep(1);
    setAckWipeLedger(false);
    setAckResetSalary(false);
    setTypedConfirm('');
    setCountdownSec(3);
    setResetModalOpen(true);
  };

  const closeResetModal = () => {
    if (resettingAll) return;
    setResetModalOpen(false);
  };

  const handleConfirmFullReset = async () => {
    if (countdownSec > 0 || resettingAll) return;
    setResettingAll(true);
    try {
      await resetAllData();
      setResetModalOpen(false);
      setResetDoneBanner(true);
      window.setTimeout(() => setResetDoneBanner(false), 5000);
    } finally {
      setResettingAll(false);
    }
  };

  const handleThemeMode = async (mode: ThemeMode) => {
    await updateThemeSettings({
      themeMode: mode,
      bgPreset: workspace.bgPreset,
      customBgHex: workspace.customBgHex,
    });
  };

  const handlePreset = async (preset: BgPreset) => {
    await updateThemeSettings({
      themeMode: workspace.themeMode,
      bgPreset: preset,
      customBgHex: workspace.customBgHex,
    });
  };

  const handleCustomHex = async (hex: string) => {
    await updateThemeSettings({
      themeMode: workspace.themeMode,
      bgPreset: 'custom',
      customBgHex: hex,
    });
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      workspace,
      accounts,
      creditCards,
      shopAccounts,
      installments,
      transactions,
      recurringBills,
      pautang,
      borrowedDebts,
    };
    triggerDownload(
      `capypera-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const exportCSV = () => {
    const csv = exportTransactionsToCSV(transactions);
    triggerDownload(
      `capypera-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const totalRecordCount =
    accounts.length +
    creditCards.length +
    shopAccounts.length +
    installments.length +
    transactions.length +
    recurringBills.length +
    pautang.length +
    borrowedDebts.length;

  const step2Valid =
    ackWipeLedger &&
    ackResetSalary &&
    typedConfirm.trim().toUpperCase() === 'RESET ALL';

  return (
    <div className="space-y-6 max-w-4xl pb-16">
      {resetDoneBanner && (
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>All inputted data has been cleared and reset to a fresh workspace.</span>
        </div>
      )}

      {/* Profile & Sync Status */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <CapybaraCoinLogo size="md" animated={false} />
          <div className="min-w-0">
            <h1 className="text-lg font-bold break-words">{workspace.displayName}</h1>
            <p className="text-xs text-[var(--capy-text-muted)] break-all sm:break-words">
              {authMode === 'authenticated' && firebaseUser
                ? `${firebaseUser.email} · Synced privately to Cloud Firestore`
                : 'Local Preview Mode · Data stored in this browser'}
            </p>
            <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--capy-accent)] font-medium">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Multi-user workspace isolation active</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)] whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          <span>{authMode === 'guest' ? 'Sign In / Switch Workspace' : 'Sign Out'}</span>
        </button>
      </section>

      {/* Theme Mode & Background Color Picker */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[var(--capy-accent)]" />
            <div>
              <h2 className="text-base font-bold">Appearance &amp; Background Tint</h2>
              <p className="text-xs text-[var(--capy-text-muted)]">
                Switch Day/Night mode and pick a calm custom backdrop that adapts automatically
              </p>
            </div>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[var(--capy-surface-muted)] self-start">
            <button
              type="button"
              onClick={() => handleThemeMode('light')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                workspace.themeMode === 'light'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Day Mode</span>
            </button>
            <button
              type="button"
              onClick={() => handleThemeMode('dark')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                workspace.themeMode === 'dark'
                  ? 'bg-[var(--capy-surface)] text-[var(--capy-text)] shadow-xs'
                  : 'text-[var(--capy-text-muted)]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Night Mode</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {(Object.keys(BG_PRESETS) as Array<Exclude<BgPreset, 'custom'>>).map((key) => {
            const p = BG_PRESETS[key];
            const swatch = workspace.themeMode === 'dark' ? p.darkHex : p.lightHex;
            const active = workspace.bgPreset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handlePreset(key)}
                className={`rounded-2xl border p-3 text-left transition-colors ${
                  active
                    ? 'border-[var(--capy-accent)] ring-2 ring-[var(--capy-accent)]/25'
                    : 'border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]'
                }`}
              >
                <div
                  className="w-full h-9 rounded-xl border border-[var(--capy-border)] mb-2"
                  style={{ backgroundColor: swatch }}
                />
                <span className="text-xs font-semibold block truncate">{p.label}</span>
              </button>
            );
          })}

          {/* Custom Hex Color Picker */}
          <label
            className={`rounded-2xl border p-3 text-left cursor-pointer transition-colors ${
              workspace.bgPreset === 'custom'
                ? 'border-[var(--capy-accent)] ring-2 ring-[var(--capy-accent)]/25'
                : 'border-[var(--capy-border)] hover:bg-[var(--capy-surface-muted)]'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <input
                type="color"
                value={workspace.customBgHex}
                onChange={(e) => handleCustomHex(e.target.value)}
                className="w-full h-9 rounded-xl cursor-pointer bg-transparent border-0 p-0"
              />
            </div>
            <span className="text-xs font-semibold block truncate">Custom ({workspace.customBgHex})</span>
          </label>
        </div>
      </section>

      {/* Android & Desktop PWA Install */}
      <section className="rounded-3xl glass-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold">Install CapyPera App (PWA)</h2>
          <p className="text-xs text-[var(--capy-text-muted)] mt-0.5">
            Add CapyPera to your Android home screen or desktop for offline access and standalone full-screen mode.
          </p>
        </div>
        <PWAInstallButton />
      </section>

      {/* Data Backup & Export */}
      <section className="rounded-3xl glass-surface p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold">Data Backup &amp; Export</h2>
          <p className="text-xs text-[var(--capy-text-muted)] mt-0.5">
            Export your transaction history as CSV or save a full JSON backup anytime.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={exportCSV}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
          >
            <FileSpreadsheet className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Export Transactions (CSV)</span>
          </button>

          <button
            type="button"
            onClick={exportJSON}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
          >
            <Download className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Full Workspace Backup (JSON)</span>
          </button>
        </div>
      </section>

      {/* Danger Zone: Clear & Reset All Inputted Data */}
      <section className="rounded-3xl border border-rose-300/80 dark:border-rose-900/70 bg-rose-50/45 dark:bg-rose-950/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h2 className="text-base font-bold">Reset All App Data</h2>
          </div>
          <p className="text-xs text-[var(--capy-text-muted)]">
            Permanently wipe all inputted wallets, banks, credit cards, shop BNPL accounts, transactions, bills, pautang, utang, and salary budgets ({totalRecordCount} records). Requires 3-step verification.
          </p>
        </div>

        <button
          type="button"
          onClick={openResetModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4" />
          <span>Clear &amp; Reset All Data</span>
        </button>
      </section>

      {/* 3-Step Multi-Verification Reset Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeResetModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in p-4 sm:p-6 space-y-5 text-[var(--capy-text)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold leading-tight">
                    Clear All Data · Step {resetStep} of 3
                  </h3>
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Multi-step safety verification before wiping your ledger
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeResetModal}
                disabled={resettingAll}
                aria-label="Close reset modal"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress Bar */}
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 rounded-full transition-colors ${
                    resetStep >= step ? 'bg-rose-600' : 'bg-[var(--capy-surface-muted)]'
                  }`}
                />
              ))}
            </div>

            {/* STEP 1: Impact Review & Backup Suggestion */}
            {resetStep === 1 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                    The following inputted records will be permanently erased:
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Wallets &amp; Banks</span>
                      <strong className="font-mono-num">{accounts.length}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Credit Cards</span>
                      <strong className="font-mono-num">{creditCards.length}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Transactions</span>
                      <strong className="font-mono-num">{transactions.length}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Installments &amp; BNPL</span>
                      <strong className="font-mono-num">{installments.length + shopAccounts.length}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Recurring Bills</span>
                      <strong className="font-mono-num">{recurringBills.length}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--capy-surface)]/80 px-3 py-2 flex items-center justify-between">
                      <span className="text-[var(--capy-text-muted)]">Pautang &amp; Utang</span>
                      <strong className="font-mono-num">{pautang.length + borrowedDebts.length}</strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[var(--capy-text-muted)]">
                    Recommended: Download a full JSON backup before resetting.
                  </p>
                  <button
                    type="button"
                    onClick={exportJSON}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[var(--capy-border)] bg-[var(--capy-surface)] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--capy-accent)]" />
                    <span>Save Backup First</span>
                  </button>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeResetModal}
                    className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetStep(2)}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
                  >
                    Continue to Step 2
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Checkboxes & Typed Phrase */}
            {resetStep === 2 && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <label className="flex items-start gap-2.5 rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ackWipeLedger}
                      onChange={(e) => setAckWipeLedger(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-rose-600 shrink-0"
                    />
                    <span className="text-xs leading-relaxed">
                      I understand that <strong>all accounts, credit cards, shop BNPL profiles, transactions, bills, pautang, and utang</strong> will be permanently deleted.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-2xl border border-[var(--capy-border)] bg-[var(--capy-bg)] p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ackResetSalary}
                      onChange={(e) => setAckResetSalary(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-rose-600 shrink-0"
                    />
                    <span className="text-xs leading-relaxed">
                      I understand my <strong>salary cutoff allocations and custom platforms</strong> will be reset to ₱0 and empty.
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--capy-text-muted)] mb-1.5">
                    Type <strong className="text-rose-600 dark:text-rose-400 font-mono-num">RESET ALL</strong> to verify
                  </label>
                  <input
                    type="text"
                    value={typedConfirm}
                    onChange={(e) => setTypedConfirm(e.target.value)}
                    placeholder="RESET ALL"
                    autoFocus
                    className="w-full min-h-[44px] rounded-xl border border-[var(--capy-border)] bg-[var(--capy-bg)] px-3.5 text-sm font-mono-num uppercase tracking-wider"
                  />
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetStep(1)}
                    className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!step2Valid}
                    onClick={() => setResetStep(3)}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-sm font-semibold"
                  >
                    Final Verification
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Final Safety Countdown Lock */}
            {resetStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-rose-400/80 dark:border-rose-800 bg-rose-600/10 p-4 text-center space-y-2">
                  <ShieldAlert className="w-9 h-9 text-rose-600 dark:text-rose-400 mx-auto" />
                  <h4 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                    Final Warning — This Action Cannot Be Undone
                  </h4>
                  <p className="text-xs text-[var(--capy-text-muted)] leading-relaxed">
                    Once confirmed, CapyPera will erase all {totalRecordCount} stored records in{' '}
                    {authMode === 'authenticated' ? 'Cloud Firestore' : 'your local workspace'} and restore a blank slate.
                  </p>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={resettingAll}
                    onClick={closeResetModal}
                    className="flex-1 min-h-[44px] rounded-xl border border-[var(--capy-border)] text-sm font-medium"
                  >
                    Keep My Data
                  </button>
                  <button
                    type="button"
                    disabled={countdownSec > 0 || resettingAll}
                    onClick={handleConfirmFullReset}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold"
                  >
                    {resettingAll
                      ? 'Clearing All Data...'
                      : countdownSec > 0
                        ? `Wait (${countdownSec}s)...`
                        : 'Yes, Permanently Reset All'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
