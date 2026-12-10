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
    VEINRY_NS_TYPE_ISOLATED = 1,
    VEINRY_NS_TYPE_SHARED = 2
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

typedef bool (*fn_loader_link_namespaces_all_libs)(
    struct android_namespace_t *from,
    struct android_namespace_t *to);

typedef struct android_namespace_t *(*fn_loader_get_exported_namespace)(const char *name);

typedef struct android_namespace_t *(*fn_find_ns_by_class_loader)(
    JNIEnv *env,
    jobject class_loader);

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)vm;
    (void)reserved;
    __android_log_print(ANDROID_LOG_INFO, LOG_TAG, "libveinry_game.so loaded");
    return JNI_VERSION_1_6;
}

static fn_loader_dlopen resolve_loader_dlopen(const void **out_libdl_caller) {
    void *dlopen_addr = dlsym(RTLD_DEFAULT, "dlopen");
    if (dlopen_addr == NULL) {
        dlopen_addr = (void *)&dlopen;
    }
    if (out_libdl_caller != NULL) {
        *out_libdl_caller = dlopen_addr;
    }

    fn_loader_dlopen direct = (fn_loader_dlopen)dlsym(RTLD_DEFAULT, "__loader_dlopen");
    if (direct != NULL) {
        return direct;
    }

#if defined(__aarch64__)
    const uint32_t *insns = (const uint32_t *)dlopen_addr;
    for (int i = 0; i < 16; i++) {
        uint32_t instr = insns[i];
        uint32_t op = instr & 0xFC000000u;
        if (op == 0x94000000u || op == 0x14000000u) {
            int32_t imm26 = ((int32_t)(instr << 6)) >> 6;
            const uint32_t *target = &insns[i] + imm26;
            return (fn_loader_dlopen)(const void *)target;
        }
    }
#endif
    return NULL;
}

typedef struct {
    fn_loader_create_namespace create_ns;
    fn_loader_android_dlopen_ext dlopen_ext;
    fn_loader_link_namespaces_all_libs link_all;
    fn_loader_get_exported_namespace get_exported_ns;
    fn_loader_dlopen loader_dlopen;
    const void *libdl_caller;
} linker_api_t;

static linker_api_t resolve_linker_api(void) {
    linker_api_t api;
    memset(&api, 0, sizeof(api));
    api.libdl_caller = (const void *)&dlopen;
    api.loader_dlopen = resolve_loader_dlopen(&api.libdl_caller);

    api.create_ns =
        (fn_loader_create_namespace)dlsym(RTLD_DEFAULT, "__loader_android_create_namespace");
    api.dlopen_ext =
        (fn_loader_android_dlopen_ext)dlsym(RTLD_DEFAULT, "__loader_android_dlopen_ext");
    api.link_all =
        (fn_loader_link_namespaces_all_libs)dlsym(
            RTLD_DEFAULT, "__loader_android_link_namespaces_all_libs");
    api.get_exported_ns =
        (fn_loader_get_exported_namespace)dlsym(
            RTLD_DEFAULT, "__loader_android_get_exported_namespace");
    if (api.create_ns != NULL && api.link_all != NULL && api.dlopen_ext != NULL) {
        return api;
    }

    if (api.loader_dlopen != NULL) {
        void *ld_android = api.loader_dlopen("ld-android.so", RTLD_LAZY, api.libdl_caller);
        if (ld_android != NULL) {
            if (api.create_ns == NULL) {
                api.create_ns = (fn_loader_create_namespace)dlsym(
                    ld_android, "__loader_android_create_namespace");
            }
            if (api.dlopen_ext == NULL) {
                api.dlopen_ext = (fn_loader_android_dlopen_ext)dlsym(
                    ld_android, "__loader_android_dlopen_ext");
            }
            if (api.link_all == NULL) {
                api.link_all = (fn_loader_link_namespaces_all_libs)dlsym(
                    ld_android, "__loader_android_link_namespaces_all_libs");
            }
            if (api.get_exported_ns == NULL) {
                api.get_exported_ns = (fn_loader_get_exported_namespace)dlsym(
                    ld_android, "__loader_android_get_exported_namespace");
            }
            if (api.create_ns != NULL) {
                return api;
            }
        }
    }

    void *libdl_android = dlopen("libdl_android.so", RTLD_LAZY);
    if (libdl_android != NULL && api.create_ns == NULL) {
        api.create_ns = (fn_loader_create_namespace)dlsym(
            libdl_android, "__loader_android_create_namespace");
    }
    return api;
}

static fn_find_ns_by_class_loader resolve_find_ns_by_cl(JNIEnv *env, const linker_api_t *api) {
    fn_find_ns_by_class_loader fn =
        (fn_find_ns_by_class_loader)dlsym(RTLD_DEFAULT, "FindNamespaceByClassLoader");
    if (fn != NULL) {
        return fn;
    }

    if (api->loader_dlopen != NULL && env != NULL && (*env) != NULL && (*env)->FindClass != NULL) {
        void *nativeloader = api->loader_dlopen(
            "libnativeloader.so", RTLD_LAZY | RTLD_NOLOAD, (const void *)(*env)->FindClass);
        if (nativeloader != NULL) {
            fn = (fn_find_ns_by_class_loader)dlsym(nativeloader, "FindNamespaceByClassLoader");
            if (fn != NULL) {
                return fn;
            }
        }
    }

    if (api->get_exported_ns != NULL && api->dlopen_ext != NULL) {
        struct android_namespace_t *art_ns = api->get_exported_ns("com_android_art");
        if (art_ns != NULL) {
            android_dlextinfo art_ext;
            memset(&art_ext, 0, sizeof(art_ext));
            art_ext.flags = ANDROID_DLEXT_USE_NAMESPACE;
            art_ext.library_namespace = art_ns;
            void *nativeloader = api->dlopen_ext(
                "libnativeloader.so", RTLD_LAZY | RTLD_NOLOAD, &art_ext, api->libdl_caller);
            if (nativeloader != NULL) {
                fn = (fn_find_ns_by_class_loader)dlsym(
                    nativeloader, "FindNamespaceByClassLoader");
                if (fn != NULL) {
                    return fn;
                }
            }
        }
    }

    void *nativeloader = dlopen("libnativeloader.so", RTLD_LAZY | RTLD_NOLOAD);
    if (nativeloader != NULL) {
        fn = (fn_find_ns_by_class_loader)dlsym(nativeloader, "FindNamespaceByClassLoader");
    }
    return fn;
}

static struct android_namespace_t *get_activity_classloader_ns(
    JNIEnv *env,
    jobject thiz,
    const linker_api_t *api) {
    fn_find_ns_by_class_loader find_ns = resolve_find_ns_by_cl(env, api);
    if (find_ns == NULL) {
        __android_log_print(
            ANDROID_LOG_WARN, LOG_TAG, "FindNamespaceByClassLoader symbol unavailable");
        return NULL;
    }

    jclass activity_cls = (*env)->GetObjectClass(env, thiz);
    if (activity_cls == NULL) {
        if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
        return NULL;
    }
    jmethodID get_cl =
        (*env)->GetMethodID(env, activity_cls, "getClassLoader", "()Ljava/lang/ClassLoader;");
    if (get_cl == NULL) {
        if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
        (*env)->DeleteLocalRef(env, activity_cls);
        return NULL;
    }
    jobject class_loader = (*env)->CallObjectMethod(env, thiz, get_cl);
    (*env)->DeleteLocalRef(env, activity_cls);
    if ((*env)->ExceptionCheck(env) || class_loader == NULL) {
        if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
        return NULL;
    }

    struct android_namespace_t *ns = find_ns(env, class_loader);
    (*env)->DeleteLocalRef(env, class_loader);
    return ns;
}

JNIEXPORT jstring JNICALL
Java_com_veinry_app_MinecraftActivity_nativeLoadMinecraftRuntime(
    JNIEnv *env,
    jobject thiz,
    jstring j_mcpe_path,
    jstring j_native_lib_dir,
    jstring j_app_lib_dir,
    jobject j_extra_cl) {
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
    linker_api_t api = resolve_linker_api();
    if (api.create_ns == NULL || api.link_all == NULL) {
        __android_log_print(
            ANDROID_LOG_WARN,
            LOG_TAG,
            "linker namespace APIs unavailable (create_ns=%p, link_all=%p); using Java fallback",
            (void *)api.create_ns,
            (void *)api.link_all);
        result = (*env)->NewStringUTF(env, "NAMESPACE_UNAVAILABLE");
        goto cleanup;
    }

    struct android_namespace_t *clns = get_activity_classloader_ns(env, thiz, &api);
    if (clns == NULL) {
        __android_log_print(
            ANDROID_LOG_WARN,
            LOG_TAG,
            "ClassLoader namespace unavailable; using Java fallback");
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

    struct android_namespace_t *veinry_ns = api.create_ns(
        "veinry-minecraft",
        search_paths,
        search_paths,
        (uint64_t)VEINRY_NS_TYPE_SHARED,
        search_paths,
        clns,
        (const void *)&JNI_OnLoad);

    free(search_paths);

    if (veinry_ns == NULL) {
        const char *err = dlerror();
        __android_log_print(
            ANDROID_LOG_WARN,
            LOG_TAG,
            "android_create_namespace failed (%s); using Java fallback",
            err != NULL ? err : "null");
        result = (*env)->NewStringUTF(env, "NAMESPACE_UNAVAILABLE");
        goto cleanup;
    }

    if (j_extra_cl != NULL) {
        fn_find_ns_by_class_loader find_ns = resolve_find_ns_by_cl(env, &api);
        if (find_ns != NULL) {
            struct android_namespace_t *extra_ns = find_ns(env, j_extra_cl);
            if (extra_ns != NULL) {
                bool linked_clns = api.link_all(clns, extra_ns);
                bool linked_veinry = api.link_all(veinry_ns, extra_ns);
                __android_log_print(
                    ANDROID_LOG_INFO,
                    LOG_TAG,
                    "Linked extra ClassLoader namespace %p (clns=%d, veinry=%d)",
                    (void *)extra_ns,
                    linked_clns ? 1 : 0,
                    linked_veinry ? 1 : 0);
            }
        }
    }

    if (!api.link_all(clns, veinry_ns)) {
        const char *err = dlerror();
        __android_log_print(
            ANDROID_LOG_WARN,
            LOG_TAG,
            "link_namespaces_all_libs failed (%s); using Java fallback",
            err != NULL ? err : "null");
        result = (*env)->NewStringUTF(env, "NAMESPACE_UNAVAILABLE");
        goto cleanup;
    }

    __android_log_print(
        ANDROID_LOG_INFO,
        LOG_TAG,
        "Linked ClassLoader namespace %p -> veinry-minecraft %p",
        (void *)clns,
        (void *)veinry_ns);

    android_dlextinfo extinfo;
    memset(&extinfo, 0, sizeof(extinfo));
    extinfo.flags = ANDROID_DLEXT_USE_NAMESPACE;
    extinfo.library_namespace = clns;

    void *handle = api.dlopen_ext != NULL
        ? api.dlopen_ext(
            mcpe_path,
            RTLD_NOW | RTLD_GLOBAL,
            &extinfo,
            (const void *)&JNI_OnLoad)
        : android_dlopen_ext(mcpe_path, RTLD_NOW | RTLD_GLOBAL, &extinfo);

    if (handle == NULL) {
        const char *err = dlerror();
        __android_log_print(
            ANDROID_LOG_ERROR,
            LOG_TAG,
            "android_dlopen_ext(%s) in ClassLoader namespace failed: %s",
            mcpe_path,
            err != NULL ? err : "unknown error");
        result = (*env)->NewStringUTF(env, err != NULL ? err : "android_dlopen_ext failed");
    } else {
        __android_log_print(
            ANDROID_LOG_INFO,
            LOG_TAG,
            "Linked Minecraft runtime via ClassLoader namespace: %s",
            mcpe_path);
    }

cleanup:
    (*env)->ReleaseStringUTFChars(env, j_mcpe_path, mcpe_path);
    (*env)->ReleaseStringUTFChars(env, j_native_lib_dir, native_lib_dir);
    if (app_lib_dir != NULL) {
        (*env)->ReleaseStringUTFChars(env, j_app_lib_dir, app_lib_dir);
    }
    return result;
}
