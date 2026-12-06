package com.veinry.app

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.AssetManager
import android.content.res.Resources
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.util.Log
import android.widget.Toast
import com.google.android.gms.games.PlayGamesSdk
import com.mojang.minecraftpe.MainActivity
import java.io.File
import java.security.Security
import java.util.concurrent.ConcurrentHashMap

class MinecraftActivity : MainActivity() {
    companion object {
        private const val TAG = "VeinryMinecraft"
        const val ACTION_GAME_EXITED = "com.veinry.app.GAME_EXITED"
        const val ACTION_STOP_GAME = "com.veinry.app.STOP_GAME"

        const val EXTRA_PROFILE_ID = "com.veinry.app.extra.PROFILE_ID"
        const val EXTRA_VERSION_NAME = "com.veinry.app.extra.VERSION_NAME"
        const val EXTRA_BASE_APK = "com.veinry.app.extra.BASE_APK"
        const val EXTRA_SPLIT_APKS = "com.veinry.app.extra.SPLIT_APKS"
        const val EXTRA_NATIVE_LIB_DIR = "com.veinry.app.extra.NATIVE_LIB_DIR"
        const val EXTRA_STORAGE_FILES_DIR = "com.veinry.app.extra.STORAGE_FILES_DIR"
        const val EXTRA_STORAGE_EXTERNAL_FILES_DIR = "com.veinry.app.extra.STORAGE_EXTERNAL_FILES_DIR"
        const val EXTRA_STORAGE_DATA_DIR = "com.veinry.app.extra.STORAGE_DATA_DIR"
        const val EXTRA_STORAGE_CACHE_DIR = "com.veinry.app.extra.STORAGE_CACHE_DIR"
    }

    private var gameAssetManager: AssetManager? = null
    private var gameResources: Resources? = null
    private var gameRuntimeStarted = false
    private val storageDirectoryCache = ConcurrentHashMap<String, File>()
    private var stopReceiverRegistered = false

    private val stopGameReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == ACTION_STOP_GAME && !isFinishing) {
                finishAndRemoveTask()
            }
        }
    }

    private fun abortCreateWithMessage(message: String) {
        VeinryApplication.clearGameRuntimeContext()
        gameRuntimeStarted = false
        intent?.putExtra("veinry_abort_create", true)
        super.onCreate(null)
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        window.setBackgroundDrawable(ColorDrawable(Color.BLACK))

        if (savedInstanceState != null) {
            intent?.putExtra("veinry_abort_create", true)
            super.onCreate(null)
            finish()
            return
        }

        val baseApk = intent.getStringExtra(EXTRA_BASE_APK).orEmpty()
        val splitApks = intent.getStringArrayListExtra(EXTRA_SPLIT_APKS) ?: arrayListOf()
        val nativeLibDir = intent.getStringExtra(EXTRA_NATIVE_LIB_DIR).orEmpty()

        if (baseApk.isBlank() || nativeLibDir.isBlank()) {
            Log.e(TAG, "Missing baseApk ($baseApk) or nativeLibDir ($nativeLibDir)")
            abortCreateWithMessage("Failed to start Minecraft: missing APK or native library path.")
            return
        }

        try {
            val assets = createGameAssetManager(baseApk, splitApks)
            gameAssetManager = assets
            gameResources = Resources(assets, resources.displayMetrics, resources.configuration)
            VeinryApplication.setGameRuntimeContext(
                assets = assets,
                filesDir = filesDir,
                externalFilesDir = getExternalFilesDir(null),
                dataDir = dataDir,
                cacheDir = cacheDir
            )

            setupSecurityProvider()
            try {
                PlayGamesSdk.initialize(this)
            } catch (t: Throwable) {
                Log.w(TAG, "PlayGamesSdk init warning: ${t.message}")
            }
            configureFirebaseExtras()
            loadMinecraftNativeLibraries(nativeLibDir)

            val filter = IntentFilter(ACTION_STOP_GAME)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(stopGameReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("DEPRECATION")
                registerReceiver(stopGameReceiver, filter)
            }
            stopReceiverRegistered = true

            gameRuntimeStarted = true
            super.onCreate(null)
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to start Minecraft runtime: ${t.message}", t)
            abortCreateWithMessage("Failed to start Minecraft: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    override fun onNewIntent(newIntent: Intent) {
        super.onNewIntent(newIntent)
        val currentBase = intent?.getStringExtra(EXTRA_BASE_APK).orEmpty()
        val nextBase = newIntent.getStringExtra(EXTRA_BASE_APK).orEmpty()
        val currentProfile = intent?.getStringExtra(EXTRA_PROFILE_ID).orEmpty()
        val nextProfile = newIntent.getStringExtra(EXTRA_PROFILE_ID).orEmpty()
        if (nextBase.isNotBlank() && (nextBase != currentBase || nextProfile != currentProfile)) {
            Log.i(TAG, "Switching game instance ($currentProfile -> $nextProfile); restarting :game process")
            finishAndRemoveTask()
        }
    }

    @SuppressLint("DiscouragedPrivateApi")
    private fun createGameAssetManager(baseApk: String, splitApks: List<String>): AssetManager {
        val assets = AssetManager::class.java.getDeclaredConstructor().newInstance()
        val addAssetPath = AssetManager::class.java.getMethod("addAssetPath", String::class.java)

        val paths = linkedSetOf<String>()
        if (File(baseApk).isFile) {
            paths.add(baseApk)
        } else {
            throw IllegalStateException("Minecraft base APK not found: $baseApk")
        }
        for (split in splitApks) {
            if (File(split).isFile) {
                paths.add(split)
            }
        }
        paths.add(applicationContext.packageResourcePath)

        for (path in paths) {
            val cookie = addAssetPath.invoke(assets, path) as? Int ?: 0
            Log.i(TAG, "addAssetPath($path) -> $cookie")
        }
        return assets
    }

    private fun setupSecurityProvider() {
        try {
            Security.insertProviderAt(org.conscrypt.Conscrypt.newProvider(), 1)
        } catch (t: Throwable) {
            Log.w(TAG, "Conscrypt init warning: ${t.message}")
        }
    }

    private fun getGameStringResource(name: String): String? {
        val res = gameResources ?: return null
        return try {
            val id = res.getIdentifier(name, "string", "com.mojang.minecraftpe")
            if (id != 0) res.getString(id).takeIf { it.isNotBlank() } else null
        } catch (_: Throwable) {
            null
        }
    }

    private fun configureFirebaseExtras() {
        val appId = getGameStringResource("google_app_id")
            ?: "1:486187589451:android:b2331110821fe2304bd2ce"
        val apiKey = getGameStringResource("google_api_key")
            ?: getGameStringResource("google_crash_reporting_api_key")
            ?: ""
        val projectId = getGameStringResource("project_id")
            ?: "minecraft-bedrock-57580"
        val senderId = getGameStringResource("gcm_defaultSenderId")
            ?: "486187589451"

        intent.putExtra("MINECRAFT_FIREBASE_APP_ID", appId)
        intent.putExtra("MINECRAFT_FIREBASE_API_KEY", apiKey)
        intent.putExtra("MINECRAFT_FIREBASE_PROJECT_ID", projectId)
        intent.putExtra("MINECRAFT_FIREBASE_SENDER_ID", senderId)
    }

    @SuppressLint("UnsafeDynamicallyLoadedCode")
    private fun loadMinecraftNativeLibraries(nativeLibDir: String) {
        val dir = File(nativeLibDir)
        if (!dir.isDirectory) {
            throw IllegalStateException("Minecraft native library directory not found: $nativeLibDir")
        }

        val extractedFirstLibs = listOf(
            "libc++_shared.so",
            "libHttpClient.Android.so",
            "libfmod.so",
            "libMediaDecoders_Android.so",
        )

        for (libName in extractedFirstLibs) {
            val file = File(dir, libName)
            if (file.isFile && file.length() > 0L) {
                Log.i(TAG, "Loading extracted $libName")
                System.load(file.absolutePath)
            }
        }

        // Load clean Microsoft SDK libraries bundled with the launcher (not Pairip-wrapped)
        for (bundledName in listOf("PlayFabMultiplayer", "maesdk")) {
            Log.i(TAG, "Loading bundled lib$bundledName.so")
            System.loadLibrary(bundledName)
        }

        val mallocRedirect = File(dir, "libMallocRedirect.so")
        if (mallocRedirect.isFile && mallocRedirect.length() > 0L) {
            Log.i(TAG, "Loading extracted libMallocRedirect.so")
            System.load(mallocRedirect.absolutePath)
        }

        val mcpe = File(dir, "libminecraftpe.so")
        if (!mcpe.isFile || mcpe.length() == 0L) {
            throw IllegalStateException("libminecraftpe.so not found in $nativeLibDir")
        }
        Log.i(TAG, "Loading libminecraftpe.so")
        System.load(mcpe.absolutePath)

        // Satisfy GameActivity's android.app.lib_name metadata check
        System.loadLibrary("veinry_game")
    }

    override fun getAssets(): AssetManager {
        return gameAssetManager ?: super.getAssets()
    }

    private fun resolveStorageDir(extraName: String, fallback: () -> File?): File {
        val path = intent?.getStringExtra(extraName)
        if (path.isNullOrBlank()) {
            return (fallback() ?: super.getFilesDir()).also { if (!it.isDirectory) it.mkdirs() }
        }
        return storageDirectoryCache.getOrPut("$extraName\u0000$path") {
            File(path).also { if (!it.isDirectory) it.mkdirs() }
        }
    }

    override fun getFilesDir(): File {
        return resolveStorageDir(EXTRA_STORAGE_FILES_DIR) { super.getFilesDir() }
    }

    override fun getDataDir(): File {
        return resolveStorageDir(EXTRA_STORAGE_DATA_DIR) { super.getDataDir() }
    }

    override fun getExternalFilesDir(type: String?): File? {
        val baseDir = resolveStorageDir(EXTRA_STORAGE_EXTERNAL_FILES_DIR) {
            super.getExternalFilesDir(null)
        }
        return if (type.isNullOrEmpty()) {
            baseDir
        } else {
            File(baseDir, type).also { if (!it.isDirectory) it.mkdirs() }
        }
    }

    override fun getExternalFilesDirs(type: String?): Array<File> {
        val dir = getExternalFilesDir(type)
        return if (dir != null) arrayOf(dir) else super.getExternalFilesDirs(type)
    }

    override fun getInternalStoragePath(): String {
        return getFilesDir().absolutePath
    }

    override fun getExternalStoragePath(): String {
        return (getExternalFilesDir(null) ?: getFilesDir()).absolutePath
    }

    override fun getDatabasePath(name: String): File {
        val dbDir = File(getDataDir(), "databases")
        if (!dbDir.isDirectory) {
            dbDir.mkdirs()
        }
        return File(dbDir, name)
    }

    override fun getCacheDir(): File {
        return resolveStorageDir(EXTRA_STORAGE_CACHE_DIR) { super.getCacheDir() }
    }

    override fun onDestroy() {
        val profileId = intent?.getStringExtra(EXTRA_PROFILE_ID).orEmpty()
        if (stopReceiverRegistered) {
            try {
                unregisterReceiver(stopGameReceiver)
            } catch (_: Throwable) {
            }
            stopReceiverRegistered = false
        }
        VeinryApplication.clearGameRuntimeContext()
        try {
            sendBroadcast(
                Intent(ACTION_GAME_EXITED).apply {
                    setPackage(packageName)
                    putExtra(EXTRA_PROFILE_ID, profileId)
                }
            )
        } catch (_: Throwable) {
        }

        try {
            super.onDestroy()
        } finally {
            if (gameRuntimeStarted && isFinishing) {
                Process.killProcess(Process.myPid())
            }
        }
    }
}
