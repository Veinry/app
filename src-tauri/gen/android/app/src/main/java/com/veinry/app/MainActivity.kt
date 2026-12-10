package com.veinry.app

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var lastTopCssPx = 0
  private var lastBottomCssPx = 0

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)
    window.decorView.setBackgroundColor(Color.parseColor("#0E131B"))
    VeinryCompanionPlugin.handleDeepLinkIntent(intent)

    val rootView = findViewById<View>(android.R.id.content)
    rootView?.setOnApplyWindowInsetsListener { view, insets ->
      val density = resources.displayMetrics.density.coerceAtLeast(1f)
      val topPx: Int
      val bottomPx: Int
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val sys = insets.getInsets(
          WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
        )
        topPx = sys.top
        bottomPx = sys.bottom
      } else {
        @Suppress("DEPRECATION")
        topPx = insets.systemWindowInsetTop
        @Suppress("DEPRECATION")
        bottomPx = insets.systemWindowInsetBottom
      }
      lastTopCssPx = kotlin.math.ceil((topPx / density).toDouble()).toInt()
      lastBottomCssPx = kotlin.math.ceil((bottomPx / density).toDouble()).toInt()
      pushSafeAreaCssVars(view)
      insets
    }
  }

  override fun onResume() {
    super.onResume()
    findViewById<View>(android.R.id.content)?.let { pushSafeAreaCssVars(it) }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    VeinryCompanionPlugin.handleDeepLinkIntent(intent)
  }

  private fun pushSafeAreaCssVars(root: View) {
    val webView = findWebView(root) ?: return
    val top = lastTopCssPx
    val bottom = lastBottomCssPx
    val js =
      "if(document.documentElement){" +
        "document.documentElement.style.setProperty('--veinry-safe-top','${top}px');" +
        "document.documentElement.style.setProperty('--veinry-safe-bottom','${bottom}px');" +
        "}"
    webView.post { webView.evaluateJavascript(js, null) }
  }

  private fun findWebView(view: View): WebView? {
    if (view is WebView) return view
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) {
        val found = findWebView(view.getChildAt(i))
        if (found != null) return found
      }
    }
    return null
  }
}
