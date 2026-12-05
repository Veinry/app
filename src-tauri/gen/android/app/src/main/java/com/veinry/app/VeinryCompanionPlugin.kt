package com.veinry.app

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class ImportPackArgs {
    var filePath: String = ""
}

@InvokeArg
class OpenUrlArgs {
    var url: String = ""
}

@TauriPlugin
class VeinryCompanionPlugin(private val activity: Activity) : Plugin(activity) {
    companion object {
        private const val MINECRAFT_PACKAGE = "com.mojang.minecraftpe"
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
            ret.put("installed", true)
            ret.put("versionName", info.versionName ?: "latest")
        } catch (_: Exception) {
            ret.put("installed", false)
            ret.put("versionName", null)
        }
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
