package com.veinry.app

import android.app.Application
import android.content.Context
import android.content.res.AssetManager
import android.os.Build
import android.util.Log
import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import java.io.File

class VeinryApplication : Application() {
    companion object {
        @Volatile
        lateinit var appContext: Context
            private set

        @Volatile
        var activeGameAssets: AssetManager? = null

        @Volatile
        var activeGameFilesDir: File? = null

        @Volatile
        var activeGameExternalFilesDir: File? = null

        @Volatile
        var activeGameDataDir: File? = null

        @Volatile
        var activeGameCacheDir: File? = null

        fun setGameRuntimeContext(
            assets: AssetManager,
            filesDir: File,
            externalFilesDir: File?,
            dataDir: File,
            cacheDir: File
        ) {
            activeGameAssets = assets
            activeGameFilesDir = filesDir
            activeGameExternalFilesDir = externalFilesDir
            activeGameDataDir = dataDir
            activeGameCacheDir = cacheDir
        }

        fun clearGameRuntimeContext() {
            activeGameAssets = null
            activeGameFilesDir = null
            activeGameExternalFilesDir = null
            activeGameDataDir = null
            activeGameCacheDir = null
        }
    }

    override fun onCreate() {
        super.onCreate()
        appContext = applicationContext
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val processName = getProcessName()
            if (processName != null && processName.endsWith(":game")) {
                WebView.setDataDirectorySuffix("game")
                ensureProcessLifecycleInitialized()
            }
        }
    }

    private fun ensureProcessLifecycleInitialized() {
        try {
            if (ProcessLifecycleOwner.get().lifecycle.currentState == Lifecycle.State.INITIALIZED) {
                Class.forName("androidx.lifecycle.LifecycleDispatcher")
                    .getMethod("init", Context::class.java)
                    .invoke(null, this)
                ProcessLifecycleOwner::class.java
                    .getMethod("init\$lifecycle_process", Context::class.java)
                    .invoke(null, this)
            }
            Log.i(
                "VeinryApplication",
                "Game process lifecycle state=${ProcessLifecycleOwner.get().lifecycle.currentState}"
            )
        } catch (t: Throwable) {
            Log.w("VeinryApplication", "ProcessLifecycleOwner init failed: ${t.message}")
        }
    }

    override fun getAssets(): AssetManager {
        return activeGameAssets ?: super.getAssets()
    }

    override fun getFilesDir(): File {
        return activeGameFilesDir ?: super.getFilesDir()
    }

    override fun getDataDir(): File {
        return activeGameDataDir ?: super.getDataDir()
    }

    override fun getExternalFilesDir(type: String?): File? {
        val base = activeGameExternalFilesDir ?: return super.getExternalFilesDir(type)
        return if (type.isNullOrEmpty()) {
            base
        } else {
            File(base, type).also { if (!it.isDirectory) it.mkdirs() }
        }
    }

    override fun getExternalFilesDirs(type: String?): Array<File> {
        if (activeGameExternalFilesDir == null) {
            return super.getExternalFilesDirs(type)
        }
        val dir = getExternalFilesDir(type)
        return if (dir != null) arrayOf(dir) else super.getExternalFilesDirs(type)
    }

    override fun getDatabasePath(name: String): File {
        val data = activeGameDataDir ?: return super.getDatabasePath(name)
        val dbDir = File(data, "databases")
        if (!dbDir.isDirectory) {
            dbDir.mkdirs()
        }
        return File(dbDir, name)
    }

    override fun getCacheDir(): File {
        return activeGameCacheDir ?: super.getCacheDir()
    }
}
