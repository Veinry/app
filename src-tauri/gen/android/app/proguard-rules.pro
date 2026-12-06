# Preserve JNI, Tauri plugins, Android companion, Play downloader, and Bedrock classes in R8 release builds.
-keepattributes Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-keepattributes *Annotation*

-keep class com.veinry.app.** { *; }
-keepclassmembers class com.veinry.app.play.PlayAccountStore$Account { *; }

-keep class com.mojang.** { *; }
-keep class com.microsoft.xbox.** { *; }
-keep class com.google.android.gms.games.** { *; }
-keep class app.tauri.** { *; }
-keep class org.conscrypt.** { *; }

-dontwarn com.mojang.**
-dontwarn com.microsoft.xbox.**
-dontwarn org.conscrypt.**
