package com.thuna.ai

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

class ThunaAssistActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val prefsName = "thuna_assist_prefs"
    private val keyUrl = "hosted_url"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        requestRuntimePermissions()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    request.grant(request.resources)
                }

                override fun onGeolocationPermissionsShowPrompt(
                    origin: String,
                    callback: GeolocationPermissions.Callback
                ) {
                    val granted = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
                        PackageManager.PERMISSION_GRANTED
                    callback.invoke(origin, granted, false)
                }
            }
        }
        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        loadOrPromptUrl()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        loadOrPromptUrl()
    }

    private fun requestRuntimePermissions() {
        val perms = mutableListOf(
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            perms.add(Manifest.permission.BLUETOOTH_CONNECT)
            perms.add(Manifest.permission.BLUETOOTH_SCAN)
        }
        requestPermissions(perms.toTypedArray(), 101)
    }

    private fun loadOrPromptUrl() {
        val prefs = getSharedPreferences(prefsName, MODE_PRIVATE)
        val saved = prefs.getString(keyUrl, null)
        val defaultUrl = getString(R.string.thuna_app_url)
        val target = saved ?: defaultUrl

        if (target.contains("YOUR-RENDER-URL")) {
            promptForHostedUrl()
        } else {
            val finalUrl = if (intent?.getBooleanExtra("assist_launch", false) == true &&
                !target.contains("assist=1")
            ) {
                val sep = if (target.contains("?")) "&" else "?"
                "$target${sep}assist=1"
            } else {
                target
            }
            webView.loadUrl(finalUrl)
        }
    }

    private fun promptForHostedUrl() {
        val input = EditText(this).apply {
            hint = "https://your-app.onrender.com/?assist=1"
            setText("https://")
        }
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 24, 48, 8)
            addView(input)
        }

        AlertDialog.Builder(this)
            .setTitle("Connect Hosted THUNA AI URL")
            .setMessage("Paste your Render HTTPS URL once to launch THUNA AI whenever you hold the Power Button.")
            .setView(container)
            .setCancelable(false)
            .setPositiveButton("Save & Launch") { _, _ ->
                val entered = input.text.toString().trim()
                if (entered.startsWith("http")) {
                    getSharedPreferences(prefsName, MODE_PRIVATE)
                        .edit()
                        .putString(keyUrl, entered)
                        .apply()
                    webView.loadUrl(entered)
                } else {
                    promptForHostedUrl()
                }
            }
            .show()
    }
}
