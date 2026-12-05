#include <jni.h>
#include <android/log.h>

#define LOG_TAG "VeinryGame"

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)vm;
    (void)reserved;
    __android_log_print(ANDROID_LOG_INFO, LOG_TAG, "libveinry_game.so loaded");
    return JNI_VERSION_1_6;
}
