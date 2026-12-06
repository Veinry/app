package com.mojang.minecraftpe.input;

import android.os.Build;
import android.view.InputDevice;
import java.io.File;

public class InputCharacteristics {
    private static final int DUALSENSE_DEVICE_ID = 3302;
    private static final int SONY_VENDOR_ID = 1356;

    public static boolean allControllersHaveDoubleTriggers() {
        int[] deviceIds = InputDevice.getDeviceIds();
        boolean result = false;
        for (int deviceId : deviceIds) {
            InputDevice device = InputDevice.getDevice(deviceId);
            if (device != null
                    && !device.isVirtual()
                    && device.getControllerNumber() > 0
                    && (device.getSources() & InputDevice.SOURCE_GAMEPAD) != 0) {
                boolean[] keys = device.hasKeys(96, 97, 104, 105);
                boolean hasAll = keys.length == 4;
                for (boolean k : keys) {
                    if (!k) {
                        hasAll = false;
                        break;
                    }
                }
                if (!hasAll && keys.length >= 2 && keys[0] && keys[1]) {
                    hasAll = supportsAnalogTriggers(device);
                }
                if (hasAll && device.getName() != null && device.getName().contains("EI-GP20")) {
                    hasAll = false;
                }
                result = hasAll;
                if (!result) {
                    return false;
                }
            }
        }
        return result;
    }

    public static boolean isCreteController(int deviceId) {
        InputDevice device = InputDevice.getDevice(deviceId);
        if (device == null
                || device.isVirtual()
                || device.getControllerNumber() <= 0
                || (device.getSources() & InputDevice.SOURCE_GAMEPAD) == 0) {
            return false;
        }
        if (device.getVendorId() == 1118 && device.getProductId() == 736) {
            String[] files = new String[] {
                "/system/usr/keylayout/Vendor_045e_Product_02e0.kl",
                "/data/system/devices/keylayout/Vendor_045e_Product_02e0.kl"
            };
            for (String path : files) {
                if (new File(path).exists()) {
                    return false;
                }
            }
            return true;
        }
        return false;
    }

    public static boolean isDualsenseController(int deviceId) {
        InputDevice device = InputDevice.getDevice(deviceId);
        return device != null
                && (device.getSources() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                && device.getVendorId() == SONY_VENDOR_ID
                && device.getProductId() == DUALSENSE_DEVICE_ID;
    }

    public static boolean isPlaystationController(int deviceId) {
        InputDevice device = InputDevice.getDevice(deviceId);
        return device != null
                && (device.getSources() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                && device.getVendorId() == SONY_VENDOR_ID;
    }

    public static boolean isXboxController(int deviceId) {
        InputDevice device = InputDevice.getDevice(deviceId);
        return device != null
                && (device.getSources() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                && device.getVendorId() == 1118;
    }

    public static boolean supportsAnalogTriggers(int deviceId) {
        InputDevice device = InputDevice.getDevice(deviceId);
        return device != null && supportsAnalogTriggers(device);
    }

    private static boolean supportsAnalogTriggers(InputDevice device) {
        boolean hasLeft = device.getMotionRange(17) != null || device.getMotionRange(23) != null;
        boolean hasRight = device.getMotionRange(18) != null || device.getMotionRange(22) != null;
        return hasLeft && hasRight;
    }
}
