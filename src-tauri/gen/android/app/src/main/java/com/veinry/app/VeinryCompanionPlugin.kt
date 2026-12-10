package com.veinry.app

import android.app.Activity
import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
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
import com.veinry.app.play.PlayClient
import com.veinry.app.play.PlayException
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

@InvokeArg
class ImportPackArgs {
    var filePath: String = ""
}

@InvokeArg
class OpenUrlArgs {
    var url: String = ""
}

@InvokeArg
class OpenFolderArgs {
    var path: String = ""
}

@InvokeArg
class InspectApkArgs {
    var apkPath: String = ""
}

@InvokeArg
class DownloadPlayVersionArgs {
    var versionCode: Long = 0L
    var destDir: String = ""
    var offerType: Int = 1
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
        private const val MOJANG_CERT_SHA256 =
            "31be40096f931cd7f11d5e262d2b2c437c44385fb4ecbc1013d95a7435816f9c"

        @Volatile
        private var pendingOAuthCallback: JSObject? = null

        fun handleDeepLinkIntent(intent: Intent?) {
            val data = intent?.data ?: return
            if (data.scheme != "veinry" || data.host != "auth") return
            val segments = data.pathSegments ?: return
            if (segments.size < 2 || segments[0] != "callback") return
            val provider = segments[1]
            val payload = JSObject().apply {
                put("provider", provider)
                put("code", data.getQueryParameter("code"))
                put("state", data.getQueryParameter("state"))
                put("error", data.getQueryParameter("error"))
            }
            pendingOAuthCallback = payload
        }
    }

    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val downloadHttp = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var activeGameProfileId: String? = null
    private var exitReceiverRegistered = false

    @Volatile
    private var playDownloadStage: String = "idle"
    private val playDownloadDone = AtomicLong(0L)
    private val playDownloadTotal = AtomicLong(0L)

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
    fun getGooglePlayStatus(invoke: Invoke) {
        val ret = JSObject()
        val signedIn = PlayClient.isSignedIn(activity)
        ret.put("signedIn", signedIn)
        ret.put("minecraftOwned", signedIn && PlayClient.isMinecraftOwnedCached(activity))
        ret.put("email", if (signedIn) PlayClient.signedInEmail(activity) else null)
        invoke.resolve(ret)
    }

    @Command
    fun verifyGooglePlayOwnership(invoke: Invoke) {
        ioExecutor.execute {
            val ret = JSObject()
            if (!PlayClient.isSignedIn(activity)) {
                ret.put("owned", false)
                ret.put("signedIn", false)
                ret.put("email", null)
                ret.put("reason", "Not signed in to a Google Play account.")
                invoke.resolve(ret)
                return@execute
            }
            val email = PlayClient.signedInEmail(activity)
            try {
                val owned = PlayClient(activity).use { client ->
                    client.verifyMinecraftOwnership(false)
                }
                ret.put("owned", owned)
                ret.put("signedIn", true)
                ret.put("email", email)
                ret.put("reason", null)
                invoke.resolve(ret)
            } catch (e: PlayException) {
                if (e.kind == PlayException.Kind.UNAUTHORIZED) {
                    PlayClient.signOut(activity)
                    ret.put("owned", false)
                    ret.put("signedIn", false)
                    ret.put("email", null)
                    ret.put("reason", e.message ?: "Google Play session expired.")
                    invoke.resolve(ret)
                } else if (e.kind == PlayException.Kind.NOT_PURCHASED) {
                    ret.put("owned", false)
                    ret.put("signedIn", true)
                    ret.put("email", email)
                    ret.put("reason", e.message ?: "This Google account has not purchased Minecraft on Google Play.")
                    invoke.resolve(ret)
                } else {
                    invoke.reject(e.message ?: "Google Play ownership check failed (${e.kind})")
                }
            } catch (e: Exception) {
                invoke.reject("Google Play ownership check failed: ${e.message ?: e.javaClass.simpleName}")
            }
        }
    }

    @Command
    fun startGooglePlayLogin(invoke: Invoke) {
        try {
            val intent = Intent(activity, GoogleLoginActivity::class.java)
            startActivityForResult(invoke, intent, "handleGooglePlayLoginResult")
        } catch (e: Exception) {
            invoke.reject("Failed to open Google Play sign-in: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    @ActivityCallback
    private fun handleGooglePlayLoginResult(invoke: Invoke, result: ActivityResult) {
        val signedIn = result.resultCode == Activity.RESULT_OK && PlayClient.isSignedIn(activity)
        val ret = JSObject()
        ret.put("signedIn", signedIn)
        ret.put("minecraftOwned", signedIn && PlayClient.isMinecraftOwnedCached(activity))
        ret.put("cancelled", !signedIn)
        ret.put("email", if (signedIn) PlayClient.signedInEmail(activity) else null)
        invoke.resolve(ret)
    }

    @Command
    fun signOutGooglePlay(invoke: Invoke) {
        PlayClient.signOut(activity)
        val ret = JSObject()
        ret.put("signedIn", false)
        ret.put("minecraftOwned", false)
        ret.put("email", null)
        invoke.resolve(ret)
    }

    @Command
    fun getLatestPlayVersion(invoke: Invoke) {
        ioExecutor.execute {
            try {
                PlayClient(activity).use { client ->
                    val details = client.details(MINECRAFT_PACKAGE)
                    val ret = JSObject()
                    ret.put("versionCode", details.versionCode)
                    ret.put("versionName", details.versionName)
                    ret.put("offerType", details.offerType)
                    ret.put("downloadSize", details.downloadSize)
                    invoke.resolve(ret)
                }
            } catch (e: PlayException) {
                if (e.kind == PlayException.Kind.UNAUTHORIZED) {
                    PlayClient.signOut(activity)
                }
                invoke.reject(e.message ?: "Google Play query failed (${e.kind})")
            } catch (e: Exception) {
                invoke.reject("Google Play query failed: ${e.message ?: e.javaClass.simpleName}")
            }
        }
    }

    @Command
    fun getPlayDownloadProgress(invoke: Invoke) {
        val ret = JSObject()
        ret.put("stage", playDownloadStage)
        ret.put("downloadedBytes", playDownloadDone.get())
        val total = playDownloadTotal.get()
        ret.put("totalBytes", if (total > 0L) total else null)
        invoke.resolve(ret)
    }

    @Command
    fun downloadPlayVersion(invoke: Invoke) {
        val args = invoke.parseArgs(DownloadPlayVersionArgs::class.java)
        if (args.versionCode <= 0L || args.destDir.isBlank()) {
            invoke.reject("Invalid Google Play download parameters.")
            return
        }

        ioExecutor.execute {
            playDownloadStage = "resolving"
            playDownloadDone.set(0L)
            playDownloadTotal.set(0L)
            try {
                val delivery = PlayClient(activity).use { client ->
                    val offer = if (args.offerType > 0) {
                        args.offerType
                    } else {
                        try {
                            client.details(MINECRAFT_PACKAGE).offerType
                        } catch (_: Exception) {
                            1
                        }
                    }
                    client.delivery(MINECRAFT_PACKAGE, args.versionCode, offer)
                }

                val destDir = File(args.destDir)
                val splitsDir = File(destDir, "splits")
                destDir.mkdirs()
                splitsDir.mkdirs()

                var totalBytes = 0L
                for (f in delivery.files) {
                    totalBytes += f.size.coerceAtLeast(0L)
                }
                playDownloadTotal.set(totalBytes)
                playDownloadDone.set(0L)
                playDownloadStage = "downloading"

                val cookieHeader = delivery.cookies.entries.joinToString("; ") { "${it.key}=${it.value}" }
                var baseApkPath = ""
                val splitApkPaths = JSArray()

                for (file in delivery.files) {
                    val isBase = file.name.isNullOrBlank() || file.name == "base"
                    val outFile = if (isBase) {
                        File(destDir, "base.apk")
                    } else {
                        val safeSplit = file.name.replace(Regex("[^A-Za-z0-9._-]"), "_")
                        File(splitsDir, "split_$safeSplit.apk")
                    }

                    downloadPlayFile(file, outFile, cookieHeader)
                    if (isBase) {
                        baseApkPath = outFile.absolutePath
                    } else {
                        splitApkPaths.put(outFile.absolutePath)
                    }
                }

                if (baseApkPath.isBlank()) {
                    throw IllegalStateException("Google Play did not return base.apk for versionCode ${args.versionCode}.")
                }

                playDownloadStage = "extracting"
                val ret = JSObject()
                ret.put("versionCode", args.versionCode)
                ret.put("baseApkPath", baseApkPath)
                ret.put("splitApkPaths", splitApkPaths)
                ret.put("totalBytes", totalBytes)
                invoke.resolve(ret)
            } catch (e: PlayException) {
                if (e.kind == PlayException.Kind.UNAUTHORIZED) {
                    PlayClient.signOut(activity)
                }
                invoke.reject(e.message ?: "Google Play download failed (${e.kind})")
            } catch (e: Exception) {
                invoke.reject("Google Play download failed: ${e.message ?: e.javaClass.simpleName}")
            } finally {
                playDownloadStage = "idle"
            }
        }
    }

    private fun downloadPlayFile(
        file: PlayClient.DeliveryFile,
        target: File,
        cookieHeader: String
    ) {
        if (target.isFile && file.size > 0L && target.length() == file.size && verifyFileHash(target, file)) {
            playDownloadDone.addAndGet(file.size)
            return
        }

        val part = File("${target.absolutePath}.part")
        if (target.exists()) target.delete()
        var offset = if (part.isFile) part.length() else 0L
        if (file.size > 0L && offset > file.size) {
            part.delete()
            offset = 0L
        }

        val reqBuilder = Request.Builder().url(file.url)
        if (cookieHeader.isNotEmpty()) reqBuilder.header("Cookie", cookieHeader)
        if (offset > 0L) reqBuilder.header("Range", "bytes=$offset-")

        downloadHttp.newCall(reqBuilder.build()).execute().use { resp ->
            if (offset > 0L && resp.code != 206) {
                offset = 0L
            }
            if (!resp.isSuccessful) {
                throw IllegalStateException("HTTP ${resp.code} while downloading ${target.name}")
            }
            val body = resp.body ?: throw IllegalStateException("Empty download body for ${target.name}")
            if (offset > 0L) {
                playDownloadDone.addAndGet(offset)
            }
            body.byteStream().use { input ->
                RandomAccessFile(part, "rw").use { out ->
                    out.setLength(offset)
                    out.seek(offset)
                    val buffer = ByteArray(256 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        out.write(buffer, 0, read)
                        playDownloadDone.addAndGet(read.toLong())
                    }
                }
            }
        }

        if (file.size > 0L && part.length() != file.size) {
            throw IllegalStateException("${target.name} is incomplete (${part.length()} / ${file.size} bytes)")
        }
        if (!verifyFileHash(part, file)) {
            part.delete()
            throw IllegalStateException("${target.name} failed SHA checksum verification")
        }
        if (!part.renameTo(target)) {
            throw IllegalStateException("Failed to finalize ${target.name}")
        }
    }

    private fun verifyFileHash(file: File, expected: PlayClient.DeliveryFile): Boolean {
        val (algo, expectedHex) = when {
            !expected.sha256.isNullOrBlank() -> "SHA-256" to expected.sha256
            !expected.sha1.isNullOrBlank() -> "SHA-1" to expected.sha1
            else -> return true
        }
        val digest = MessageDigest.getInstance(algo)
        FileInputStream(file).use { input ->
            val buf = ByteArray(256 * 1024)
            while (true) {
                val read = input.read(buf)
                if (read == -1) break
                digest.update(buf, 0, read)
            }
        }
        val actual = digest.digest().joinToString("") { String.format(Locale.ROOT, "%02x", it) }
        return actual.equals(expectedHex, ignoreCase = true)
    }

    private fun signingPackageFlags(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
    }

    private fun verifyMojangApkCertificate(info: PackageInfo?): Boolean {
        if (info == null) return false
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = info.signingInfo
            if (signingInfo != null) {
                if (signingInfo.hasMultipleSigners()) {
                    signingInfo.apkContentsSigners
                } else {
                    signingInfo.signingCertificateHistory
                }
            } else {
                @Suppress("DEPRECATION")
                info.signatures
            }
        } else {
            @Suppress("DEPRECATION")
            info.signatures
        }
        if (signatures.isNullOrEmpty()) return false
        val digest = MessageDigest.getInstance("SHA-256")
        for (sig in signatures) {
            digest.reset()
            val sha256 = digest.digest(sig.toByteArray())
                .joinToString("") { String.format(Locale.ROOT, "%02x", it) }
            if (sha256.equals(MOJANG_CERT_SHA256, ignoreCase = true)) {
                return true
            }
        }
        return false
    }

    private fun currentDeviceAbi(): String {
        return if (Build.SUPPORTED_64_BIT_ABIS.isNotEmpty()) {
            Build.SUPPORTED_64_BIT_ABIS[0]
        } else {
            Build.SUPPORTED_ABIS.firstOrNull() ?: "arm64-v8a"
        }
    }

    @Command
    fun getMinecraftInfo(invoke: Invoke) {
        val ret = JSObject()
        ret.put("packageName", MINECRAFT_PACKAGE)
        val abi = currentDeviceAbi()
        try {
            val pm = activity.packageManager
            val flags = signingPackageFlags()
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(MINECRAFT_PACKAGE, PackageManager.PackageInfoFlags.of(flags.toLong()))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(MINECRAFT_PACKAGE, flags)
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

            val officialSig = verifyMojangApkCertificate(info)
            val appInfo = info.applicationInfo
            val splits = JSArray()
            appInfo?.splitPublicSourceDirs?.forEach { splits.put(it) }

            val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }

            ret.put("installed", true)
            ret.put("isPlayStore", PLAY_STORE_INSTALLER == installer)
            ret.put("isOfficialSignature", officialSig)
            ret.put("versionName", info.versionName ?: "latest")
            ret.put("versionCode", versionCode)
            ret.put("sourceDir", appInfo?.sourceDir)
            ret.put("splitSourceDirs", splits)
            ret.put("deviceAbi", abi)
        } catch (_: Exception) {
            ret.put("installed", false)
            ret.put("isPlayStore", false)
            ret.put("isOfficialSignature", false)
            ret.put("versionName", null)
            ret.put("versionCode", null)
            ret.put("sourceDir", null)
            ret.put("splitSourceDirs", JSArray())
            ret.put("deviceAbi", abi)
        }
        invoke.resolve(ret)
    }

    @Command
    fun inspectApkArchive(invoke: Invoke) {
        val args = invoke.parseArgs(InspectApkArgs::class.java)
        val ret = JSObject()
        try {
            val pm = activity.packageManager
            val flags = signingPackageFlags()
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageArchiveInfo(args.apkPath, PackageManager.PackageInfoFlags.of(flags.toLong()))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageArchiveInfo(args.apkPath, flags)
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
                ret.put("officialSignature", verifyMojangApkCertificate(info))
            } else {
                ret.put("valid", false)
                ret.put("officialSignature", false)
            }
        } catch (_: Exception) {
            ret.put("valid", false)
            ret.put("officialSignature", false)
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

    private fun isGameProcessAlive(): Boolean {
        return try {
            val am = activity.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val procs = am?.runningAppProcesses.orEmpty()
            procs.any { it.processName == "${activity.packageName}:game" }
        } catch (_: Exception) {
            false
        }
    }

    @Command
    fun launchMinecraftGame(invoke: Invoke) {
        val args = invoke.parseArgs(LaunchMinecraftGameArgs::class.java)
        if (args.baseApkPath.isBlank() || args.nativeLibDir.isBlank()) {
            invoke.reject("Invalid Minecraft runtime paths.")
            return
        }

        ioExecutor.execute {
            try {
                if (isGameProcessAlive()) {
                    activity.sendBroadcast(
                        Intent(MinecraftActivity.ACTION_STOP_GAME).setPackage(activity.packageName)
                    )
                    var attempts = 0
                    while (isGameProcessAlive() && attempts < 20) {
                        Thread.sleep(100)
                        attempts++
                    }
                }

                activeGameProfileId = args.profileId
                val intent = Intent(activity, MinecraftActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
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

    @Command
    fun openFolder(invoke: Invoke) {
        val args = invoke.parseArgs(OpenFolderArgs::class.java)
        val rawPath = args.path.trim()
        if (rawPath.isEmpty()) {
            invoke.reject("Target folder path is empty.")
            return
        }
        try {
            val target = File(rawPath)
            if (!target.exists()) {
                target.mkdirs()
            }
            val authority = "${activity.packageName}.documents"
            val docId = VeinryDocumentsProvider.documentIdForPath(activity, target)
            val docUri = DocumentsContract.buildDocumentUri(authority, docId)
            val rootUri = DocumentsContract.buildRootUri(authority, VeinryDocumentsProvider.ROOT_ID)

            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(docUri, DocumentsContract.Document.MIME_TYPE_DIR)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            val launched = if (viewIntent.resolveActivity(activity.packageManager) != null) {
                activity.startActivity(viewIntent)
                true
            } else {
                var started = false
                for (pkg in listOf("com.google.android.documentsui", "com.android.documentsui")) {
                    val pkgIntent = Intent(viewIntent).setPackage(pkg)
                    if (pkgIntent.resolveActivity(activity.packageManager) != null) {
                        activity.startActivity(pkgIntent)
                        started = true
                        break
                    }
                }
                if (!started) {
                    val rootIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(rootUri, DocumentsContract.Document.MIME_TYPE_DIR)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (rootIntent.resolveActivity(activity.packageManager) != null) {
                        activity.startActivity(rootIntent)
                        started = true
                    }
                }
                started
            }

            if (!launched) {
                invoke.reject("No compatible Android Files app is available to open: ${target.absolutePath}")
                return
            }

            val ret = JSObject()
            ret.put("opened", true)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Failed to open folder: ${e.message ?: e.javaClass.simpleName}")
        }
    }

    @Command
    fun consumePendingOAuthCallback(invoke: Invoke) {
        val pending = pendingOAuthCallback
        pendingOAuthCallback = null
        if (pending != null) {
            val ret = JSObject().apply {
                put("hasCallback", true)
                put("provider", pending.optString("provider", ""))
                put("code", pending.optString("code", "").ifEmpty { null })
                put("state", pending.optString("state", "").ifEmpty { null })
                put("error", pending.optString("error", "").ifEmpty { null })
            }
            invoke.resolve(ret)
        } else {
            val ret = JSObject().apply {
                put("hasCallback", false)
            }
            invoke.resolve(ret)
        }
    }

    @Command
    fun installApkUpdate(invoke: Invoke) {
        val args = invoke.parseArgs(ImportPackArgs::class.java)
        try {
            val apkFile = File(args.filePath)
            if (!apkFile.exists()) {
                invoke.reject("Update APK not found: ${args.filePath}")
                return
            }
            val uri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(installIntent)
            val ret = JSObject()
            ret.put("started", true)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Failed to launch APK installer: ${e.message ?: e.javaClass.simpleName}")
        }
    }
}
