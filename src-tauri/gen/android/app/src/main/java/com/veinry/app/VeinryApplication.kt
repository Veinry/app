package com.veinry.app

import android.app.Application
import android.content.Context
import android.content.res.AssetManager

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
    }

    override fun getAssets(): AssetManager {
        return activeGameAssets ?: super.getAssets()
    }
}
