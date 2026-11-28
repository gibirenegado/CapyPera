import React, { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { BG_PRESETS, exportTransactionsToCSV } from '../lib/financeMath';
import type { BgPreset, ThemeMode } from '../types/finance';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    authMode,
    firebaseUser,
    workspace,
    accounts,
    creditCards,
    installments,
    transactions,
    recurringBills,
    pautang,
    borrowedDebts,
    updateThemeSettings,
    clearSampleData,
    loadSampleData,
    logout,
  } = useFinance();

  const [busySample, setBusySample] = useState(false);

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

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Profile & Sync Status */}
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/src/assets/images/capybara_mascot_avatar_1795847210891.jpg"
            alt="CapyPera Mascot"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover border border-[var(--capy-border)] shrink-0"
          />
          <div>
            <h1 className="text-lg font-bold">{workspace.displayName}</h1>
            <p className="text-xs text-[var(--capy-text-muted)]">
              {authMode === 'authenticated' && firebaseUser
                ? `${firebaseUser.email} · Synced privately to Cloud Firestore`
                : 'Local Preview Mode · Data stored in this browser'}
            </p>
            <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--capy-accent)] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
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
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[var(--capy-accent)]" />
            <div>
              <h2 className="text-base font-bold">Appearance & Background Tint</h2>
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
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold">Install CapyPera App (PWA)</h2>
          <p className="text-xs text-[var(--capy-text-muted)] mt-0.5">
            Add CapyPera to your Android home screen or desktop for offline access and standalone full-screen mode.
          </p>
        </div>
        <PWAInstallButton />
      </section>

      {/* Data Backup & Sample Data Controls */}
      <section className="rounded-3xl border border-[var(--capy-border)] bg-[var(--capy-surface)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold">Data Backup & Demo Dataset</h2>
          <p className="text-xs text-[var(--capy-text-muted)] mt-0.5">
            Export your ledger anytime or clear/reload the Philippine sample dataset.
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

          <a
            href="/capypera-logo.png"
            download="capypera-logo.png"
            className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
          >
            <Download className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Download App Logo (PNG)</span>
          </a>

          <a
            href="/capypera-logo.svg"
            download="capypera-logo.svg"
            className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
          >
            <Download className="w-4 h-4 text-[var(--capy-accent)]" />
            <span>Download App Logo (SVG)</span>
          </a>

          {workspace.hasSampleData ? (
            <button
              type="button"
              disabled={busySample}
              onClick={async () => {
                setBusySample(true);
                try {
                  await clearSampleData();
                } finally {
                  setBusySample(false);
                }
              }}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-4 h-4" />
              <span>{busySample ? 'Clearing...' : 'Clear Sample Data'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busySample}
              onClick={async () => {
                setBusySample(true);
                try {
                  await loadSampleData();
                } finally {
                  setBusySample(false);
                }
              }}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[var(--capy-border)] text-xs font-semibold hover:bg-[var(--capy-surface-muted)]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{busySample ? 'Loading...' : 'Load Philippine Sample Data'}</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
