<div align="center">
  <img src="public/icon.svg" alt="CapyPera Emblem" width="88" height="88" />
  <h1>CapyPera</h1>
  <p><strong>Your Companion for Every Peso</strong></p>
  <p>
    A calm, mobile-first Philippine Peso (<code>₱</code>) personal finance PWA and Capacitor Android app built for real-world Filipino cash flow—covering cash, e-wallets, 16+ Philippine bank &amp; fintech credit cards, 15th/30th salary cutoffs, BNPL online shopping, recurring bills, <em>pautang</em>, and <em>utang</em>.
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-15803D?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-16A34A?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-0F766E?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Firebase-Auth_%26_Firestore-D97706?style=flat-square&logo=firebase&logoColor=white" alt="Firebase" />
    <img src="https://img.shields.io/badge/Capacitor_8-Android-14532D?style=flat-square&logo=android&logoColor=white" alt="Capacitor Android" />
    <img src="https://img.shields.io/badge/PWA-Offline_Ready-2563EB?style=flat-square" alt="PWA Ready" />
  </p>
</div>

---

## ✨ Highlights

### 1. Swipeable Fintech Dashboard
- **3-in-1 Hero Card Deck:** Swipe horizontally between **Available Balance** (left ← **Credit Cards**, right → **Collectibles & Utang**) and swipe vertically (`↑↓`) through individual wallets, banks, credit cards, and receivables right inside the card deck.
- **Context-Aware Controls:** Action buttons and recent transaction feeds below the hero deck automatically adapt to whichever view is active (Liquid Accounts, Credit Cards, or Utang).
- **Dynamic Time-of-Day Greeting & Analytics:** Live morning/afternoon/evening greeting icons, 15th/30th salary cutoff breakdown, and spending analytics by category, platform, and monthly cash flow.

### 2. Philippine Wallets, Banks & Credit Card Catalog
- **Auto-Styled PH Accounts & Cards:** Built-in catalog covering **16 Philippine issuers**—**BPI, BDO, UnionBank, Metrobank, RCBC, Security Bank, EastWest, HSBC, PNB, Chinabank, Bank of Commerce, Maybank, AUB, Maya, Atome, and Zed**—with automatic card gradients, network badges (**Visa, Mastercard, AMEX, JCB, UnionPay**), and bank styling.
- **Madness Limit & Split Installments:** Track secondary **Madness Limits** separately from regular credit limits, monitor SOA & due dates, and tag card expenses or installments (`3/12`, `6/12`, etc.) as **Mine** vs. **Borrowed by Someone Else** to separate personal obligations from collectibles.
- **Transfers & ATM Withdrawals with Fees:** Transfer to listed banks, e-wallets, or external recipients and withdraw to Cash on Hand with optional **transaction / ATM fee** deductions factored into the source balance.

### 3. Consolidated Expenses, Online Shops (BNPL), Bills & Utang
- **Expenses & Online Shopping:** Log in-store or online orders (**Shopee, Lazada, TikTok Shop, Pinduoduo**, plus custom platforms) with optional **BNPL Installments** (`1, 3, 6, 9, 12` months) and selectable **first payment start dates**. Click any online shop card to inspect its full transaction history with quick edit & delete actions.
- **Recurring Bills & Gov't Contributions:** Track utilities (Meralco, Maynilad, fiber), rent, and **SSS / Pag-IBIG / PhilHealth** with fast monthly amount adjustments.
- **Pautang & Borrowed Debt Ledgers:** Record money lent (*pautang*) and money owed (*utang*) with partial/full collections, repayments, and overdue tracking.

### 4. Smart Notifications & Incoming Salary Confirmation
- **Swipe-to-Snooze Reminders:** Swipe any notification left or right to hide it for the rest of today—ongoing due reminders automatically reappear the following day until settled.
- **Incoming Salary Payday Alerts:** Get notified ahead of 15th/30th or monthly paydays to confirm the **final net amount received** and deposit directly into your chosen bank or e-wallet.

### 5. Cloud Sync, Privacy, Exports & Safety Controls
- **Multi-User Isolation:** Firebase Authentication (**Google Sign-In / Android One-Tap** and **Email/Password**) with private per-user Cloud Firestore storage (`users/{uid}/...`), plus an offline **Local Workspace** mode.
- **Backups & Reports:** Export transactions or full ledgers anytime to **Excel (`.xlsx`)**, **PDF**, **CSV**, and **JSON backup**.
- **3-Step Data Reset:** Dedicated **Clear & Reset All Data** workflow protected by 3-step verification, acknowledgments, typed confirmation, and countdown lock.
- **Adaptive Design & Themes:** Fluid typography/modal scaling across phones, tablets, and desktops with Day/Night modes and custom background color presets.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **UI & Motion** | React 19, TypeScript, Tailwind CSS v4, Lucide React, Motion |
| **Charts & Exports** | Recharts, SheetJS (`xlsx`), `jspdf`, `jspdf-autotable` |
| **Auth & Cloud Sync** | Firebase Auth, Cloud Firestore, `@capgo/capacitor-social-login` |
| **PWA & Native** | Vite 8, `vite-plugin-pwa` (Workbox offline caching), Capacitor 8 Android |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js 20+** and **npm**
- Optional: **Android Studio** (for building or running the native Android app)

### Run Locally (Web & PWA)
```bash
git clone https://github.com/gibirenegado/CapyPera.git
cd CapyPera
npm install
npm run dev
```
Open **`http://localhost:3000`**. Sign in with Google/Email via Firebase or choose **Continue in Local Workspace** to run offline in your browser.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start development server on port `3000` |
| `npm run lint` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm run build` | Build production web bundle and PWA assets into `dist/` |
| `npm run android:sync` | Build web bundle and sync into the Capacitor `/android` project |
| `npm run android:open` | Open `/android` directly in Android Studio |

---

## 📱 Android Build & Native Google Sign-In

The `/android` Capacitor project (`com.capypera.app`) comes pre-configured with CapyPera adaptive launcher icons and native Google One-Tap support.

1. Build and sync web assets:
   ```bash
   npm run android:sync
   ```
2. Open the **`android`** folder in Android Studio (`npm run android:open`) and run on a device/emulator, or build a debug APK directly:
   ```bash
   cd android
   ./gradlew assembleDebug        # macOS / Linux
   # gradlew.bat assembleDebug    # Windows
   ```

See **[ANDROID_STUDIO_GUIDE.md](ANDROID_STUDIO_GUIDE.md)** for full Android Studio and Firebase SHA-1 Google One-Tap setup instructions.

---

## 📁 Project Structure

```text
├── android/                  # Capacitor Android Studio project & adaptive launcher icons
├── public/                   # Minimalist SVG & PNG PWA / Apple touch icons
├── src/
│   ├── components/           # Dashboard, Wallets & Cards, Expenses, Calendar, Modals, Settings
│   ├── context/              # FinanceContext (Firestore sync + Local Workspace state)
│   ├── lib/                  # Firebase config, financial math, PH bank & card catalog
│   └── types/                # TypeScript domain models & validation limits
├── capacitor.config.ts       # Capacitor app ID & Android build config
├── firestore.rules           # Per-user Firestore security rules
└── vite.config.ts            # Vite + PWA service worker & manifest config
```

---

## 📄 License

Licensed under the **Apache-2.0** License.
