# THUNA AI — Android Default Digital Assistant Wrapper

Because web browsers cannot intercept an Android phone's hardware Power Button by themselves, this native Kotlin wrapper registers **THUNA AI** with Android's `VoiceInteractionService` and `android.intent.action.ASSIST`.

## Setup in Android Studio
1. Open this `android-assistant` folder as an existing Android project in Android Studio (or copy `app/src/main/*` into a new Empty Kotlin Activity project).
2. Update `thunaAppUrl` in `ThunaAssistActivity.kt` to your deployed HTTPS URL (recommended for mic & accelerometer permissions on real phones) or your laptop's LAN IP (`http://<LAN-IP>:5175`).
3. Build and install the APK onto your Android phone.
4. On the Android phone, open **Settings → Apps → Default apps → Digital assistant app** and select **THUNA AI**.
5. Hold the **Power Button** over any app (WhatsApp, Phone, Google Pay) — THUNA AI will pop up immediately!
