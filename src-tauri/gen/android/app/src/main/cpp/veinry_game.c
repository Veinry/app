#define _GNU_SOURCE
#include <android/dlext.h>
#include <android/log.h>
#include <dlfcn.h>
#include <jni.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define LOG_TAG "VeinryGame"

enum {
    VEINRY_NS_TYPE_SHARED = 2,
    VEINRY_NS_TYPE_ALSO_AS_ANON = 0x10000000
};

struct android_namespace_t;

typedef struct android_namespace_t *(*fn_loader_create_namespace)(
    const char *name,
    const char *ld_library_path,
    const char *default_library_path,
    uint64_t type,
    const char *permitted_when_isolated_path,
    struct android_namespace_t *parent_namespace,
    const void *caller_addr);

typedef void *(*fn_loader_dlopen)(
    const char *filename,
    int flags,
    const void *caller_addr);

typedef void *(*fn_loader_android_dlopen_ext)(
    const char *filename,
    int flags,
    const android_dlextinfo *extinfo,
    const void *caller_addr);

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)vm;
    (void)reserved;
    __android_log_print(ANDROID_LOG_INFO, LOG_TAG, "libveinry_game.so loaded");
    return JNI_VERSION_1_6;
}

static fn_loader_create_namespace resolve_create_namespace(void) {
    fn_loader_create_namespace fn =
        (fn_loader_create_namespace)dlsym(RTLD_DEFAULT, "__loader_android_create_namespace");
    if (fn != NULL) {
        return fn;
    }

    void *libdl_android = dlopen("libdl_android.so", RTLD_LAZY);
    if (libdl_android == NULL) {
        fn_loader_dlopen loader_dlopen =
            (fn_loader_dlopen)dlsym(RTLD_DEFAULT, "__loader_dlopen");
        if (loader_dlopen != NULL) {
            libdl_android = loader_dlopen("libdl_android.so", RTLD_LAZY, (const void *)&dlopen);
        }
    }
    if (libdl_android != NULL) {
        fn = (fn_loader_create_namespace)dlsym(
            libdl_android, "__loader_android_create_namespace");
    }
    return fn;
}

JNIEXPORT jstring JNICALL
Java_com_veinry_app_MinecraftActivity_nativeLoadMinecraftRuntime(
    JNIEnv *env,
    jobject thiz,
    jstring j_mcpe_path,
    jstring j_native_lib_dir,
    jstring j_app_lib_dir) {
    (void)thiz;
    if (j_mcpe_path == NULL || j_native_lib_dir == NULL) {
        return (*env)->NewStringUTF(env, "missing native library path");
    }

    const char *mcpe_path = (*env)->GetStringUTFChars(env, j_mcpe_path, NULL);
    const char *native_lib_dir = (*env)->GetStringUTFChars(env, j_native_lib_dir, NULL);
    const char *app_lib_dir =
        j_app_lib_dir != NULL ? (*env)->GetStringUTFChars(env, j_app_lib_dir, NULL) : NULL;

    if (mcpe_path == NULL || native_lib_dir == NULL) {
        if (mcpe_path != NULL) (*env)->ReleaseStringUTFChars(env, j_mcpe_path, mcpe_path);
        if (native_lib_dir != NULL) (*env)->ReleaseStringUTFChars(env, j_native_lib_dir, native_lib_dir);
        if (app_lib_dir != NULL) (*env)->ReleaseStringUTFChars(env, j_app_lib_dir, app_lib_dir);
        return (*env)->NewStringUTF(env, "failed to read native path strings");
    }

    jstring result = NULL;
    fn_loader_create_namespace create_ns = resolve_create_namespace();
    if (create_ns == NULL) {
        __android_log_print(
            ANDROID_LOG_WARN, LOG_TAG, "android_create_namespace unavailable; using Java fallback");
        result = (*env)->NewStringUTF(env, "NAMESPACE_UNAVAILABLE");
        goto cleanup;
    }

    size_t path_buf_len =
        strlen(native_lib_dir) + (app_lib_dir != NULL ? strlen(app_lib_dir) + 2 : 2);
    char *search_paths = (char *)malloc(path_buf_len);
    if (search_paths == NULL) {
        result = (*env)->NewStringUTF(env, "out of memory");
        goto cleanup;
    }
    if (app_lib_dir != NULL && app_lib_dir[0] != '\0') {
        snprintf(search_paths, path_buf_len, "%s:%s", native_lib_dir, app_lib_dir);
    } else {
        snprintf(search_paths, path_buf_len, "%s", native_lib_dir);
    }

    struct android_namespace_t *ns = create_ns(
        "veinry-minecraft",
        search_paths,
        search_paths,
        (uint64_t)(VEINRY_NS_TYPE_SHARED | VEINRY_NS_TYPE_ALSO_AS_ANON),
        search_paths,
        NULL,
        (const void *)&JNI_OnLoad);

    free(search_paths);

    if (ns == NULL) {
        __android_log_print(
            ANDROID_LOG_WARN, LOG_TAG, "android_create_namespace returned NULL; using Java fallback");
        result = (*env)->NewStringUTF(env, "NAMESPACE_UNAVAILABLE");
        goto cleanup;
    }

    android_dlextinfo extinfo;
    memset(&extinfo, 0, sizeof(extinfo));
    extinfo.flags = ANDROID_DLEXT_USE_NAMESPACE;
    extinfo.library_namespace = ns;

    void *handle = android_dlopen_ext(mcpe_path, RTLD_NOW | RTLD_GLOBAL, &extinfo);
    if (handle == NULL) {
        const char *err = dlerror();
        __android_log_print(
            ANDROID_LOG_ERROR,
            LOG_TAG,
            "android_dlopen_ext(%s) failed: %s",
            mcpe_path,
            err != NULL ? err : "unknown error");
        result = (*env)->NewStringUTF(env, err != NULL ? err : "android_dlopen_ext failed");
    } else {
        __android_log_print(
            ANDROID_LOG_INFO, LOG_TAG, "Linked Minecraft runtime via linker namespace: %s", mcpe_path);
    }

cleanup:
    (*env)->ReleaseStringUTFChars(env, j_mcpe_path, mcpe_path);
    (*env)->ReleaseStringUTFChars(env, j_native_lib_dir, native_lib_dir);
    if (app_lib_dir != NULL) {
        (*env)->ReleaseStringUTFChars(env, j_app_lib_dir, app_lib_dir);
    }
    return result;
}
