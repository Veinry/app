package com.veinry.app

import android.app.Application
import android.content.Context
import android.content.res.AssetManager
import android.os.Build
import android.webkit.WebView

class VeinryApplication : Application() {
    companion object {
        @Volatile
        lateinit var appContext: Context
            private set

        @Volatile
        var activeGameAssets: AssetManager? = null
    }

    override fun onCreate() {
        super.onCreate()
        appContext = applicationContext
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val processName = getProcessName()
            if (processName != null && processName.endsWith(":game")) {
                WebView.setDataDirectorySuffix("game")
            }
        }
    }

    override fun getAssets(): AssetManager {
        return activeGameAssets ?: super.getAssets()
    }
}
