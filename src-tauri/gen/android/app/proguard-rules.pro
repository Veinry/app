# Preserve JNI, Tauri plugins, Android companion, Play downloader, and Bedrock classes in R8 release builds.
-keepattributes Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-keepattributes *Annotation*

-keep class com.veinry.app.** { *; }
-keepclassmembers class com.veinry.app.play.PlayAccountStore$Account { *; }

-keep class com.mojang.** { *; }
-keep class com.microsoft.xbox.** { *; }
-keep class com.microsoft.xboxlive.** { *; }
-keep class com.microsoft.xal.** { *; }
-keep class com.microsoft.playfab.** { *; }
-keep class com.microsoft.applications.** { *; }
-keep class com.xbox.** { *; }
-keep class org.fmod.** { *; }
-keep class com.google.androidgamesdk.** { *; }
-keep class com.google.android.gms.games.** { *; }
-keep class androidx.lifecycle.LifecycleDispatcher { *; }
-keep class androidx.lifecycle.ProcessLifecycleOwner { *; }
-keep class androidx.core.splashscreen.** { *; }
-keep class app.tauri.** { *; }
-keep class org.conscrypt.** { *; }

-dontwarn com.mojang.**
-dontwarn com.microsoft.**
-dontwarn com.xbox.**
-dontwarn org.fmod.**
-dontwarn org.conscrypt.**
