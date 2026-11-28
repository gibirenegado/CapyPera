# CapyPera — Android Studio Build Guide

Your workspace includes a ready-to-open **Capacitor Android** project inside the `/android` folder (`com.capypera.app`).

## 1. Open in Android Studio
1. Download/sync this project folder to your computer (or pull from your repo).
2. Open **Android Studio** and choose **File → Open**.
3. Select the **`android`** subfolder inside the project root (not the outer root folder).
4. Wait for Android Studio to finish the initial **Gradle sync** (Android SDK 34/35 recommended).

## 2. Run on Emulator or Physical Phone
1. Enable **USB Debugging** on your Android device (or launch an Android Virtual Device in Device Manager).
2. Click the green **Run (`▶`)** button in Android Studio to install and launch **CapyPera** on your phone.

## 3. Build an APK or Play Store App Bundle (.aab)
1. In Android Studio, go to **Build → Generate Signed Bundle / APK...**
2. Choose **APK** (for direct phone installation) or **Android App Bundle** (for Google Play Store).
3. Create or select your keystore, pick **release**, and click **Finish**.

## 4. Updating Android After Web Code Changes
Whenever you edit the React/TypeScript files, re-bundle and copy updated assets into `/android` by running:

```bash
npm run android:sync
```

Then click **Run** or **Build** again in Android Studio (or run `npm run android:open`).

## 5. Firebase Authentication Notes on Android
- **Email & Password Sign-In** and **Local Preview Mode** work directly inside the Android WebView out of the box.
- **Google Sign-In inside WebView**: Standard `signInWithPopup` is blocked inside embedded Android WebViews by Google security policy. To support Google Sign-In on Android, either:
  1. Package the hosted app URL (`https://ais-pre-3eyzn66xprfnwovlxnc7dd-1007576332155.asia-southeast1.run.app`) as a **Trusted Web Activity (TWA)** using Bubblewrap (`npx @bubblewrap/cli init --manifest https://.../manifest.webmanifest`), or
  2. Add a Capacitor native Google Sign-In plugin and register your Android debug/release **SHA-1 fingerprint** in Firebase Console.
