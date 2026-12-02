# THUNA AI — Android Default Digital Assistant App

This folder (`android-assistant/`) is a complete Android Studio Gradle project that registers **THUNA AI** as your phone's **Default Digital Assistant App** (`VoiceInteractionService` + `ASSIST` intent).

## How to Build & Install on Your Phone (Option B)
1. Install **Android Studio** on your laptop/PC (or open this folder in Android Studio).
2. Click **Open** in Android Studio and select the **`android-assistant`** folder inside this repository.
3. *(Optional)* Edit `app/src/main/res/values/strings.xml` and replace `https://YOUR-RENDER-URL.onrender.com/?assist=1` with your live Render URL.
   *(If you skip editing, the app will ask you to paste your Render URL once on first launch.)*
4. Connect your Android phone via USB (with **USB Debugging** enabled) and click **Run ▶** — or click **Build → Build Bundle(s) / APK(s) → Build APK(s)** and install the generated `app-debug.apk` on your phone.
5. On your Android phone, open:
   - **Settings → Apps → Default apps → Digital assistant app**
   - Select **THUNA AI** (if asked to confirm privacy/access, tap **OK**).
6. Now **hold the Power Button** (or swipe up from the bottom corner if gesture navigation is active) over any app (WhatsApp, Phone, Google Pay) — **THUNA AI** pops up as your phone's default voice assistant!
