package com.veinry.app

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.veinry.app.play.PlayClient
import com.veinry.app.play.PlayException
import java.util.concurrent.Executors

class GoogleLoginActivity : AppCompatActivity() {
    companion object {
        private const val SIGN_IN_URL = "https://accounts.google.com/EmbeddedSetup"
        private const val OAUTH_COOKIE = "oauth_token"
        private const val READ_EMAIL_JS =
            "(function(){var e=document.querySelector('[data-email]');return e?e.getAttribute('data-email'):'';})();"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var workingOverlay: LinearLayout
    private lateinit var workingStatusText: TextView
    private lateinit var urlSubtitle: TextView
    @Volatile
    private var exchanging = false
    @Volatile
    private var completed = false
    @Volatile
    private var disposed = false

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#11161F"))
            fitsSystemWindows = true
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#18202C"))
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }

        val backBtn = Button(this).apply {
            text = "Cancel"
            setTextColor(Color.parseColor("#ECEFF4"))
            setBackgroundColor(Color.parseColor("#243042"))
            setPadding(dp(14), dp(6), dp(14), dp(6))
            setOnClickListener {
                setResult(RESULT_CANCELED)
                finish()
            }
        }
        header.addView(backBtn)

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), 0, 0, 0)
        }
        titleCol.addView(TextView(this).apply {
            text = "Google Play Sign-In"
            textSize = 16f
            setTextColor(Color.parseColor("#ECEFF4"))
            setTypeface(typeface, android.graphics.Typeface.BOLD)
        })
        urlSubtitle = TextView(this).apply {
            text = "https://accounts.google.com • Direct to Google (encrypted token stored locally)"
            textSize = 11f
            setTextColor(Color.parseColor("#88C0D0"))
        }
        titleCol.addView(urlSubtitle)
        header.addView(titleCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(header)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3))
        }
        root.addView(progressBar)

        val frame = FrameLayout(this)
        webView = WebView(this)
        frame.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        workingOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#11161F"))
            visibility = View.GONE
            addView(ProgressBar(this@GoogleLoginActivity))
            workingStatusText = TextView(this@GoogleLoginActivity).apply {
                text = "Connecting Google Play session..."
                setTextColor(Color.parseColor("#ECEFF4"))
                setPadding(0, dp(12), 0, 0)
            }
            addView(workingStatusText)
        }
        frame.addView(
            workingOverlay,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        root.addView(frame, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)

        val cookies = CookieManager.getInstance()
        cookies.setAcceptCookie(true)
        cookies.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progressBar.isIndeterminate = newProgress == 0
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress >= 100) View.INVISIBLE else View.VISIBLE
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                if (disposed || exchanging || isFinishing || isDestroyed || url == null) return
                val parsedHost = try {
                    android.net.Uri.parse(url).host
                } catch (_: Exception) {
                    null
                }
                if (!parsedHost.isNullOrBlank()) {
                    urlSubtitle.text = "https://$parsedHost • Direct to Google (encrypted token stored locally)"
                }
                val oauthToken = cookieValue(CookieManager.getInstance().getCookie(url), OAUTH_COOKIE)
                if (oauthToken == null || exchanging) return
                view?.evaluateJavascript(READ_EMAIL_JS) { result ->
                    var email = result?.replace("\"", "")?.trim().orEmpty()
                    if (email == "null") email = ""
                    exchange(email, oauthToken)
                }
            }
        }

        cookies.removeAllCookies {
            cookies.flush()
            if (!disposed && !isFinishing && !isDestroyed) {
                webView.loadUrl(SIGN_IN_URL)
            }
        }
    }

    private fun exchange(email: String, oauthToken: String) {
        if (exchanging || disposed || isFinishing || isDestroyed) return
        exchanging = true
        val generation = PlayClient.sessionGeneration()
        workingOverlay.visibility = View.VISIBLE
        webView.visibility = View.INVISIBLE

        executor.execute {
            try {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        workingStatusText.text = "Exchanging Google Play token..."
                    }
                }
                PlayClient.signIn(this, email, oauthToken, generation)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        workingStatusText.text = "Verifying Minecraft ownership on Google Play..."
                    }
                }
                try {
                    PlayClient(this).use { it.verifyMinecraftOwnership(true) }
                } catch (e: PlayException) {
                    if (e.kind == PlayException.Kind.NOT_PURCHASED) {
                        PlayClient.signOut(this)
                        throw e
                    }
                }
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    completed = true
                    clearCookies()
                    Toast.makeText(this, "Google Play connected", Toast.LENGTH_SHORT).show()
                    setResult(RESULT_OK)
                    finish()
                }
            } catch (e: PlayException) {
                runOnUiThread {
                    clearCookies()
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    Toast.makeText(
                        this,
                        "Google Play sign-in failed: ${e.message ?: e.kind}",
                        Toast.LENGTH_LONG
                    ).show()
                    setResult(RESULT_CANCELED)
                    finish()
                }
            }
        }
    }

    private fun clearCookies() {
        CookieManager.getInstance().removeAllCookies(null)
        CookieManager.getInstance().flush()
    }

    private fun cookieValue(cookies: String?, name: String): String? {
        if (cookies == null) return null
        for (part in cookies.split(";")) {
            val trimmed = part.trim()
            val sep = trimmed.indexOf('=')
            if (sep > 0 && trimmed.substring(0, sep) == name) {
                val value = trimmed.substring(sep + 1)
                return value.ifEmpty { null }
            }
        }
        return null
    }

    override fun onDestroy() {
        disposed = true
        if (exchanging && !completed) {
            PlayClient.signOut(this)
        }
        executor.shutdownNow()
        webView.stopLoading()
        webView.destroy()
        clearCookies()
        super.onDestroy()
    }
}
