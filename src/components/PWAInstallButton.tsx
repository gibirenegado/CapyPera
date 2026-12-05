import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Installed as App</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          compact
            ? 'px-3 py-2 text-xs bg-[var(--capy-accent)] text-white hover:opacity-90'
            : 'px-4 py-2.5 text-sm bg-[var(--capy-accent)] text-white hover:opacity-90 shadow-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Install' : 'Install CapyPera App'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium border border-[var(--capy-border)] bg-[var(--capy-surface)] text-[var(--capy-text)] hover:bg-[var(--capy-surface-muted)] transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        }`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{isIOS ? 'Add to Home Screen' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl glass-modal animate-modal-in text-[var(--capy-text)] p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-semibold text-[var(--capy-text)]">
                {isIOS ? 'Install on iPhone / iPad' : 'Install CapyPera PWA'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-2 -mr-2 -mt-2 rounded-lg text-[var(--capy-text-muted)] hover:bg-[var(--capy-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-[var(--capy-text-muted)] list-decimal list-inside">
                <li>Tap the <strong>Share</strong> icon in Safari’s bottom toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch CapyPera like a native app.</li>
              </ol>
            ) : (
              <p className="mt-3 text-sm text-[var(--capy-text-muted)] leading-relaxed">
                Open your browser menu (Chrome on Android or Desktop) and select <strong>Install app</strong> or <strong>Add to Home screen</strong> to run CapyPera in standalone mode offline.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[var(--capy-accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
