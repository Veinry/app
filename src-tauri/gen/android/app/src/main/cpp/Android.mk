LOCAL_PATH := $(call my-dir)

include $(CLEAR_VARS)
LOCAL_MODULE := veinry_game
LOCAL_SRC_FILES := veinry_game.c
LOCAL_CFLAGS := -Wall -Wextra -O2
LOCAL_LDLIBS := -llog -ldl
LOCAL_LDFLAGS := -Wl,-z,max-page-size=16384
include $(BUILD_SHARED_LIBRARY)
