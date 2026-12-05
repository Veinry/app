package com.veinry.app

import android.app.Activity
import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

@InvokeArg
class ImportPackArgs {
    var filePath: String = ""
}

@InvokeArg
class OpenUrlArgs {
    var url: String = ""
}

@InvokeArg
class InspectApkArgs {
    var apkPath: String = ""
}

@InvokeArg
class LaunchMinecraftGameArgs {
    var profileId: String = ""
    var versionName: String = ""
    var baseApkPath: String = ""
    var splitApkPaths: List<String> = emptyList()
    var nativeLibDir: String = ""
    var storageFilesDir: String = ""
    var storageExternalFilesDir: String = ""
    var storageDataDir: String = ""
    var storageCacheDir: String = ""
}

@TauriPlugin
class VeinryCompanionPlugin(private val activity: Activity) : Plugin(activity) {
    companion object {
        private const val MINECRAFT_PACKAGE = "com.mojang.minecraftpe"
        private const val PLAY_STORE_INSTALLER = "com.android.vending"
    }

    private val ioExecutor = Executors.newSingleThreadExecutor()
    @Volatile
    private var activeGameProfileId: String? = null
    private var exitReceiverRegistered = false

    private val gameExitReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val exitedProfileId = intent?.getStringExtra(MinecraftActivity.EXTRA_PROFILE_ID)
                ?.takeIf { it.isNotBlank() }
                ?: activeGameProfileId
            activeGameProfileId = null
            val payload = JSObject()
            payload.put("profileId", exitedProfileId ?: "")
            trigger("gameExited", payload)
        }
    }

    override fun load(webView: WebView) {
        super.load(webView)
        if (!exitReceiverRegistered) {
            val filter = IntentFilter(MinecraftActivity.ACTION_GAME_EXITED)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                activity.applicationContext.registerReceiver(
                    gameExitReceiver,
                    filter,
                    Context.RECEIVER_NOT_EXPORTED
                )
            } else {
                @Suppress("DEPRECATION")
                activity.applicationContext.registerReceiver(gameExitReceiver, filter)
            }
            exitReceiverRegistered = true
        }
    }

    @Command
    fun getMinecraftInfo(invoke: Invoke) {
        val ret = JSObject()
        ret.put("packageName", MINECRAFT_PACKAGE)
        try {
            val pm = activity.packageManager
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(MINECRAFT_PACKAGE, PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(MINECRAFT_PACKAGE, 0)
            }

            val installer = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    pm.getInstallSourceInfo(MINECRAFT_PACKAGE).installingPackageName
                } else {
                    @Suppress("DEPRECATION")
                    pm.getInstallerPackageName(MINECRAFT_PACKAGE)
                }
            } catch (_: Exception) {
                null
            }

            val appInfo = info.applicationInfo
            val splits = JSArray()
            appInfo?.splitPublicSourceDirs?.forEach { splits.put(it) }

            val abi = if (Build.SUPPORTED_64_BIT_ABIS.isNotEmpty()) {
                Build.SUPPORTED_64_BIT_ABIS[0]
            } else {
                Build.SUPPORTED_ABIS.firstOrNull() ?: "arm64-v8a"
            }

            val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }

            ret.put("installed", true)
            ret.put("isPlayStore", PLAY_STORE_INSTALLER == installer)
            ret.put("versionName", info.versionName ?: "latest")
            ret.put("versionCode", versionCode)
            ret.put("sourceDir", appInfo?.sourceDir)
            ret.put("splitSourceDirs", splits)
            ret.put("deviceAbi", abi)
        } catch (_: Exception) {
            ret.put("installed", false)
            ret.put("isPlayStore", false)
            ret.put("versionName", null)
            ret.put("versionCode", null)
            ret.put("sourceDir", null)
            ret.put("splitSourceDirs", JSArray())
            ret.put("deviceAbi", Build.SUPPORTED_ABIS.firstOrNull() ?: "arm64-v8a")
        }
        invoke.resolve(ret)
    }

    @Command
    fun inspectApkArchive(invoke: Invoke) {
        val args = invoke.parseArgs(InspectApkArgs::class.java)
        val ret = JSObject()
        try {
            val pm = activity.packageManager
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageArchiveInfo(args.apkPath, PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageArchiveInfo(args.apkPath, 0)
            }
            if (info != null) {
                val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    info.longVersionCode
                } else {
                    @Suppress("DEPRECATION")
                    info.versionCode.toLong()
                }
                ret.put("valid", true)
                ret.put("packageName", info.packageName)
                ret.put("versionName", info.versionName)
                ret.put("versionCode", versionCode)
            } else {
                ret.put("valid", false)
            }
        } catch (_: Exception) {
            ret.put("valid", false)
        }
        invoke.resolve(ret)
    }

    @Command
    fun pickApkFile(invoke: Invoke) {
        try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
            startActivityForResult(invoke, intent, "handlePickApkResult")
        } catch (e: Exception) {
            invoke.reject("Failed to open Android file picker: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    @ActivityCallback
    private fun handlePickApkResult(invoke: Invoke, result: ActivityResult) {
        if (result.resultCode != Activity.RESULT_OK || result.data?.data == null) {
            val ret = JSObject()
            ret.put("cancelled", true)
            invoke.resolve(ret)
            return
        }
        val uri = result.data!!.data!!
        ioExecutor.execute {
            try {
                var displayName = "minecraft.apk"
                activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (idx >= 0) {
                            displayName = cursor.getString(idx) ?: displayName
                        }
                    }
                }

                val safeName = displayName.replace(Regex("[^A-Za-z0-9._-]"), "_")
                val importDir = File(activity.cacheDir, "apk_imports").apply { mkdirs() }
                val dest = File(importDir, "${System.currentTimeMillis()}_$safeName")
                activity.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(dest).use { out ->
                        input.copyTo(out, 256 * 1024)
                    }
                } ?: throw IllegalStateException("Unable to open selected file stream.")

                val ret = JSObject()
                ret.put("cancelled", false)
                ret.put("filePath", dest.absolutePath)
                ret.put("fileName", displayName)
                invoke.resolve(ret)
            } catch (e: Exception) {
                invoke.reject("Failed to read selected APK/APKS file: ${e.message ?: e.javaClass.simpleName}")
            }
        }
    }

    @Command
    fun launchMinecraftGame(invoke: Invoke) {
        val args = invoke.parseArgs(LaunchMinecraftGameArgs::class.java)
        if (args.baseApkPath.isBlank() || args.nativeLibDir.isBlank()) {
            invoke.reject("Invalid Minecraft runtime paths.")
            return
        }

        try {
            activeGameProfileId = args.profileId
            val intent = Intent(activity, MinecraftActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(MinecraftActivity.EXTRA_PROFILE_ID, args.profileId)
                putExtra(MinecraftActivity.EXTRA_VERSION_NAME, args.versionName)
                putExtra(MinecraftActivity.EXTRA_BASE_APK, args.baseApkPath)
                putStringArrayListExtra(
                    MinecraftActivity.EXTRA_SPLIT_APKS,
                    ArrayList(args.splitApkPaths)
                )
                putExtra(MinecraftActivity.EXTRA_NATIVE_LIB_DIR, args.nativeLibDir)
                putExtra(MinecraftActivity.EXTRA_STORAGE_FILES_DIR, args.storageFilesDir)
                putExtra(
                    MinecraftActivity.EXTRA_STORAGE_EXTERNAL_FILES_DIR,
                    args.storageExternalFilesDir
                )
                putExtra(MinecraftActivity.EXTRA_STORAGE_DATA_DIR, args.storageDataDir)
                putExtra(MinecraftActivity.EXTRA_STORAGE_CACHE_DIR, args.storageCacheDir)
            }
            activity.startActivity(intent)

            val ret = JSObject()
            ret.put("launched", true)
            invoke.resolve(ret)
        } catch (e: Exception) {
            activeGameProfileId = null
            invoke.reject("Failed to start MinecraftActivity: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    @Command
    fun isGameRunning(invoke: Invoke) {
        var running = false
        try {
            val am = activity.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val procs = am?.runningAppProcesses.orEmpty()
            running = procs.any { it.processName == "${activity.packageName}:game" }
        } catch (_: Exception) {
        }
        if (!running) {
            activeGameProfileId = null
        }
        val ret = JSObject()
        ret.put("running", running)
        ret.put("profileId", activeGameProfileId)
        invoke.resolve(ret)
    }

    @Command
    fun launchMinecraft(invoke: Invoke) {
        val launchIntent = activity.packageManager.getLaunchIntentForPackage(MINECRAFT_PACKAGE)
        if (launchIntent == null) {
            invoke.reject("Minecraft: Bedrock Edition (com.mojang.minecraftpe) is not installed on this device.")
            return
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        activity.startActivity(launchIntent)
        val ret = JSObject()
        ret.put("launched", true)
        invoke.resolve(ret)
    }

    @Command
    fun importPack(invoke: Invoke) {
        val args = invoke.parseArgs(ImportPackArgs::class.java)
        val file = File(args.filePath)
        if (!file.exists() || !file.isFile) {
            invoke.reject("Pack file not found: ${args.filePath}")
            return
        }

        try {
            val authority = "${activity.packageName}.fileprovider"
            val uri = FileProvider.getUriForFile(activity, authority, file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/octet-stream")
                setPackage(MINECRAFT_PACKAGE)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            if (intent.resolveActivity(activity.packageManager) != null) {
                activity.startActivity(intent)
            } else {
                val chooserIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "*/*")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(chooserIntent)
            }

            val ret = JSObject()
            ret.put("imported", true)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Failed to send pack to Minecraft: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    @Command
    fun openUrl(invoke: Invoke) {
        val args = invoke.parseArgs(OpenUrlArgs::class.java)
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(args.url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
            val ret = JSObject()
            ret.put("opened", true)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Failed to open URL: ${e.message ?: e.javaClass.simpleName}")
        }
    }
}
