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

## 5. Native One-Tap "Continue with Google" Setup on Android
CapyPera includes native **One-Tap Continue with Google** (Android Credential Manager via `@capgo/capacitor-social-login`) wired to Firebase Authentication.

To let Google One-Tap work on your installed APK, register the Android app and signing **SHA-1** once in Firebase Console:
1. Open **Firebase Console** (`tactile-truck-k4cnq`) → **Project Settings** → **Your Apps** → **Add app** → **Android**.
2. Enter Android package name: **`com.capypera.app`**
3. Add your **SHA-1 signing certificate fingerprint**:
   - **If building via GitHub Actions**: Open the finished **Build & Release Android APK** run log and copy the `SHA1:` printed under **Print APK signing SHA-1 for Firebase Google Sign-In**.
   - **If building locally in Android Studio**: Run `./gradlew signingReport` inside `/android` and copy the `SHA1` under `Variant: debug` (and `release` if signing a release APK).
4. In **Google Cloud Console → APIs & Services → OAuth consent screen**, make sure the app is either **Published** or your Gmail accounts are listed under **Test users**.
5. **Email & Password Sign-In** and **Local Preview Mode** also work out of the box without any SHA-1 setup.
