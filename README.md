# CapyPera 🍊🪙

> *Chill lang, basta may pera.*

A calm, mobile-first Philippine Peso (`₱`) personal finance Progressive Web App (PWA) and Capacitor Android application built for everyday Filipino cash flow—covering cash, e-wallets, banks, bi-monthly (15th/30th) salary cutoffs, credit card installments with shared borrower tracking, online shopping, recurring bills, *pautang* (receivables), and *utang* (borrowed money).

---

## ✨ Features

- **Multi-User Isolation & Cloud Sync**
  - Firebase Authentication (Email/Password + Google Sign-In) with private per-user Firestore workspaces (`users/{uid}/...`).
  - Instant **Local Preview Mode** backed by browser storage for zero-setup exploration and offline testing.
- **Accounts, Wallets & Cash Balances**
  - Track **Cash on Hand**, **E-Wallets** (GCash, Maya, ShopeePay, GrabPay), and **Banks** (BPI, BDO, UnionBank, SeaBank, GoTyme).
  - Automatic balance adjustments when logging income, expenses, bill payments, pautang, or debt repayments.
- **Salary Cutoff Scheduler (Monthly & Bi-Monthly)**
  - Allocate budgets for **15th** and **30th** paydays and see real-time committed bills vs. remaining disposable cash per cutoff.
- **Credit Cards & Installment Tracker**
  - Compact clickable card grid showing utilization, available limit, SOA & due dates, and amount due; click any card to inspect full details.
  - Track ongoing installment plans (`3/12`, `6/12`, etc.) and tag items as **"Mine"** or **"Borrowed by Someone Else"** to split **My Share (₱)** vs. **Others' Share / Collectibles (₱)**.
  - Assign cards or specific installments to the **15th** or **30th** salary cutoff.
- **Online Shopping & BNPL Tracker**
  - Quick tags for **TikTok Shop, Shopee, Lazada, Pinduoduo**, plus custom platforms and payment modes (**COD, SPayLater, LazPayLater, E-Wallet, Bank, Credit Card**).
- **Recurring Bills, Gov't Contributions, Pautang & Borrowed Money**
  - Track rent, electricity (Meralco), water, fiber, and **SSS / Pag-IBIG / PhilHealth** with quick monthly final-bill adjustments for fluctuating utilities.
  - **Pautang (Lent)** ledger for receivables with partial/full collection and overdue alerts.
  - **Borrowed (Utang)** ledger for money borrowed from others with due-date tracking and repayment logging.
- **Transaction History & Exports**
  - Pop-out filter modal (search, month, entry type, payment mode, platform, specific card/account) and one-click export to **Excel (`.xlsx`)**, **PDF**, **CSV**, and **JSON backup**.
- **Calendar, Analytics & Custom Themes**
  - Interactive monthly calendar for paydays, SOA/due dates, bills, pautang, and borrowed due dates.
  - Spending analytics charts, Day/Night mode, calm color presets + custom hex background picker.
- **PWA & Native Android Ready**
  - Offline-capable PWA (`vite-plugin-pwa`) plus a pre-configured **Capacitor Android** project (`/android`) with custom CapyPera app icons.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion, Recharts
- **Backend / Sync:** Firebase Authentication & Cloud Firestore
- **Exports:** SheetJS (`xlsx`), `jspdf`, `jspdf-autotable`
- **Mobile / PWA:** `vite-plugin-pwa`, Capacitor 8 (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`)

---

## 🚀 Getting Started (Web)

### 1. Clone & Install
```bash
git clone https://github.com/<your-username>/capypera.git
cd capypera
npm install
```

### 2. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000` in your browser. You can explore right away in **Local Preview Mode** or connect your own Firebase project (`firebase-applet-config.json` / Firestore rules).

### 3. Available Scripts
- `npm run dev` — Start Vite dev server on port `3000`
- `npm run build` — Build production web bundle + PWA service worker into `dist/`
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run android:sync` — Build web assets and sync into `/android` (`npm run build && npx cap sync android`)
- `npm run android:open` — Open `/android` directly in Android Studio

---

## 📱 Building the Android App (Android Studio)

The `/android` Capacitor project (`com.capypera.app`) is already configured with the CapyPera launcher icons.

1. Sync the latest web build:
   ```bash
   npm run android:sync
   ```
2. Open **Android Studio → File → Open** and select the **`android`** subfolder (or run `npm run android:open`).
3. Wait for Gradle sync to finish, then click **Run (`▶`)** or **Build → Generate Signed Bundle / APK...**.

Or build a debug APK directly from the terminal:
```bash
cd android
./gradlew assembleDebug        # macOS / Linux
# gradlew.bat assembleDebug    # Windows
```
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`

> **Note on Google Sign-In on Android:** Email/Password sign-in and Local Preview Mode work directly inside the Android WebView. For Google Sign-In on Android, register your keystore SHA-1 with a native Google Sign-In plugin or wrap the deployed PWA URL as a Trusted Web Activity (TWA).

---

## 📁 Project Structure

```text
├── android/                  # Capacitor Android Studio project & launcher icons
├── public/                   # App logos (PNG/SVG), PWA icons & manifest assets
├── src/
│   ├── components/           # Dashboard, Accounts, Cards, Bills/Pautang/Borrowed, Calendar, Settings
│   ├── context/              # FinanceContext (Firebase + Local Preview state & actions)
│   ├── lib/                  # Firebase setup, financial math, Philippine sample dataset
│   └── types/                # TypeScript domain models & field limits
├── capacitor.config.ts       # Capacitor app ID & webDir configuration
├── firestore.rules           # Per-user Firestore security rules
└── vite.config.ts            # Vite + PWA build config
```

---

## 📄 License

Apache-2.0
